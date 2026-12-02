-- Fase 1A: máquina de estados do plano (C8), comentários por campo e RPCs de convite, envio,
-- homologação e duplicação. Toda troca de status do plano passa por uma RPC security definer.

-- ============================================================================
-- 1. C8 — work_plans: status só por RPC; cliente edita só conteúdo do próprio rascunho
-- ============================================================================
create or replace function public.enforce_work_plan_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if new.id is distinct from old.id
     or new.project_id is distinct from old.project_id
     or new.researcher_id is distinct from old.researcher_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar identificadores de vínculo do plano de trabalho.';
  end if;

  -- RPCs security definer (dono da função), service_role e administradores aplicam as próprias regras.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.status is distinct from old.status then
    raise exception 'O status do plano só muda pelas ações do sistema (enviar, pedir ajustes, aprovar).';
  end if;

  if v_actor = old.researcher_id
     and old.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status) then
    if new.report_frequency is distinct from old.report_frequency
       or new.due_weekday is distinct from old.due_weekday
       or new.due_day_of_month is distinct from old.due_day_of_month
       or new.require_image is distinct from old.require_image then
      raise exception 'A frequência dos relatórios e o dia de corte são definidos pelo coordenador na homologação.';
    end if;
    return new;
  end if;

  raise exception 'Sem permissão para alterar este plano de trabalho.';
end;
$$;

drop policy work_plans_update on public.work_plans;

create policy work_plans_update on public.work_plans
  for update to authenticated
  using (public.can_edit_plan_content(id))
  with check (researcher_id = (select auth.uid()));

drop policy work_plans_insert on public.work_plans;

create policy work_plans_insert on public.work_plans
  for insert to authenticated
  with check (
    researcher_id = (select auth.uid())
    and status = 'DRAFT'::public.plan_status
    and report_frequency is null
    and due_weekday is null
    and due_day_of_month is null
    and require_image = false
    and public.has_project_role(project_id, array['RESEARCHER'::public.member_role])
  );

-- ============================================================================
-- 2. field_comments — comentários do coordenador/revisor presos a abas e campos do plano
-- ============================================================================
create table public.field_comments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  tab smallint not null check (tab between 1 and 6),
  field text,
  author_id uuid not null references public.profiles(id),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  resolved boolean not null default false,
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index idx_field_comments_plan_id on public.field_comments(plan_id);
create index idx_field_comments_author_id on public.field_comments(author_id);
create index idx_field_comments_resolved_by on public.field_comments(resolved_by);

alter table public.field_comments enable row level security;
revoke truncate, references, trigger on public.field_comments from anon, authenticated;

create policy field_comments_select on public.field_comments
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy field_comments_insert on public.field_comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and resolved = false
    and resolved_by is null
    and resolved_at is null
    and exists (
      select 1
      from public.work_plans wp
      where wp.id = plan_id
        and wp.status in ('SUBMITTED'::public.plan_status, 'NEEDS_REVISION'::public.plan_status)
        and wp.researcher_id <> (select auth.uid())
        and (
          public.is_project_coordinator(wp.project_id)
          or public.has_project_role(wp.project_id, array['REVIEWER'::public.member_role])
        )
    )
  );

create policy field_comments_update on public.field_comments
  for update to authenticated
  using (
    author_id = (select auth.uid())
    or exists (
      select 1 from public.work_plans wp
      where wp.id = plan_id and wp.researcher_id = (select auth.uid())
    )
  )
  with check (
    author_id = (select auth.uid())
    or exists (
      select 1 from public.work_plans wp
      where wp.id = plan_id and wp.researcher_id = (select auth.uid())
    )
  );

create or replace function public.enforce_field_comment_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.plan_id is distinct from old.plan_id
     or new.tab is distinct from old.tab
     or new.field is distinct from old.field
     or new.author_id is distinct from old.author_id
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at then
    raise exception 'Só é possível marcar o comentário como resolvido ou reaberto.';
  end if;

  if new.resolved and not old.resolved then
    new.resolved_by := (select auth.uid());
    new.resolved_at := pg_catalog.now();
  elsif not new.resolved then
    new.resolved_by := null;
    new.resolved_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_field_comment_update_rules() from public, anon, authenticated;

create trigger trg_field_comments_enforce_update
  before update on public.field_comments
  for each row execute function public.enforce_field_comment_update_rules();

create trigger trg_audit_field_comments
  after insert or update or delete on public.field_comments
  for each row execute function public.record_audit_log();

-- ============================================================================
-- 3. Funções internas: total de meses, snapshot e validação (espelho de engine/validacao.py)
-- ============================================================================
create or replace function public.plan_total_months(p_start date, p_end date)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_start is null or p_end is null or p_end < p_start then null
    else (extract(year from p_end)::int - extract(year from p_start)::int) * 12
         + extract(month from p_end)::int - extract(month from p_start)::int + 1
  end;
$$;

create or replace function public.build_plan_snapshot(p_plan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', wp.id,
    'project_id', wp.project_id,
    'researcher_id', wp.researcher_id,
    'title', wp.title,
    'status', wp.status,
    'call_notice', wp.call_notice,
    'grant_type', wp.grant_type,
    'knowledge_area', wp.knowledge_area,
    'start_date', wp.start_date,
    'end_date', wp.end_date,
    'summary', wp.summary,
    'introduction', wp.introduction,
    'justification', wp.justification,
    'general_objective', wp.general_objective,
    'report_frequency', wp.report_frequency,
    'due_weekday', wp.due_weekday,
    'due_day_of_month', wp.due_day_of_month,
    'require_image', wp.require_image,
    'objectives', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'type', o.type, 'description', o.description, 'position', o.position
      ) order by o.position, o.id)
      from public.plan_objectives o where o.plan_id = wp.id
    ), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'objective_id', s.objective_id, 'title', s.title,
        'description', s.description, 'position', s.position
      ) order by s.position, s.id)
      from public.methodology_steps s where s.plan_id = wp.id
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'step_id', a.step_id, 'title', a.title, 'category', a.category,
        'start_month', a.start_month, 'end_month', a.end_month, 'position', a.position
      ) order by a.position, a.id)
      from public.schedule_activities a where a.plan_id = wp.id
    ), '[]'::jsonb),
    'references', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'citation', r.citation, 'position', r.position
      ) order by r.position, r.id)
      from public.plan_references r where r.plan_id = wp.id
    ), '[]'::jsonb)
  )
  from public.work_plans wp
  where wp.id = p_plan;
$$;

-- Regras de ERRO do plano. Mantenha idênticas a engine/engine/validacao.py (teste de paridade).
create or replace function public.validate_plan_snapshot(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_erros jsonb := '[]'::jsonb;
  v_start date := nullif(p->>'start_date', '')::date;
  v_end date := nullif(p->>'end_date', '')::date;
  v_total int := public.plan_total_months(v_start, v_end);
  v_activity jsonb;
begin
  -- Aba 1
  if v_start is null then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'start_date', 'mensagem', 'Informe a data de início.');
  end if;
  if v_end is null then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'end_date', 'mensagem', 'Informe a data de término.');
  end if;
  if v_start is not null and v_end is not null and v_end <= v_start then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'end_date',
      'mensagem', 'A data de término deve ser posterior à data de início.');
  end if;
  if v_total is not null and v_total > 48 then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'end_date',
      'mensagem', 'A vigência não pode passar de 48 meses.');
  end if;

  -- Aba 2
  if char_length(btrim(coalesce(p->>'title', ''))) < 10 then
    v_erros := v_erros || jsonb_build_object('aba', 2, 'campo', 'title',
      'mensagem', 'O título deve ter pelo menos 10 caracteres.');
  end if;
  if btrim(coalesce(p->>'summary', '')) = '' then
    v_erros := v_erros || jsonb_build_object('aba', 2, 'campo', 'summary', 'mensagem', 'Escreva o resumo.');
  end if;

  -- Aba 3
  if btrim(coalesce(p->>'general_objective', '')) = '' then
    v_erros := v_erros || jsonb_build_object('aba', 3, 'campo', 'general_objective',
      'mensagem', 'Escreva o objetivo geral.');
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p->'objectives', '[]'::jsonb)) o
    where o->>'type' = 'SPECIFIC_OBJECTIVE'
  ) then
    v_erros := v_erros || jsonb_build_object('aba', 3, 'campo', 'objectives',
      'mensagem', 'Cadastre ao menos um objetivo específico.');
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p->'objectives', '[]'::jsonb)) o
    where o->>'type' = 'EXPECTED_RESULT'
  ) then
    v_erros := v_erros || jsonb_build_object('aba', 3, 'campo', 'expected_results',
      'mensagem', 'Cadastre ao menos um resultado esperado.');
  end if;

  -- Aba 4
  if jsonb_array_length(coalesce(p->'steps', '[]'::jsonb)) = 0 then
    v_erros := v_erros || jsonb_build_object('aba', 4, 'campo', 'steps',
      'mensagem', 'Cadastre ao menos uma etapa da metodologia.');
  end if;

  -- Aba 5
  if jsonb_array_length(coalesce(p->'activities', '[]'::jsonb)) = 0 then
    v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
      'mensagem', 'Cadastre ao menos uma atividade no cronograma.');
  elsif v_total is not null then
    for v_activity in
      select a from jsonb_array_elements(p->'activities') a
      order by (a->>'position')::int nulls last, a->>'title'
    loop
      if (v_activity->>'end_month')::int > v_total then
        v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
          'mensagem', pg_catalog.format(
            'A atividade "%s" termina depois do fim da vigência (mês %s de %s).',
            v_activity->>'title', v_activity->>'end_month', v_total));
      end if;
    end loop;
  end if;

  return v_erros;
end;
$$;

revoke all on function public.plan_total_months(date, date) from public, anon;
grant execute on function public.plan_total_months(date, date) to authenticated;
revoke all on function public.build_plan_snapshot(uuid) from public, anon, authenticated;
revoke all on function public.validate_plan_snapshot(jsonb) from public, anon, authenticated;

-- ============================================================================
-- 4. Convites
-- ============================================================================
create or replace function public.create_invite(
  p_project uuid,
  p_role public.member_role,
  p_days_valid int,
  p_max_uses int
)
returns public.invites
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  v_code text;
  v_bytes bytea;
  v_invite public.invites;
  i int;
begin
  if (select auth.uid()) is null or not public.is_project_coordinator(p_project) then
    raise exception 'Somente o coordenador do projeto pode gerar convites.' using errcode = '42501';
  end if;
  if p_days_valid is null or p_days_valid not between 1 and 90 then
    raise exception 'A validade do convite deve ser de 1 a 90 dias.';
  end if;
  if p_max_uses is null or p_max_uses not between 1 and 100 then
    raise exception 'O número de usos do convite deve ser de 1 a 100.';
  end if;

  loop
    v_code := '';
    v_bytes := extensions.gen_random_bytes(24);
    i := 0;
    -- Rejeição de bytes >= 224 (4 × 56) elimina o viés do módulo.
    while char_length(v_code) < 12 loop
      if i >= 24 then
        v_bytes := extensions.gen_random_bytes(24);
        i := 0;
      end if;
      if get_byte(v_bytes, i) < 224 then
        v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 56) + 1, 1);
      end if;
      i := i + 1;
    end loop;
    exit when not exists (select 1 from public.invites where code = v_code);
  end loop;

  insert into public.invites (project_id, code, role, expires_at, max_uses, created_by)
  values (p_project, v_code, coalesce(p_role, 'RESEARCHER'::public.member_role),
          pg_catalog.now() + pg_catalog.make_interval(days => p_days_valid), p_max_uses, (select auth.uid()))
  returning * into v_invite;

  return v_invite;
end;
$$;

create or replace function public.accept_invite(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.invites;
  v_membership public.memberships;
  v_project_title text;
  v_lab_name text;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para aceitar o convite.' using errcode = '42501';
  end if;

  select * into v_invite
  from public.invites
  where code = btrim(coalesce(p_code, ''))
  for update;

  if not found then
    raise exception 'Convite inválido ou expirado.';
  end if;

  select up.title, l.name into v_project_title, v_lab_name
  from public.umbrella_projects up
  join public.laboratories l on l.id = up.lab_id
  where up.id = v_invite.project_id;

  if public.is_project_coordinator(v_invite.project_id) then
    raise exception 'Você já coordena este projeto.';
  end if;

  select * into v_membership
  from public.memberships
  where project_id = v_invite.project_id and user_id = v_user;

  if found and v_membership.status <> 'REMOVED'::public.membership_status then
    return jsonb_build_object(
      'project_id', v_invite.project_id,
      'project_title', v_project_title,
      'lab_name', v_lab_name,
      'status', v_membership.status,
      'role', v_membership.role
    );
  end if;

  if v_invite.expires_at <= pg_catalog.now() or v_invite.uses >= v_invite.max_uses then
    raise exception 'Convite inválido ou expirado.';
  end if;

  if found then
    update public.memberships
       set status = 'PENDING'::public.membership_status, role = v_invite.role, invite_id = v_invite.id
     where id = v_membership.id
    returning * into v_membership;
  else
    insert into public.memberships (project_id, user_id, role, status, invite_id)
    values (v_invite.project_id, v_user, v_invite.role, 'PENDING'::public.membership_status, v_invite.id)
    returning * into v_membership;
  end if;

  update public.invites set uses = uses + 1 where id = v_invite.id;

  return jsonb_build_object(
    'project_id', v_invite.project_id,
    'project_title', v_project_title,
    'lab_name', v_lab_name,
    'status', v_membership.status,
    'role', v_membership.role
  );
end;
$$;

-- Vínculos do próprio usuário, com nomes de projeto e laboratório (inclusive pedidos pendentes,
-- que ainda não enxergam o projeto pelas políticas RLS).
create or replace function public.my_memberships()
returns table (
  membership_id uuid,
  project_id uuid,
  project_code text,
  project_title text,
  lab_id uuid,
  lab_name text,
  role public.member_role,
  status public.membership_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, up.id, up.code, up.title, l.id, l.name, m.role, m.status
  from public.memberships m
  join public.umbrella_projects up on up.id = m.project_id
  join public.laboratories l on l.id = up.lab_id
  where m.user_id = (select auth.uid())
    and m.status <> 'REMOVED'::public.membership_status
  order by l.name, up.code;
$$;

-- ============================================================================
-- 5. Ciclo do plano: enviar, pedir ajustes, aprovar, mudar status
-- ============================================================================
create or replace function public.submit_plan(p_plan uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_erros jsonb;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or v_plan.researcher_id is distinct from (select auth.uid()) then
    raise exception 'Somente o pesquisador dono do plano pode enviá-lo.' using errcode = '42501';
  end if;
  if v_plan.status not in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status) then
    raise exception 'Este plano não pode ser enviado no status atual (%).', v_plan.status;
  end if;

  v_erros := public.validate_plan_snapshot(public.build_plan_snapshot(p_plan));
  if jsonb_array_length(v_erros) > 0 then
    return jsonb_build_object('ok', false, 'erros', v_erros);
  end if;

  update public.work_plans set status = 'SUBMITTED'::public.plan_status where id = p_plan;
  return jsonb_build_object('ok', true, 'erros', '[]'::jsonb);
end;
$$;

create or replace function public.request_plan_revision(p_plan uuid, p_comment text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.is_project_coordinator(v_plan.project_id) then
    raise exception 'Somente o coordenador do projeto pode pedir ajustes.' using errcode = '42501';
  end if;
  if v_plan.status <> 'SUBMITTED'::public.plan_status then
    raise exception 'Só é possível pedir ajustes em um plano enviado para homologação.';
  end if;
  if char_length(btrim(coalesce(p_comment, ''))) not between 1 and 2000 then
    raise exception 'Escreva um comentário de 1 a 2.000 caracteres explicando os ajustes.';
  end if;

  insert into public.field_comments (plan_id, tab, field, author_id, body)
  values (p_plan, 1, null, (select auth.uid()), btrim(p_comment));

  update public.work_plans set status = 'NEEDS_REVISION'::public.plan_status where id = p_plan;
end;
$$;

create or replace function public.approve_plan(
  p_plan uuid,
  p_frequency public.report_frequency,
  p_due_weekday smallint,
  p_due_day smallint,
  p_require_image boolean,
  p_slots jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_version int;
  v_slot jsonb;
  v_prev_end date;
  v_start date;
  v_end date;
  v_due date;
  v_count int := 0;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.is_project_coordinator(v_plan.project_id) then
    raise exception 'Somente o coordenador do projeto pode homologar o plano.' using errcode = '42501';
  end if;
  if v_plan.status <> 'SUBMITTED'::public.plan_status then
    raise exception 'Só é possível homologar um plano enviado para homologação.';
  end if;
  if v_plan.start_date is null or v_plan.end_date is null then
    raise exception 'O plano precisa ter datas de início e término para ser homologado.';
  end if;
  if p_frequency is null then
    raise exception 'Escolha a frequência dos relatórios.';
  end if;
  if p_frequency in ('WEEKLY'::public.report_frequency, 'BIWEEKLY'::public.report_frequency)
     and (p_due_weekday is null or p_due_weekday not between 0 and 6 or p_due_day is not null) then
    raise exception 'Para relatórios semanais ou quinzenais, informe apenas o dia da semana (0 a 6).';
  end if;
  if p_frequency = 'MONTHLY'::public.report_frequency
     and (p_due_day is null or p_due_day not between 1 and 28 or p_due_weekday is not null) then
    raise exception 'Para relatórios mensais, informe apenas o dia do mês (1 a 28).';
  end if;
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) = 0 then
    raise exception 'A lista de prazos de relatório está vazia.';
  end if;

  -- Valida os prazos calculados pelo engine antes de gravar qualquer coisa.
  for v_slot in select s from jsonb_array_elements(p_slots) s loop
    v_count := v_count + 1;
    begin
      v_start := (v_slot->>'period_start')::date;
      v_end := (v_slot->>'period_end')::date;
      v_due := (v_slot->>'due_date')::date;
    exception when others then
      raise exception 'Prazo % com data inválida.', v_count;
    end;
    if v_start is null or v_end is null or v_due is null or v_end < v_start then
      raise exception 'Prazo % com período inválido.', v_count;
    end if;
    if v_due < v_start or v_due > v_end then
      raise exception 'Prazo % vence fora do próprio período.', v_count;
    end if;
    if v_count = 1 and v_start <> v_plan.start_date then
      raise exception 'O primeiro prazo deve começar na data de início do plano.';
    end if;
    if v_prev_end is not null and v_start <> v_prev_end + 1 then
      raise exception 'Os prazos têm buraco ou sobreposição (prazo %).', v_count;
    end if;
    v_prev_end := v_end;
  end loop;
  if v_prev_end <> v_plan.end_date then
    raise exception 'O último prazo deve terminar na data de término do plano.';
  end if;

  update public.work_plans
     set report_frequency = p_frequency,
         due_weekday = p_due_weekday,
         due_day_of_month = p_due_day,
         require_image = coalesce(p_require_image, false),
         status = 'APPROVED'::public.plan_status
   where id = p_plan;

  select coalesce(max(version_number), 0) + 1 into v_version
  from public.plan_versions where plan_id = p_plan;

  insert into public.plan_versions (plan_id, version_number, snapshot, approved_by)
  values (p_plan, v_version, public.build_plan_snapshot(p_plan), (select auth.uid()));

  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select p_plan, (s->>'period_start')::date, (s->>'period_end')::date, (s->>'due_date')::date
  from jsonb_array_elements(p_slots) s;

  return jsonb_build_object('version_number', v_version, 'slots', v_count);
end;
$$;

create or replace function public.set_plan_status(p_plan uuid, p_status public.plan_status, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.is_project_coordinator(v_plan.project_id) then
    raise exception 'Somente o coordenador do projeto pode mudar o status do plano.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Informe o motivo da mudança de status.';
  end if;
  if not (
    (v_plan.status = 'APPROVED'::public.plan_status
      and p_status in ('SUSPENDED'::public.plan_status, 'CANCELLED'::public.plan_status, 'COMPLETED'::public.plan_status))
    or (v_plan.status = 'SUSPENDED'::public.plan_status
      and p_status in ('APPROVED'::public.plan_status, 'CANCELLED'::public.plan_status))
  ) then
    raise exception 'Mudança de status não permitida: % para %.', v_plan.status, p_status;
  end if;

  update public.work_plans set status = p_status where id = p_plan;

  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values ('work_plans', p_plan, 'STATUS_REASON', (select auth.uid()),
          jsonb_build_object('status', v_plan.status),
          jsonb_build_object('status', p_status, 'reason', btrim(p_reason)));
end;
$$;

-- ============================================================================
-- 6. Duplicar um plano anterior como novo rascunho
-- ============================================================================
create or replace function public.duplicate_plan(p_source uuid, p_target_project uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_src public.work_plans;
  v_new uuid := gen_random_uuid();
  v_obj_map jsonb := '{}'::jsonb;
  v_step_map jsonb := '{}'::jsonb;
  v_new_id uuid;
  r record;
begin
  select * into v_src from public.work_plans where id = p_source;
  if not found or v_src.researcher_id is distinct from v_user then
    raise exception 'Você só pode copiar os seus próprios planos.' using errcode = '42501';
  end if;
  if not public.has_project_role(p_target_project, array['RESEARCHER'::public.member_role]) then
    raise exception 'Você precisa ser pesquisador ativo no projeto de destino.' using errcode = '42501';
  end if;

  insert into public.work_plans (
    id, project_id, researcher_id, title, status, call_notice, grant_type, knowledge_area,
    summary, introduction, justification, general_objective
  ) values (
    v_new, p_target_project, v_user, v_src.title, 'DRAFT'::public.plan_status, v_src.call_notice,
    v_src.grant_type, v_src.knowledge_area, v_src.summary, v_src.introduction,
    v_src.justification, v_src.general_objective
  );

  for r in select * from public.plan_objectives where plan_id = p_source order by position, id loop
    v_new_id := gen_random_uuid();
    v_obj_map := v_obj_map || jsonb_build_object(r.id::text, v_new_id);
    insert into public.plan_objectives (id, plan_id, type, description, position)
    values (v_new_id, v_new, r.type, r.description, r.position);
  end loop;

  for r in select * from public.methodology_steps where plan_id = p_source order by position, id loop
    v_new_id := gen_random_uuid();
    v_step_map := v_step_map || jsonb_build_object(r.id::text, v_new_id);
    insert into public.methodology_steps (id, plan_id, objective_id, title, description, position)
    values (v_new_id, v_new, (v_obj_map->>r.objective_id::text)::uuid, r.title, r.description, r.position);
  end loop;

  insert into public.schedule_activities (plan_id, step_id, title, category, start_month, end_month, position)
  select v_new, (v_step_map->>a.step_id::text)::uuid, a.title, a.category, a.start_month, a.end_month, a.position
  from public.schedule_activities a
  where a.plan_id = p_source;

  insert into public.plan_references (plan_id, citation, position)
  select v_new, citation, position from public.plan_references where plan_id = p_source;

  return v_new;
end;
$$;

-- ============================================================================
-- 7. Permissões das RPCs (o Supabase concede EXECUTE a anon por padrão: revogar)
-- ============================================================================
revoke all on function public.create_invite(uuid, public.member_role, int, int) from public, anon;
grant execute on function public.create_invite(uuid, public.member_role, int, int) to authenticated;

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

revoke all on function public.my_memberships() from public, anon;
grant execute on function public.my_memberships() to authenticated;

revoke all on function public.submit_plan(uuid) from public, anon;
grant execute on function public.submit_plan(uuid) to authenticated;

revoke all on function public.request_plan_revision(uuid, text) from public, anon;
grant execute on function public.request_plan_revision(uuid, text) to authenticated;

revoke all on function public.approve_plan(uuid, public.report_frequency, smallint, smallint, boolean, jsonb) from public, anon;
grant execute on function public.approve_plan(uuid, public.report_frequency, smallint, smallint, boolean, jsonb) to authenticated;

revoke all on function public.set_plan_status(uuid, public.plan_status, text) from public, anon;
grant execute on function public.set_plan_status(uuid, public.plan_status, text) to authenticated;

revoke all on function public.duplicate_plan(uuid, uuid) from public, anon;
grant execute on function public.duplicate_plan(uuid, uuid) to authenticated;
