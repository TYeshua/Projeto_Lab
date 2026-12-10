-- Fase 2B — H1.1 e H1.2: poder da coordenação sobre planos.
--
-- MUDANÇA DE REGRA DE FUNDAÇÃO (pedida pelo responsável, PROMPT-FASE-2B):
--  - A coordenação e o vice editam o conteúdo de QUALQUER plano do laboratório, em qualquer
--    estado (antes: só o bolsista, em rascunho ou ajuste). Nunca o próprio plano: quem é
--    responsável ou co-responsável continua só como bolsista.
--  - A coordenação cria planos para um membro ou para alguém sem conta (convite pessoal ligado ao
--    plano) e pode homologar o plano que ela escreveu ("Enviar já homologado").
--  - "Ninguém aprova o próprio plano" continua para bolsista, orientador e revisor: can_supervise
--    _plan segue excluindo o responsável e os co-responsáveis.
--  - Alteração da coordenação em plano homologado (APPROVED, SUSPENDED, COMPLETED) fica pendente
--    até "Registrar alteração" (coordinator_publish_plan_changes): nova versão em plan_versions,
--    prazos futuros refeitos sem tocar em relatório enviado, aviso ao bolsista e pedido de ciência.
--  - O responsável só muda por transfer_plan, com motivo e auditoria.
-- A IA não ganha nenhuma dessas ações (nenhuma função ai_* nova; as RPCs abaixo recusam token
-- OAuth com client_id).

alter type public.notification_kind add value if not exists 'PLANO_ALTERADO_PELA_COORDENACAO';
alter type public.notification_kind add value if not exists 'PLANO_ATRIBUIDO';
alter type public.notification_kind add value if not exists 'CONVITE_DE_PLANO_ACEITO';

-- Termos de uso e privacidade: versão 2027-02 (poder da coordenação e aparelho confiável).
create or replace function public.current_terms_version()
returns text
language sql
immutable
set search_path = ''
as $$
  select '2027-02'::text;
$$;

-- ============================================================================
-- 1. Modelo: plano aguardando o bolsista e convite pessoal
-- ============================================================================
alter table public.invites
  add column plan_id uuid references public.work_plans(id) on delete cascade,
  add column invited_email text,
  add constraint invites_plan_single_use_chk check (plan_id is null or max_uses = 1),
  add constraint invites_invited_email_chk check (
    invited_email is null or (char_length(invited_email) between 3 and 254 and invited_email ~ '^[^\s@]+@[^\s@]+$')
  );
create index idx_invites_plan_id on public.invites (plan_id) where plan_id is not null;

alter table public.work_plans
  alter column researcher_id drop not null,
  add column pending_invite_id uuid references public.invites(id),
  add column created_by uuid references public.profiles(id),
  add column coordinator_changes_pending_at timestamptz,
  add constraint work_plans_owner_chk check (researcher_id is not null or pending_invite_id is not null);
create index idx_work_plans_pending_invite on public.work_plans (pending_invite_id)
  where pending_invite_id is not null;

comment on column public.work_plans.pending_invite_id is
  'Fase 2B (H1.1): convite pessoal enquanto o plano aguarda o bolsista (researcher_id nulo).';
comment on column public.work_plans.coordinator_changes_pending_at is
  'Fase 2B (H1.2): a coordenação alterou um plano homologado e ainda não registrou a alteração.';

-- Ciência do bolsista sobre uma alteração da coordenação (não precisa concordar para valer).
create table public.plan_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  version_number int not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  changed_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  constraint plan_acknowledgements_unique unique (plan_id, version_number, user_id)
);
create index idx_plan_ack_user_pending on public.plan_acknowledgements (user_id)
  where acknowledged_at is null;
alter table public.plan_acknowledgements enable row level security;
revoke all on public.plan_acknowledgements from public, anon, authenticated;
grant select on public.plan_acknowledgements to authenticated;
create policy plan_acknowledgements_select on public.plan_acknowledgements
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_supervise_plan(plan_id));

-- ============================================================================
-- 2. Quem edita o conteúdo (redefinida uma vez; casos no teste 040)
-- ============================================================================
-- Coordenação ou vice do laboratório do plano (com aal2 ou aparelho confiável), em qualquer
-- estado, desde que não seja responsável nem co-responsável do plano.
create or replace function public.coordinates_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.jwt()) ->> 'client_id' is null
    and exists (
      select 1
      from public.work_plans wp
      join public.umbrella_projects up on up.id = wp.project_id
      where wp.id = p_plan
        and public.is_lab_coordinator(up.lab_id)
        and not public.is_plan_assignee(wp.id, (select auth.uid()))
    );
$$;
revoke all on function public.coordinates_plan(uuid) from public, anon;
grant execute on function public.coordinates_plan(uuid) to authenticated;

-- Casos: (1) responsável/co-responsável em DRAFT ou NEEDS_REVISION; (2) coordenação do plano,
-- em qualquer estado. Orientador e revisor não editam.
create or replace function public.can_edit_plan_content(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.work_plans wp
    where wp.id = p_plan
      and public.is_plan_assignee(wp.id, (select auth.uid()))
      and wp.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status)
  )
  or public.coordinates_plan(p_plan);
$$;

-- A linha alterada precisa continuar editável por quem alterou: responsável ou coordenação.
drop policy work_plans_update on public.work_plans;
create policy work_plans_update on public.work_plans
  for update to authenticated
  using (public.can_edit_plan_content(id))
  with check (public.is_plan_assignee(id, (select auth.uid())) or public.coordinates_plan(id));

-- Marca a alteração pendente quando a coordenação mexe num plano homologado.
create or replace function public._plano_homologado(p_status public.plan_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('APPROVED'::public.plan_status, 'SUSPENDED'::public.plan_status,
                      'COMPLETED'::public.plan_status, 'CANCELLED'::public.plan_status);
$$;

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
     or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar identificadores de vínculo do plano de trabalho.';
  end if;

  -- RPCs (security definer) passam: elas fazem as próprias verificações.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.researcher_id is distinct from old.researcher_id
     or new.pending_invite_id is distinct from old.pending_invite_id
     or new.created_by is distinct from old.created_by then
    raise exception 'O responsável pelo plano só muda por transferência, feita pela coordenação.';
  end if;
  if new.status is distinct from old.status then
    raise exception 'O status do plano só muda pelas ações do sistema (enviar, pedir ajustes, aprovar).';
  end if;
  if new.coordinator_changes_pending_at is distinct from old.coordinator_changes_pending_at then
    raise exception 'Use "Registrar alteração" para concluir as mudanças da coordenação.';
  end if;

  -- Coordenação: conteúdo, frequência, dia de corte, imagem e vigência, em qualquer estado.
  if public.coordinates_plan(old.id) then
    -- A última aba do editor é preferência do bolsista; a coordenação não a troca.
    new.editor_last_tab := old.editor_last_tab;
    if new.report_frequency is distinct from old.report_frequency
       or new.due_weekday is distinct from old.due_weekday
       or new.due_day_of_month is distinct from old.due_day_of_month then
      if new.report_frequency in ('WEEKLY'::public.report_frequency, 'BIWEEKLY'::public.report_frequency)
         and (new.due_weekday is null or new.due_day_of_month is not null) then
        raise exception 'Para relatórios semanais ou quinzenais, informe apenas o dia da semana (0 a 6).';
      end if;
      if new.report_frequency = 'MONTHLY'::public.report_frequency
         and (new.due_day_of_month is null or new.due_weekday is not null) then
        raise exception 'Para relatórios mensais, informe apenas o dia do mês (1 a 28).';
      end if;
    end if;
    if public._plano_homologado(old.status) then
      new.coordinator_changes_pending_at := coalesce(old.coordinator_changes_pending_at, pg_catalog.now());
    end if;
    return new;
  end if;

  if public.is_plan_assignee(old.id, v_actor)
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

-- Partes do plano (objetivos, metodologia, cronograma, referências, dependências): a mudança
-- da coordenação num plano homologado também fica pendente.
create or replace function public._marcar_alteracao_da_coordenacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan uuid := case when tg_op = 'DELETE' then old.plan_id else new.plan_id end;
begin
  if (select auth.uid()) is null or not public.coordinates_plan(v_plan) then
    return null;
  end if;
  update public.work_plans
     set coordinator_changes_pending_at = coalesce(coordinator_changes_pending_at, pg_catalog.now())
   where id = v_plan and public._plano_homologado(status);
  return null;
end;
$$;
revoke all on function public._marcar_alteracao_da_coordenacao() from public, anon, authenticated;

create trigger trg_plan_objectives_coord after insert or update or delete on public.plan_objectives
  for each row execute function public._marcar_alteracao_da_coordenacao();
create trigger trg_methodology_steps_coord after insert or update or delete on public.methodology_steps
  for each row execute function public._marcar_alteracao_da_coordenacao();
create trigger trg_schedule_activities_coord after insert or update or delete on public.schedule_activities
  for each row execute function public._marcar_alteracao_da_coordenacao();
create trigger trg_plan_references_coord after insert or update or delete on public.plan_references
  for each row execute function public._marcar_alteracao_da_coordenacao();
create trigger trg_schedule_dependencies_coord after insert or update or delete on public.schedule_dependencies
  for each row execute function public._marcar_alteracao_da_coordenacao();

-- Permissões para a tela: ganha edit_as_coordination e changes_pending.
create or replace function public.my_plan_permissions(p_plan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'can_view', public.can_view_plan(p_plan),
    'can_edit', public.can_edit_plan_content(p_plan),
    'can_supervise', public.can_supervise_plan(p_plan),
    'is_owner', public.is_plan_assignee(p_plan, (select auth.uid())),
    'is_primary_owner', exists (select 1 from public.work_plans wp where wp.id = p_plan and wp.researcher_id = (select auth.uid())),
    'is_lab_admin', exists (select 1 from public.work_plans wp where wp.id = p_plan and public.is_project_coordinator(wp.project_id)),
    'edit_as_coordination', public.coordinates_plan(p_plan),
    'changes_pending', exists (
      select 1 from public.work_plans wp
      where wp.id = p_plan and wp.coordinator_changes_pending_at is not null
        and public.coordinates_plan(p_plan)
    )
  );
$$;

-- ============================================================================
-- 3. Prazos: refaz os futuros sem tocar no que já tem relatório
-- ============================================================================
create or replace function public._reconcile_future_slots(p_plan uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_hoje date;
  v_desde date;
  v_cut smallint;
  v_criados int := 0;
  v_removidos int := 0;
begin
  select * into v_plan from public.work_plans where id = p_plan;
  if v_plan.researcher_id is null or v_plan.report_frequency is null
     or v_plan.start_date is null or v_plan.end_date is null then
    return jsonb_build_object('criados', 0, 'removidos', 0);
  end if;
  select (pg_catalog.now() at time zone l.timezone)::date into v_hoje
    from public.umbrella_projects up join public.laboratories l on l.id = up.lab_id
   where up.id = v_plan.project_id;
  select pa.follow_from into v_desde from public.plan_adoptions pa where pa.plan_id = p_plan;
  v_desde := greatest(coalesce(v_desde, v_hoje), v_hoje);
  v_cut := case when v_plan.report_frequency = 'MONTHLY'::public.report_frequency
                then v_plan.due_day_of_month else v_plan.due_weekday end;

  -- Futuros sem relatório que não cabem mais nas regras novas.
  delete from public.report_slots rs
   where rs.plan_id = p_plan
     and rs.due_date >= v_desde
     and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)
     and not exists (
       select 1
         from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, v_plan.report_frequency, v_cut) n
        where n.period_start = rs.period_start and n.period_end = rs.period_end and n.due_date = rs.due_date
     );
  get diagnostics v_removidos = row_count;

  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select p_plan, n.period_start, n.period_end, n.due_date
    from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, v_plan.report_frequency, v_cut) n
   where n.due_date >= v_desde
     and not exists (
       select 1 from public.report_slots rs
       where rs.plan_id = p_plan and rs.period_end >= n.period_start and rs.period_start <= n.period_end
     )
  on conflict (plan_id, period_start) do nothing;
  get diagnostics v_criados = row_count;

  return jsonb_build_object('criados', v_criados, 'removidos', v_removidos);
end;
$$;
revoke all on function public._reconcile_future_slots(uuid) from public, anon, authenticated;

-- Prazos de um plano homologado que acabou de ganhar responsável (convite aceito).
create or replace function public._generate_slots_if_missing(p_plan uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_cut smallint;
  v_count int;
begin
  select * into v_plan from public.work_plans where id = p_plan;
  if v_plan.researcher_id is null or not public._plano_homologado(v_plan.status)
     or v_plan.status = 'CANCELLED'::public.plan_status
     or v_plan.report_frequency is null
     or exists (select 1 from public.report_slots where plan_id = p_plan) then
    return 0;
  end if;
  v_cut := case when v_plan.report_frequency = 'MONTHLY'::public.report_frequency
                then v_plan.due_day_of_month else v_plan.due_weekday end;
  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select p_plan, s.period_start, s.period_end, s.due_date
    from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, v_plan.report_frequency, v_cut) s
  on conflict (plan_id, period_start) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public._generate_slots_if_missing(uuid) from public, anon, authenticated;

-- ============================================================================
-- 4. Plano criado pela coordenação
-- ============================================================================
-- Para um membro ativo do projeto (p_researcher) ou, sem ele, com convite pessoal de uso único.
create or replace function public.coordinator_create_plan(
  p_project uuid,
  p_title text,
  p_researcher uuid default null,
  p_invited_email text default null,
  p_days_valid int default 30
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_invite public.invites;
  v_plan_id uuid;
  v_lab uuid;
  v_email text := nullif(lower(btrim(coalesce(p_invited_email, ''))), '');
begin
  if v_actor is null or (select auth.jwt()) ->> 'client_id' is not null
     or not public.is_project_coordinator(p_project) then
    raise exception 'Somente a coordenação do laboratório cria planos para outras pessoas.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 300 then
    raise exception 'Dê um título ao plano (3 a 300 caracteres).';
  end if;
  select up.lab_id into v_lab from public.umbrella_projects up where up.id = p_project;

  if p_researcher is not null then
    if p_researcher = v_actor then
      raise exception 'Para um plano seu, crie pelo caminho do bolsista: a coordenação não homologa o próprio plano.';
    end if;
    if not exists (
      select 1 from public.memberships m
      where m.project_id = p_project and m.user_id = p_researcher
        and m.status = 'ACTIVE'::public.membership_status
        and m.role = 'RESEARCHER'::public.member_role
    ) then
      raise exception 'A pessoa precisa ser pesquisadora ativa deste projeto.';
    end if;
    insert into public.work_plans (project_id, researcher_id, title, created_by)
    values (p_project, p_researcher, btrim(p_title), v_actor)
    returning id into v_plan_id;
    perform public._notify(p_researcher, v_lab, 'PLANO_ATRIBUIDO'::public.notification_kind,
      'work_plans', v_plan_id, 'A coordenação criou um plano para você',
      btrim(p_title), 'plano-atribuido:' || v_plan_id);
  else
    v_invite := public.create_invite(p_project, 'RESEARCHER'::public.member_role,
                                     coalesce(p_days_valid, 30), 1, true);
    insert into public.work_plans (project_id, researcher_id, pending_invite_id, title, created_by)
    values (p_project, null, v_invite.id, btrim(p_title), v_actor)
    returning id into v_plan_id;
    update public.invites set plan_id = v_plan_id, invited_email = v_email
     where id = v_invite.id
    returning * into v_invite;
  end if;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', v_plan_id, 'PLANO_CRIADO_PELA_COORDENACAO', v_actor, jsonb_build_object(
    'responsavel', p_researcher, 'convite', v_invite.id, 'email', v_email));

  return jsonb_build_object(
    'plan_id', v_plan_id,
    'invite_code', v_invite.code,
    'invite_expires_at', v_invite.expires_at
  );
end;
$$;

-- Convite pessoal novo para um plano que ainda aguarda o bolsista (o anterior deixa de valer).
create or replace function public.renew_plan_invite(p_plan uuid, p_invited_email text default null, p_days_valid int default 30)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_invite public.invites;
  v_email text := nullif(lower(btrim(coalesce(p_invited_email, ''))), '');
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.coordinates_plan(p_plan) then
    raise exception 'Somente a coordenação do laboratório renova o convite do plano.' using errcode = '42501';
  end if;
  if v_plan.researcher_id is not null then
    raise exception 'Este plano já tem responsável.';
  end if;
  update public.invites
     set expires_at = least(expires_at, pg_catalog.now() - interval '1 second')
   where id = v_plan.pending_invite_id;
  v_invite := public.create_invite(v_plan.project_id, 'RESEARCHER'::public.member_role,
                                   coalesce(p_days_valid, 30), 1, true);
  update public.invites set plan_id = p_plan,
         invited_email = coalesce(v_email, (select i.invited_email from public.invites i where i.id = v_plan.pending_invite_id))
   where id = v_invite.id
  returning * into v_invite;
  update public.work_plans set pending_invite_id = v_invite.id where id = p_plan;
  return jsonb_build_object('invite_code', v_invite.code, 'invite_expires_at', v_invite.expires_at);
end;
$$;

-- Convite do plano: além do vínculo (já ativo, porque a coordenação escolheu a pessoa), torna a
-- pessoa responsável pelo plano. Quem já tem plano ativo no mesmo projeto não aceita sozinho:
-- a coordenação confirma com transfer_plan.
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
  v_lab uuid;
  v_target_status public.membership_status;
  v_plan public.work_plans;
  v_coord uuid;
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

  select up.title, l.name, l.id into v_project_title, v_lab_name, v_lab
  from public.umbrella_projects up
  join public.laboratories l on l.id = up.lab_id
  where up.id = v_invite.project_id;

  if public.is_project_coordinator(v_invite.project_id) then
    raise exception 'Você já coordena este projeto.';
  end if;

  select * into v_membership
  from public.memberships
  where project_id = v_invite.project_id and user_id = v_user;

  -- Convite comum: quem já é membro só recebe a situação atual.
  if v_invite.plan_id is null and found and v_membership.status <> 'REMOVED'::public.membership_status then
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

  if v_invite.plan_id is not null then
    select * into v_plan from public.work_plans where id = v_invite.plan_id for update;
    if v_plan.researcher_id is not null or v_plan.pending_invite_id is distinct from v_invite.id then
      raise exception 'Convite inválido ou expirado.';
    end if;
    if exists (
      select 1 from public.work_plans wp
      where wp.project_id = v_invite.project_id and wp.researcher_id = v_user
        and wp.status not in ('COMPLETED'::public.plan_status, 'CANCELLED'::public.plan_status)
    ) then
      raise exception 'Você já tem um plano ativo neste projeto. Peça à coordenação para confirmar: ela pode passar este plano para você.';
    end if;
  end if;

  v_target_status := case
    when v_invite.auto_approve or v_invite.plan_id is not null then 'ACTIVE'::public.membership_status
    else 'PENDING'::public.membership_status
  end;

  if v_membership.id is not null then
    update public.memberships
       set status = case when status = 'ACTIVE'::public.membership_status then status else v_target_status end,
           role = case when status = 'ACTIVE'::public.membership_status and v_invite.plan_id is not null
                       then role else v_invite.role end,
           invite_id = v_invite.id
     where id = v_membership.id
    returning * into v_membership;
  else
    insert into public.memberships (project_id, user_id, role, status, invite_id)
    values (v_invite.project_id, v_user, v_invite.role, v_target_status, v_invite.id)
    returning * into v_membership;
  end if;

  update public.invites set uses = uses + 1 where id = v_invite.id;

  if v_invite.plan_id is not null then
    update public.work_plans
       set researcher_id = v_user, pending_invite_id = null
     where id = v_invite.plan_id;
    perform public._generate_slots_if_missing(v_invite.plan_id);
    for v_coord in
      select x from public.laboratories l,
             unnest(array[l.coordinator_id, l.vice_coordinator_id]) x
       where l.id = v_lab and x is not null
    loop
      perform public._notify(v_coord, v_lab, 'CONVITE_DE_PLANO_ACEITO'::public.notification_kind,
        'work_plans', v_invite.plan_id, 'Convite do plano aceito', v_plan.title,
        'convite-plano-aceito:' || v_invite.id);
    end loop;
    insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
    values ('work_plans', v_invite.plan_id, 'CONVITE_DE_PLANO_ACEITO', v_user,
            jsonb_build_object('convite', v_invite.id));
  end if;

  return jsonb_build_object(
    'project_id', v_invite.project_id,
    'project_title', v_project_title,
    'lab_name', v_lab_name,
    'status', v_membership.status,
    'role', v_membership.role,
    'plan_id', v_invite.plan_id
  );
end;
$$;

-- Revogar o convite de um plano que aguarda o bolsista é feito por renew_plan_invite ou pela
-- exclusão do plano; o revoke_invite comum não mexe no plano.

-- ============================================================================
-- 5. Homologar: a coordenação também homologa, direto do rascunho, o plano que ela criou
-- ============================================================================
create or replace function public.approve_plan(
  p_plan uuid,
  p_frequency public.report_frequency,
  p_due_weekday smallint,
  p_due_day smallint,
  p_require_image boolean default false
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
  v_count int := 0;
  v_erros jsonb;
  v_pela_coordenacao boolean;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode homologá-lo.' using errcode = '42501';
  end if;
  -- "Enviar já homologado": só o plano criado pela coordenação (created_by). O rascunho do
  -- bolsista continua esperando o envio dele (T-DB-1A-02j).
  v_pela_coordenacao := public.coordinates_plan(p_plan)
    and v_plan.created_by is not null
    and v_plan.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status);
  if v_plan.status <> 'SUBMITTED'::public.plan_status and not v_pela_coordenacao then
    raise exception 'Só é possível homologar um plano enviado para homologação.';
  end if;
  if v_plan.start_date is null or v_plan.end_date is null then
    raise exception 'O plano precisa ter datas de início e término para ser homologado.';
  end if;
  if v_pela_coordenacao then
    v_erros := public.validate_plan_snapshot(public.build_plan_snapshot(p_plan));
    if jsonb_array_length(coalesce(v_erros, '[]'::jsonb)) > 0 then
      raise exception 'O plano ainda tem partes incompletas: %', v_erros -> 0 ->> 'mensagem';
    end if;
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

  update public.work_plans
     set report_frequency = p_frequency,
         due_weekday = p_due_weekday,
         due_day_of_month = p_due_day,
         require_image = coalesce(p_require_image, false),
         status = 'APPROVED'::public.plan_status,
         coordinator_changes_pending_at = null
   where id = p_plan;

  select coalesce(max(version_number), 0) + 1 into v_version
  from public.plan_versions where plan_id = p_plan;

  insert into public.plan_versions (plan_id, version_number, snapshot, approved_by)
  values (p_plan, v_version, public.build_plan_snapshot(p_plan), (select auth.uid()));

  -- Sem responsável (convite pendente), os prazos nascem quando o bolsista aceitar. Com ele,
  -- a gravação é estrita: um prazo em conflito aborta a homologação inteira (T-DB-1A-08).
  if v_plan.researcher_id is not null then
    insert into public.report_slots (plan_id, period_start, period_end, due_date)
    select p_plan, s.period_start, s.period_end, s.due_date
      from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, p_frequency,
             case when p_frequency = 'MONTHLY'::public.report_frequency then p_due_day else p_due_weekday end) s;
    get diagnostics v_count = row_count;
  end if;

  if v_pela_coordenacao then
    insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
    values ('work_plans', p_plan, 'HOMOLOGADO_PELA_COORDENACAO', (select auth.uid()),
            jsonb_build_object('status_anterior', v_plan.status, 'versao', v_version));
  end if;

  return jsonb_build_object('version_number', v_version, 'slots', v_count);
end;
$$;

-- ============================================================================
-- 6. Registrar a alteração da coordenação em plano homologado
-- ============================================================================
create or replace function public.coordinator_publish_plan_changes(p_plan uuid, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_version int;
  v_prazos jsonb;
  v_lab uuid;
  v_pessoa uuid;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.coordinates_plan(p_plan) then
    raise exception 'Somente a coordenação do laboratório registra alterações no plano.' using errcode = '42501';
  end if;
  if not public._plano_homologado(v_plan.status) then
    raise exception 'Em plano ainda não homologado, a alteração já vale como está.';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'Explique a alteração em pelo menos 10 caracteres.';
  end if;
  if v_plan.start_date is null or v_plan.end_date is null or v_plan.end_date <= v_plan.start_date then
    raise exception 'O plano precisa de início e término válidos.';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_version
  from public.plan_versions where plan_id = p_plan;
  insert into public.plan_versions (plan_id, version_number, snapshot, approved_by)
  values (p_plan, v_version, public.build_plan_snapshot(p_plan), (select auth.uid()));

  -- Concluído ou cancelado não ganha prazos novos.
  v_prazos := case when v_plan.status in ('APPROVED'::public.plan_status, 'SUSPENDED'::public.plan_status)
                   then public._reconcile_future_slots(p_plan)
                   else jsonb_build_object('criados', 0, 'removidos', 0) end;

  update public.work_plans set coordinator_changes_pending_at = null where id = p_plan;

  select up.lab_id into v_lab from public.umbrella_projects up where up.id = v_plan.project_id;
  for v_pessoa in
    select v_plan.researcher_id where v_plan.researcher_id is not null
    union
    select wpm.user_id from public.work_plan_members wpm where wpm.plan_id = p_plan
  loop
    insert into public.plan_acknowledgements (plan_id, version_number, user_id, reason, changed_by)
    values (p_plan, v_version, v_pessoa, btrim(p_reason), (select auth.uid()))
    on conflict do nothing;
    perform public._notify(v_pessoa, v_lab, 'PLANO_ALTERADO_PELA_COORDENACAO'::public.notification_kind,
      'work_plans', p_plan, 'A coordenação alterou o seu plano', left(btrim(p_reason), 500),
      'plano-alterado:' || p_plan || ':' || v_version);
  end loop;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', p_plan, 'PLANO_ALTERADO_PELA_COORDENACAO', (select auth.uid()),
          jsonb_build_object('versao', v_version, 'motivo', btrim(p_reason), 'prazos', v_prazos));

  return jsonb_build_object('version_number', v_version, 'prazos', v_prazos);
end;
$$;

-- Frequência, dia de corte e imagem de um plano homologado, já registrando a alteração.
create or replace function public.coordinator_set_report_rules(
  p_plan uuid,
  p_frequency public.report_frequency,
  p_due_weekday smallint,
  p_due_day smallint,
  p_require_image boolean,
  p_reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.coordinates_plan(p_plan) then
    raise exception 'Somente a coordenação do laboratório muda as regras de relatório.' using errcode = '42501';
  end if;
  if not public._plano_homologado(v_plan.status) then
    raise exception 'As regras de relatório são definidas na homologação.';
  end if;
  if p_frequency in ('WEEKLY'::public.report_frequency, 'BIWEEKLY'::public.report_frequency)
     and (p_due_weekday is null or p_due_weekday not between 0 and 6 or p_due_day is not null) then
    raise exception 'Para relatórios semanais ou quinzenais, informe apenas o dia da semana (0 a 6).';
  end if;
  if p_frequency = 'MONTHLY'::public.report_frequency
     and (p_due_day is null or p_due_day not between 1 and 28 or p_due_weekday is not null) then
    raise exception 'Para relatórios mensais, informe apenas o dia do mês (1 a 28).';
  end if;
  if p_frequency is null then
    raise exception 'Escolha a frequência dos relatórios.';
  end if;
  update public.work_plans
     set report_frequency = p_frequency, due_weekday = p_due_weekday,
         due_day_of_month = p_due_day, require_image = coalesce(p_require_image, false)
   where id = p_plan;
  return public.coordinator_publish_plan_changes(p_plan, p_reason);
end;
$$;

-- Ciência do bolsista.
create or replace function public.acknowledge_plan_change(p_plan uuid, p_version int)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  update public.plan_acknowledgements
     set acknowledged_at = pg_catalog.now()
   where plan_id = p_plan and version_number = p_version
     and user_id = (select auth.uid()) and acknowledged_at is null;
  if not found then
    return false;
  end if;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', p_plan, 'CIENCIA_DA_ALTERACAO', (select auth.uid()),
          jsonb_build_object('versao', p_version));
  return true;
end;
$$;

-- ============================================================================
-- 7. Transferir o plano e mudar o status
-- ============================================================================
create or replace function public.transfer_plan(p_plan uuid, p_new_researcher uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_lab uuid;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.coordinates_plan(p_plan) then
    raise exception 'Somente a coordenação do laboratório transfere planos.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'Explique a transferência em pelo menos 10 caracteres.';
  end if;
  if p_new_researcher is null or p_new_researcher = v_plan.researcher_id then
    raise exception 'Escolha outra pessoa para ser responsável pelo plano.';
  end if;
  if p_new_researcher = (select auth.uid()) then
    raise exception 'A coordenação não fica responsável pelo plano: ela não homologaria o próprio plano.';
  end if;
  if not exists (
    select 1 from public.memberships m
    where m.project_id = v_plan.project_id and m.user_id = p_new_researcher
      and m.status = 'ACTIVE'::public.membership_status
      and m.role = 'RESEARCHER'::public.member_role
  ) then
    raise exception 'A pessoa precisa ser pesquisadora ativa deste projeto.';
  end if;

  if v_plan.pending_invite_id is not null then
    update public.invites
       set expires_at = least(expires_at, pg_catalog.now() - interval '1 second')
     where id = v_plan.pending_invite_id;
  end if;
  delete from public.work_plan_members where plan_id = p_plan and user_id = p_new_researcher;
  update public.work_plans
     set researcher_id = p_new_researcher, pending_invite_id = null
   where id = p_plan;
  perform public._generate_slots_if_missing(p_plan);

  select up.lab_id into v_lab from public.umbrella_projects up where up.id = v_plan.project_id;
  perform public._notify(p_new_researcher, v_lab, 'PLANO_ATRIBUIDO'::public.notification_kind,
    'work_plans', p_plan, 'Um plano passou para você', v_plan.title,
    'plano-transferido:' || p_plan || ':' || p_new_researcher);
  perform public._notify(v_plan.researcher_id, v_lab, 'PLANO_ALTERADO_PELA_COORDENACAO'::public.notification_kind,
    'work_plans', p_plan, 'O plano passou para outra pessoa', left(btrim(p_reason), 500),
    'plano-transferido-de:' || p_plan || ':' || pg_catalog.now()::text);

  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values ('work_plans', p_plan, 'PLANO_TRANSFERIDO', (select auth.uid()),
          jsonb_build_object('responsavel', v_plan.researcher_id),
          jsonb_build_object('responsavel', p_new_researcher, 'motivo', btrim(p_reason)));
end;
$$;

-- Status: quem supervisiona mantém as transições de antes; a coordenação passa livremente entre
-- homologado, suspenso, concluído e cancelado (com motivo e auditoria).
create or replace function public.set_plan_status(p_plan uuid, p_status public.plan_status, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_coord boolean;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode mudar o status.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Informe o motivo da mudança de status.';
  end if;
  v_coord := public.coordinates_plan(p_plan);
  if not (
    (v_plan.status = 'APPROVED'::public.plan_status
      and p_status in ('SUSPENDED'::public.plan_status, 'CANCELLED'::public.plan_status, 'COMPLETED'::public.plan_status))
    or (v_plan.status = 'SUSPENDED'::public.plan_status
      and p_status in ('APPROVED'::public.plan_status, 'CANCELLED'::public.plan_status))
    or (v_coord and public._plano_homologado(v_plan.status) and public._plano_homologado(p_status)
        and p_status <> v_plan.status and v_plan.report_frequency is not null)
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

revoke all on function public.coordinator_create_plan(uuid, text, uuid, text, int) from public, anon;
revoke all on function public.renew_plan_invite(uuid, text, int) from public, anon;
revoke all on function public.coordinator_publish_plan_changes(uuid, text) from public, anon;
revoke all on function public.coordinator_set_report_rules(uuid, public.report_frequency, smallint, smallint, boolean, text) from public, anon;
revoke all on function public.acknowledge_plan_change(uuid, int) from public, anon;
revoke all on function public.transfer_plan(uuid, uuid, text) from public, anon;
grant execute on function public.coordinator_create_plan(uuid, text, uuid, text, int) to authenticated;
grant execute on function public.renew_plan_invite(uuid, text, int) to authenticated;
grant execute on function public.coordinator_publish_plan_changes(uuid, text) to authenticated;
grant execute on function public.coordinator_set_report_rules(uuid, public.report_frequency, smallint, smallint, boolean, text) to authenticated;
grant execute on function public.acknowledge_plan_change(uuid, int) to authenticated;
grant execute on function public.transfer_plan(uuid, uuid, text) to authenticated;

-- Pendências de ciência da pessoa (tela inicial e página do plano).
create or replace function public.my_pending_plan_acknowledgements()
returns table (plan_id uuid, plan_title text, version_number int, reason text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.plan_id, wp.title, a.version_number, a.reason, a.created_at
    from public.plan_acknowledgements a
    join public.work_plans wp on wp.id = a.plan_id
   where a.user_id = (select auth.uid()) and a.acknowledged_at is null
   order by a.created_at desc;
$$;
revoke all on function public.my_pending_plan_acknowledgements() from public, anon;
grant execute on function public.my_pending_plan_acknowledgements() to authenticated;
