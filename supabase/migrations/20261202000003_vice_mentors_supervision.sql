-- Papéis de supervisão:
--  * vice-coordenador(a) do laboratório, com os mesmos poderes do coordenador;
--  * orientador(a) designado(a) pelo coordenador para pesquisadores específicos (ex.: pós-doc → IC);
--  * revisor(a) do projeto com todos os poderes de revisão (comentar, pedir ajustes, homologar,
--    mudar status, validar relatórios). Administração do laboratório fica com coordenador e vice.
-- Regra geral: ninguém supervisiona o próprio plano.

-- ============================================================================
-- 1. Vice-coordenador(a)
-- ============================================================================
alter table public.laboratories
  add column vice_coordinator_id uuid references public.profiles(id),
  add constraint laboratories_vice_distinct_chk check (vice_coordinator_id is distinct from coordinator_id);

create index idx_laboratories_vice_coordinator_id on public.laboratories(vice_coordinator_id);

create or replace function public.is_lab_coordinator(p_lab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.laboratories l
    where l.id = p_lab
      and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
  );
$$;

create or replace function public.is_project_coordinator(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    where up.id = p_project
      and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
  );
$$;

create or replace function public.shares_project_with(p_target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    where (
      (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
      or exists (
        select 1 from public.memberships m_self
        where m_self.project_id = up.id
          and m_self.user_id = (select auth.uid())
          and m_self.status = 'ACTIVE'::public.membership_status
      )
    )
    and (
      p_target_user in (l.coordinator_id, l.vice_coordinator_id)
      or exists (
        select 1 from public.memberships m_other
        where m_other.project_id = up.id
          and m_other.user_id = p_target_user
          and (
            m_other.status = 'ACTIVE'::public.membership_status
            or (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
          )
      )
    )
  );
$$;

drop policy laboratories_select on public.laboratories;
create policy laboratories_select on public.laboratories
  for select to authenticated
  using (
    (select auth.uid()) in (coordinator_id, vice_coordinator_id)
    or exists (
      select 1
      from public.umbrella_projects up
      join public.memberships m on m.project_id = up.id
      where up.lab_id = laboratories.id
        and m.user_id = (select auth.uid())
        and m.status = 'ACTIVE'::public.membership_status
    )
  );

drop policy laboratories_update on public.laboratories;
create policy laboratories_update on public.laboratories
  for update to authenticated
  using (public.is_lab_coordinator(id))
  with check (public.is_lab_coordinator(id) or coordinator_id = (select auth.uid()));

-- Coordenador e vice editam o laboratório; só o titular troca coordenador ou vice.
create or replace function public.enforce_laboratory_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if (new.coordinator_id is distinct from old.coordinator_id
      or new.vice_coordinator_id is distinct from old.vice_coordinator_id)
     and (select auth.uid()) is distinct from old.coordinator_id then
    raise exception 'Só o(a) coordenador(a) titular pode definir o coordenador ou o vice.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_laboratory_update_rules() from public, anon, authenticated;

create trigger trg_laboratories_enforce_update
  before update on public.laboratories
  for each row execute function public.enforce_laboratory_update_rules();

-- ============================================================================
-- 2. Orientações (mentor → orientando dentro de um projeto)
-- ============================================================================
create table public.mentorships (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  mentor_id uuid not null references public.profiles(id) on delete cascade,
  mentee_id uuid not null references public.profiles(id) on delete cascade,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint mentorships_distinct_chk check (mentor_id <> mentee_id),
  constraint mentorships_unique_key unique (project_id, mentor_id, mentee_id)
);
create index idx_mentorships_project_id on public.mentorships(project_id);
create index idx_mentorships_mentor_id on public.mentorships(mentor_id);
create index idx_mentorships_mentee_id on public.mentorships(mentee_id);
create index idx_mentorships_created_by on public.mentorships(created_by);

alter table public.mentorships enable row level security;
revoke truncate, references, trigger on public.mentorships from anon, authenticated;

create policy mentorships_select on public.mentorships
  for select to authenticated
  using (
    mentor_id = (select auth.uid())
    or mentee_id = (select auth.uid())
    or public.is_project_member(project_id)
  );

create policy mentorships_insert on public.mentorships
  for insert to authenticated
  with check (public.is_project_coordinator(project_id) and created_by = (select auth.uid()));

create policy mentorships_delete on public.mentorships
  for delete to authenticated
  using (public.is_project_coordinator(project_id));

create or replace function public.enforce_mentorship_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.memberships m
    where m.project_id = new.project_id and m.user_id = new.mentee_id
      and m.status = 'ACTIVE'::public.membership_status and m.role = 'RESEARCHER'::public.member_role
  ) then
    raise exception 'O(a) orientando(a) precisa ser pesquisador(a) ativo(a) no projeto.';
  end if;
  if not exists (
    select 1 from public.memberships m
    where m.project_id = new.project_id and m.user_id = new.mentor_id
      and m.status = 'ACTIVE'::public.membership_status
  ) and not exists (
    select 1 from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    where up.id = new.project_id and new.mentor_id in (l.coordinator_id, l.vice_coordinator_id)
  ) then
    raise exception 'O(a) orientador(a) precisa ser membro ativo do projeto ou coordenar o laboratório.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_mentorship_rules() from public, anon, authenticated;

create trigger trg_mentorships_rules
  before insert on public.mentorships
  for each row execute function public.enforce_mentorship_rules();

create trigger trg_audit_mentorships
  after insert or delete on public.mentorships
  for each row execute function public.record_audit_log();

-- ============================================================================
-- 3. Quem supervisiona um plano
-- ============================================================================
-- Coordenador/vice do laboratório, revisor ativo do projeto ou orientador designado do autor
-- (ainda membro ativo do projeto, ou coordenador). Nunca o próprio autor.
create or replace function public.can_supervise_plan(p_plan uuid)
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
      and wp.researcher_id <> (select auth.uid())
      and (
        public.is_project_coordinator(wp.project_id)
        or public.has_project_role(wp.project_id, array['REVIEWER'::public.member_role])
        or exists (
          select 1 from public.mentorships ms
          where ms.project_id = wp.project_id
            and ms.mentee_id = wp.researcher_id
            and ms.mentor_id = (select auth.uid())
            and public.is_project_member(wp.project_id)
        )
      )
  );
$$;

create or replace function public.can_view_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.work_plans wp
    where wp.id = p_plan and wp.researcher_id = (select auth.uid())
  ) or public.can_supervise_plan(p_plan);
$$;

revoke all on function public.can_supervise_plan(uuid) from public, anon;
grant execute on function public.can_supervise_plan(uuid) to authenticated;

-- Comentários por campo: quem supervisiona, com o plano em revisão
drop policy field_comments_insert on public.field_comments;
create policy field_comments_insert on public.field_comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and resolved = false
    and resolved_by is null
    and resolved_at is null
    and public.can_supervise_plan(plan_id)
    and exists (
      select 1 from public.work_plans wp
      where wp.id = plan_id
        and wp.status in ('SUBMITTED'::public.plan_status, 'NEEDS_REVISION'::public.plan_status)
    )
  );

-- Revisão de relatórios: quem supervisiona o plano (o autor fica de fora pela própria função)
drop policy report_reviews_insert on public.report_reviews;
create policy report_reviews_insert on public.report_reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1 from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id <> (select auth.uid())
        and public.can_supervise_plan(pr.plan_id)
    )
  );

-- ============================================================================
-- 4. RPCs do ciclo do plano passam a aceitar quem supervisiona
-- ============================================================================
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
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode pedir ajustes.' using errcode = '42501';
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
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode homologá-lo.' using errcode = '42501';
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
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode mudar o status.' using errcode = '42501';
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
-- 5. Consultas de permissão para o frontend (a regra mora só no banco)
-- ============================================================================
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
    'is_owner', exists (select 1 from public.work_plans wp where wp.id = p_plan and wp.researcher_id = (select auth.uid())),
    'is_lab_admin', exists (select 1 from public.work_plans wp where wp.id = p_plan and public.is_project_coordinator(wp.project_id))
  );
$$;

create or replace function public.supervised_plan_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select wp.id from public.work_plans wp where public.can_supervise_plan(wp.id);
$$;

revoke all on function public.my_plan_permissions(uuid) from public, anon;
grant execute on function public.my_plan_permissions(uuid) to authenticated;
revoke all on function public.supervised_plan_ids() from public, anon;
grant execute on function public.supervised_plan_ids() to authenticated;
