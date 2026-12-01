-- Migração inicial da Fase 0: tipos, tabelas do núcleo, funções auxiliares, RLS e triggers.

-- ============================================================================
-- 1. TIPOS ENUMERADOS (4.2.1)
-- ============================================================================

create type public.academic_level as enum (
  'IC',
  'MESTRADO',
  'DOUTORADO',
  'POSDOC',
  'OUTRO'
);

create type public.member_role as enum (
  'REVIEWER',
  'RESEARCHER'
);

create type public.membership_status as enum (
  'PENDING',
  'ACTIVE',
  'REMOVED'
);

create type public.plan_status as enum (
  'DRAFT',
  'SUBMITTED',
  'NEEDS_REVISION',
  'APPROVED',
  'COMPLETED',
  'SUSPENDED',
  'CANCELLED'
);

create type public.report_frequency as enum (
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY'
);

create type public.objective_type as enum (
  'SPECIFIC_OBJECTIVE',
  'EXPECTED_RESULT'
);

create type public.activity_category as enum (
  'METHODOLOGY',
  'PUBLICATION',
  'IP_SOFTWARE',
  'INSTITUTIONAL'
);

create type public.report_status as enum (
  'SUBMITTED',
  'VALIDATED',
  'NEEDS_ADJUSTMENT',
  'SCOPE_ALERT'
);

create type public.review_action as enum (
  'VALIDATE',
  'REQUEST_ADJUSTMENT',
  'FLAG_SCOPE'
);

create type public.evidence_type as enum (
  'IMAGE',
  'EXTERNAL_LINK',
  'COMMIT'
);

-- ============================================================================
-- 2. TABELAS E ÍNDICES DE CHAVE ESTRANGEIRA (4.2.2)
-- ============================================================================

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  academic_level public.academic_level,
  lattes_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.laboratories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  institution text,
  coordinator_id uuid not null references public.profiles(id),
  threshold_attention smallint not null default 10,
  threshold_critical smallint not null default 25,
  threshold_out_of_scope smallint not null default 25,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint laboratories_thresholds_chk check (
    threshold_attention > 0
    and threshold_attention < threshold_critical
    and threshold_critical <= 100
  ),
  constraint laboratories_out_of_scope_chk check (
    threshold_out_of_scope between 0 and 100
  )
);
create index idx_laboratories_coordinator_id on public.laboratories(coordinator_id);

create table public.umbrella_projects (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.laboratories(id) on delete cascade,
  code text not null,
  title text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint umbrella_projects_lab_code_key unique (lab_id, code)
);
create index idx_umbrella_projects_lab_id on public.umbrella_projects(lab_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  code text not null unique,
  role public.member_role not null default 'RESEARCHER',
  expires_at timestamptz not null,
  max_uses int not null default 20,
  uses int not null default 0,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invites_code_unambiguous_chk check (
    char_length(code) >= 10
    and code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]+$'
  ),
  constraint invites_uses_chk check (max_uses > 0 and uses >= 0 and uses <= max_uses)
);
create index idx_invites_project_id on public.invites(project_id);
create index idx_invites_created_by on public.invites(created_by);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null,
  status public.membership_status not null default 'PENDING',
  invite_id uuid null references public.invites(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memberships_project_user_key unique (project_id, user_id)
);
create index idx_memberships_project_id on public.memberships(project_id);
create index idx_memberships_user_id on public.memberships(user_id);
create index idx_memberships_invite_id on public.memberships(invite_id);

create table public.work_plans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  researcher_id uuid not null references public.profiles(id),
  title text not null,
  status public.plan_status not null default 'DRAFT',
  call_notice text,
  grant_type text,
  knowledge_area text,
  start_date date,
  end_date date,
  summary text,
  introduction text,
  justification text,
  general_objective text,
  report_frequency public.report_frequency,
  due_weekday smallint,
  due_day_of_month smallint,
  require_image boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_plans_dates_chk check (
    start_date is null or end_date is null or end_date > start_date
  ),
  constraint work_plans_due_weekday_chk check (
    due_weekday is null or (due_weekday between 0 and 6)
  ),
  constraint work_plans_due_day_of_month_chk check (
    due_day_of_month is null or (due_day_of_month between 1 and 28)
  )
);
create index idx_work_plans_project_id on public.work_plans(project_id);
create index idx_work_plans_researcher_id on public.work_plans(researcher_id);

create table public.plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id),
  version_number int not null,
  snapshot jsonb not null,
  approved_by uuid not null references public.profiles(id),
  approved_at timestamptz not null default now(),
  constraint plan_versions_plan_version_key unique (plan_id, version_number),
  constraint plan_versions_number_chk check (version_number >= 1)
);
create index idx_plan_versions_plan_id on public.plan_versions(plan_id);
create index idx_plan_versions_approved_by on public.plan_versions(approved_by);

create table public.plan_objectives (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  type public.objective_type not null,
  description text not null,
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_plan_objectives_plan_id on public.plan_objectives(plan_id);

create table public.methodology_steps (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  objective_id uuid null references public.plan_objectives(id) on delete set null,
  title text not null,
  description text,
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_methodology_steps_plan_id on public.methodology_steps(plan_id);
create index idx_methodology_steps_objective_id on public.methodology_steps(objective_id);

create table public.schedule_activities (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  step_id uuid null references public.methodology_steps(id) on delete set null,
  title text not null,
  category public.activity_category not null,
  start_month smallint not null check (start_month >= 1),
  end_month smallint not null check (end_month >= start_month),
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_schedule_activities_plan_id on public.schedule_activities(plan_id);
create index idx_schedule_activities_step_id on public.schedule_activities(step_id);

create table public.plan_references (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  citation text not null,
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_plan_references_plan_id on public.plan_references(plan_id);

create table public.report_slots (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  due_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint report_slots_plan_period_key unique (plan_id, period_start),
  constraint report_slots_period_chk check (period_end >= period_start)
);
create index idx_report_slots_plan_id on public.report_slots(plan_id);

create table public.periodic_reports (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null unique references public.report_slots(id),
  plan_id uuid not null references public.work_plans(id),
  researcher_id uuid not null references public.profiles(id),
  did_text text not null,
  blocked_text text,
  next_text text,
  status public.report_status not null default 'SUBMITTED',
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_periodic_reports_slot_id on public.periodic_reports(slot_id);
create index idx_periodic_reports_plan_id on public.periodic_reports(plan_id);
create index idx_periodic_reports_researcher_id on public.periodic_reports(researcher_id);

create table public.report_activities (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.periodic_reports(id) on delete cascade,
  activity_id uuid null references public.schedule_activities(id),
  is_out_of_scope boolean not null default false,
  out_of_scope_title text,
  reported_progress smallint check (reported_progress between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint report_activities_scope_chk check (
    activity_id is not null or (is_out_of_scope and out_of_scope_title is not null)
  )
);
create index idx_report_activities_report_id on public.report_activities(report_id);
create index idx_report_activities_activity_id on public.report_activities(activity_id);

create table public.report_evidences (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.periodic_reports(id) on delete cascade,
  type public.evidence_type not null,
  storage_path text,
  url text,
  caption text,
  mime_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint report_evidences_target_chk check (
    storage_path is not null or url is not null
  )
);
create index idx_report_evidences_report_id on public.report_evidences(report_id);

create table public.report_reviews (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.periodic_reports(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id),
  action public.review_action not null,
  comment text,
  created_at timestamptz not null default now()
);
create index idx_report_reviews_report_id on public.report_reviews(report_id);
create index idx_report_reviews_reviewer_id on public.report_reviews(reviewer_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id uuid,
  action text not null,
  actor_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. FUNÇÕES AUXILIARES DE AUTORIZAÇÃO (4.2.3) E FUNÇÃO PÚBLICA HEALTH (4.2.5)
-- ============================================================================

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
      and l.coordinator_id = (select auth.uid())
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
      and l.coordinator_id = (select auth.uid())
  );
$$;

create or replace function public.has_project_role(p_project uuid, p_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.project_id = p_project
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'::public.membership_status
      and m.role = any(p_roles)
  );
$$;

create or replace function public.is_project_member(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_project_coordinator(p_project)
    or exists (
      select 1
      from public.memberships m
      where m.project_id = p_project
        and m.user_id = (select auth.uid())
        and m.status = 'ACTIVE'::public.membership_status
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
    select 1
    from public.work_plans wp
    where wp.id = p_plan
      and (
        wp.researcher_id = (select auth.uid())
        or public.is_project_coordinator(wp.project_id)
        or public.has_project_role(wp.project_id, array['REVIEWER'::public.member_role])
      )
  );
$$;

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
      and wp.researcher_id = (select auth.uid())
      and wp.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status)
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
      l.coordinator_id = (select auth.uid())
      or exists (
        select 1
        from public.memberships m_self
        where m_self.project_id = up.id
          and m_self.user_id = (select auth.uid())
          and m_self.status = 'ACTIVE'::public.membership_status
      )
    )
    and (
      l.coordinator_id = p_target_user
      or exists (
        select 1
        from public.memberships m_other
        where m_other.project_id = up.id
          and m_other.user_id = p_target_user
          and (
            m_other.status = 'ACTIVE'::public.membership_status
            or l.coordinator_id = (select auth.uid())
          )
      )
    )
  );
$$;

revoke all on function public.is_lab_coordinator(uuid) from public, anon;
grant execute on function public.is_lab_coordinator(uuid) to authenticated;

revoke all on function public.is_project_coordinator(uuid) from public, anon;
grant execute on function public.is_project_coordinator(uuid) to authenticated;

revoke all on function public.has_project_role(uuid, public.member_role[]) from public, anon;
grant execute on function public.has_project_role(uuid, public.member_role[]) to authenticated;

revoke all on function public.is_project_member(uuid) from public, anon;
grant execute on function public.is_project_member(uuid) to authenticated;

revoke all on function public.can_view_plan(uuid) from public, anon;
grant execute on function public.can_view_plan(uuid) to authenticated;

revoke all on function public.can_edit_plan_content(uuid) from public, anon;
grant execute on function public.can_edit_plan_content(uuid) to authenticated;

revoke all on function public.shares_project_with(uuid) from public, anon;
grant execute on function public.shares_project_with(uuid) to authenticated;

create or replace function public.health()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select 'ok'::text;
$$;

revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;

-- ============================================================================
-- 4. TRIGGERS DE PERFIL, UPDATED_AT, IMUTABILIDADE, REGRAS DE COLUNA E AUDITORIA
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''), new.email, 'Usuário')
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon;
grant execute on function public.set_updated_at() to authenticated;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger trg_laboratories_updated_at
  before update on public.laboratories
  for each row execute function public.set_updated_at();

create trigger trg_umbrella_projects_updated_at
  before update on public.umbrella_projects
  for each row execute function public.set_updated_at();

create trigger trg_invites_updated_at
  before update on public.invites
  for each row execute function public.set_updated_at();

create trigger trg_memberships_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

create trigger trg_work_plans_updated_at
  before update on public.work_plans
  for each row execute function public.set_updated_at();

create trigger trg_plan_objectives_updated_at
  before update on public.plan_objectives
  for each row execute function public.set_updated_at();

create trigger trg_methodology_steps_updated_at
  before update on public.methodology_steps
  for each row execute function public.set_updated_at();

create trigger trg_schedule_activities_updated_at
  before update on public.schedule_activities
  for each row execute function public.set_updated_at();

create trigger trg_plan_references_updated_at
  before update on public.plan_references
  for each row execute function public.set_updated_at();

create trigger trg_report_slots_updated_at
  before update on public.report_slots
  for each row execute function public.set_updated_at();

create trigger trg_periodic_reports_updated_at
  before update on public.periodic_reports
  for each row execute function public.set_updated_at();

create trigger trg_report_activities_updated_at
  before update on public.report_activities
  for each row execute function public.set_updated_at();

create trigger trg_report_evidences_updated_at
  before update on public.report_evidences
  for each row execute function public.set_updated_at();

-- Imutabilidade estrita de plan_versions para qualquer papel (inclusive postgres e service_role)
create or replace function public.prevent_plan_versions_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'plan_versions é imutável';
end;
$$;

revoke all on function public.prevent_plan_versions_mutation() from public, anon;
grant execute on function public.prevent_plan_versions_mutation() to authenticated;

create trigger trg_plan_versions_immutable
  before update or delete on public.plan_versions
  for each row execute function public.prevent_plan_versions_mutation();

-- Proteção de colunas em work_plans: coordenador muda apenas status; pesquisador edita conteúdo em DRAFT/NEEDS_REVISION
create or replace function public.enforce_work_plan_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_is_owner boolean;
  v_is_coord boolean;
begin
  if new.id is distinct from old.id
     or new.project_id is distinct from old.project_id
     or new.researcher_id is distinct from old.researcher_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar identificadores de vínculo do plano de trabalho.';
  end if;

  if v_actor is null and current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  v_is_owner := (v_actor = old.researcher_id);
  v_is_coord := public.is_project_coordinator(old.project_id);

  if v_is_coord and not (v_is_owner and old.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status)) then
    if (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
      raise exception 'O coordenador do projeto só pode alterar o status do plano de trabalho.';
    end if;
    return new;
  end if;

  if v_is_owner then
    if old.status not in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status) then
      raise exception 'O pesquisador só pode editar o plano em DRAFT ou NEEDS_REVISION.';
    end if;
    if new.status is distinct from old.status and new.status <> 'SUBMITTED'::public.plan_status then
      raise exception 'O pesquisador só pode alterar o status para SUBMITTED.';
    end if;
    return new;
  end if;

  raise exception 'Sem permissão para atualizar este plano de trabalho.';
end;
$$;

revoke all on function public.enforce_work_plan_update_rules() from public, anon;
grant execute on function public.enforce_work_plan_update_rules() to authenticated;

create trigger trg_work_plans_enforce_update
  before update on public.work_plans
  for each row execute function public.enforce_work_plan_update_rules();

-- Proteção de colunas em periodic_reports: status só muda pelo trigger de revisão
create or replace function public.enforce_periodic_report_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.slot_id is distinct from old.slot_id
     or new.plan_id is distinct from old.plan_id
     or new.researcher_id is distinct from old.researcher_id
     or new.submitted_at is distinct from old.submitted_at then
    raise exception 'Não é permitido alterar metadados estruturais do relatório periódico.';
  end if;

  if new.status is distinct from old.status then
    if coalesce(pg_catalog.current_setting('lab_manager.review_trigger', true), '0') <> '1' then
      raise exception 'O status de periodic_reports só pode ser alterado por uma revisão.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_periodic_report_update_rules() from public, anon;
grant execute on function public.enforce_periodic_report_update_rules() to authenticated;

create trigger trg_periodic_reports_enforce_update
  before update on public.periodic_reports
  for each row execute function public.enforce_periodic_report_update_rules();

-- Revisão atualiza automaticamente o status de periodic_reports
create or replace function public.sync_report_status_from_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_status public.report_status;
begin
  v_new_status := case new.action
    when 'VALIDATE'::public.review_action then 'VALIDATED'::public.report_status
    when 'REQUEST_ADJUSTMENT'::public.review_action then 'NEEDS_ADJUSTMENT'::public.report_status
    when 'FLAG_SCOPE'::public.review_action then 'SCOPE_ALERT'::public.report_status
  end;

  perform pg_catalog.set_config('lab_manager.review_trigger', '1', true);
  update public.periodic_reports
     set status = v_new_status
   where id = new.report_id;
  perform pg_catalog.set_config('lab_manager.review_trigger', '0', true);

  return new;
end;
$$;

revoke all on function public.sync_report_status_from_review() from public, anon;
grant execute on function public.sync_report_status_from_review() to authenticated;

create trigger trg_report_reviews_sync_status
  after insert on public.report_reviews
  for each row execute function public.sync_report_status_from_review();

-- Trigger genérico de auditoria
create or replace function public.record_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (
    table_name,
    record_id,
    action,
    actor_id,
    old_data,
    new_data
  ) values (
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    tg_op,
    (select auth.uid()),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.record_audit_log() from public, anon;
grant execute on function public.record_audit_log() to authenticated;

create trigger trg_audit_work_plans
  after insert or update or delete on public.work_plans
  for each row execute function public.record_audit_log();

create trigger trg_audit_memberships
  after insert or update or delete on public.memberships
  for each row execute function public.record_audit_log();

create trigger trg_audit_plan_versions
  after insert on public.plan_versions
  for each row execute function public.record_audit_log();

create trigger trg_audit_periodic_reports
  after insert or update or delete on public.periodic_reports
  for each row execute function public.record_audit_log();

create trigger trg_audit_report_reviews
  after insert or update or delete on public.report_reviews
  for each row execute function public.record_audit_log();

-- ============================================================================
-- 5. ROW LEVEL SECURITY E POLÍTICAS (4.2.4) — NENHUMA POLÍTICA PARA ANON
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.laboratories enable row level security;
alter table public.umbrella_projects enable row level security;
alter table public.invites enable row level security;
alter table public.memberships enable row level security;
alter table public.work_plans enable row level security;
alter table public.plan_versions enable row level security;
alter table public.plan_objectives enable row level security;
alter table public.methodology_steps enable row level security;
alter table public.schedule_activities enable row level security;
alter table public.plan_references enable row level security;
alter table public.report_slots enable row level security;
alter table public.periodic_reports enable row level security;
alter table public.report_activities enable row level security;
alter table public.report_evidences enable row level security;
alter table public.report_reviews enable row level security;
alter table public.audit_log enable row level security;

-- profiles
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.shares_project_with(id)
  );

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- laboratories
create policy laboratories_select on public.laboratories
  for select to authenticated
  using (
    coordinator_id = (select auth.uid())
    or exists (
      select 1
      from public.umbrella_projects up
      join public.memberships m on m.project_id = up.id
      where up.lab_id = laboratories.id
        and m.user_id = (select auth.uid())
        and m.status = 'ACTIVE'::public.membership_status
    )
  );

create policy laboratories_insert on public.laboratories
  for insert to authenticated
  with check (coordinator_id = (select auth.uid()));

create policy laboratories_update on public.laboratories
  for update to authenticated
  using (public.is_lab_coordinator(id))
  with check (coordinator_id = (select auth.uid()));

create policy laboratories_delete on public.laboratories
  for delete to authenticated
  using (public.is_lab_coordinator(id));

-- umbrella_projects
create policy umbrella_projects_select on public.umbrella_projects
  for select to authenticated
  using (public.is_project_member(id));

create policy umbrella_projects_insert on public.umbrella_projects
  for insert to authenticated
  with check (public.is_lab_coordinator(lab_id));

create policy umbrella_projects_update on public.umbrella_projects
  for update to authenticated
  using (public.is_lab_coordinator(lab_id))
  with check (public.is_lab_coordinator(lab_id));

create policy umbrella_projects_delete on public.umbrella_projects
  for delete to authenticated
  using (public.is_lab_coordinator(lab_id));

-- memberships
create policy memberships_select on public.memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_project_member(project_id)
  );

create policy memberships_insert on public.memberships
  for insert to authenticated
  with check (public.is_project_coordinator(project_id));

create policy memberships_update on public.memberships
  for update to authenticated
  using (public.is_project_coordinator(project_id))
  with check (public.is_project_coordinator(project_id));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using (public.is_project_coordinator(project_id));

-- invites
create policy invites_select on public.invites
  for select to authenticated
  using (public.is_project_coordinator(project_id));

create policy invites_insert on public.invites
  for insert to authenticated
  with check (
    public.is_project_coordinator(project_id)
    and created_by = (select auth.uid())
  );

create policy invites_update on public.invites
  for update to authenticated
  using (public.is_project_coordinator(project_id))
  with check (public.is_project_coordinator(project_id));

create policy invites_delete on public.invites
  for delete to authenticated
  using (public.is_project_coordinator(project_id));

-- work_plans
create policy work_plans_select on public.work_plans
  for select to authenticated
  using (public.can_view_plan(id));

create policy work_plans_insert on public.work_plans
  for insert to authenticated
  with check (
    researcher_id = (select auth.uid())
    and status = 'DRAFT'::public.plan_status
    and public.has_project_role(project_id, array['RESEARCHER'::public.member_role])
  );

create policy work_plans_update on public.work_plans
  for update to authenticated
  using (
    public.can_edit_plan_content(id)
    or public.is_project_coordinator(project_id)
  )
  with check (
    public.is_project_coordinator(project_id)
    or (
      researcher_id = (select auth.uid())
      and status in (
        'DRAFT'::public.plan_status,
        'NEEDS_REVISION'::public.plan_status,
        'SUBMITTED'::public.plan_status
      )
    )
  );

create policy work_plans_delete on public.work_plans
  for delete to authenticated
  using (
    researcher_id = (select auth.uid())
    and status = 'DRAFT'::public.plan_status
  );

-- plan_objectives
create policy plan_objectives_select on public.plan_objectives
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy plan_objectives_insert on public.plan_objectives
  for insert to authenticated
  with check (public.can_edit_plan_content(plan_id));

create policy plan_objectives_update on public.plan_objectives
  for update to authenticated
  using (public.can_edit_plan_content(plan_id))
  with check (public.can_edit_plan_content(plan_id));

create policy plan_objectives_delete on public.plan_objectives
  for delete to authenticated
  using (public.can_edit_plan_content(plan_id));

-- methodology_steps
create policy methodology_steps_select on public.methodology_steps
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy methodology_steps_insert on public.methodology_steps
  for insert to authenticated
  with check (public.can_edit_plan_content(plan_id));

create policy methodology_steps_update on public.methodology_steps
  for update to authenticated
  using (public.can_edit_plan_content(plan_id))
  with check (public.can_edit_plan_content(plan_id));

create policy methodology_steps_delete on public.methodology_steps
  for delete to authenticated
  using (public.can_edit_plan_content(plan_id));

-- schedule_activities
create policy schedule_activities_select on public.schedule_activities
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy schedule_activities_insert on public.schedule_activities
  for insert to authenticated
  with check (public.can_edit_plan_content(plan_id));

create policy schedule_activities_update on public.schedule_activities
  for update to authenticated
  using (public.can_edit_plan_content(plan_id))
  with check (public.can_edit_plan_content(plan_id));

create policy schedule_activities_delete on public.schedule_activities
  for delete to authenticated
  using (public.can_edit_plan_content(plan_id));

-- plan_references
create policy plan_references_select on public.plan_references
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy plan_references_insert on public.plan_references
  for insert to authenticated
  with check (public.can_edit_plan_content(plan_id));

create policy plan_references_update on public.plan_references
  for update to authenticated
  using (public.can_edit_plan_content(plan_id))
  with check (public.can_edit_plan_content(plan_id));

create policy plan_references_delete on public.plan_references
  for delete to authenticated
  using (public.can_edit_plan_content(plan_id));

-- plan_versions (somente leitura para quem vê o plano; inserção pelo coordenador; sem update/delete)
create policy plan_versions_select on public.plan_versions
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy plan_versions_insert on public.plan_versions
  for insert to authenticated
  with check (
    approved_by = (select auth.uid())
    and exists (
      select 1
      from public.work_plans wp
      where wp.id = plan_id
        and public.is_project_coordinator(wp.project_id)
    )
  );

-- report_slots
create policy report_slots_select on public.report_slots
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy report_slots_insert on public.report_slots
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.work_plans wp
      where wp.id = plan_id
        and public.is_project_coordinator(wp.project_id)
    )
  );

create policy report_slots_update on public.report_slots
  for update to authenticated
  using (
    exists (
      select 1
      from public.work_plans wp
      where wp.id = plan_id
        and public.is_project_coordinator(wp.project_id)
    )
  )
  with check (
    exists (
      select 1
      from public.work_plans wp
      where wp.id = plan_id
        and public.is_project_coordinator(wp.project_id)
    )
  );

create policy report_slots_delete on public.report_slots
  for delete to authenticated
  using (
    exists (
      select 1
      from public.work_plans wp
      where wp.id = plan_id
        and public.is_project_coordinator(wp.project_id)
    )
  );

-- periodic_reports
create policy periodic_reports_select on public.periodic_reports
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy periodic_reports_insert on public.periodic_reports
  for insert to authenticated
  with check (
    researcher_id = (select auth.uid())
    and status = 'SUBMITTED'::public.report_status
    and exists (
      select 1
      from public.work_plans wp
      join public.report_slots rs on rs.plan_id = wp.id
      where wp.id = plan_id
        and rs.id = slot_id
        and wp.researcher_id = (select auth.uid())
    )
  );

create policy periodic_reports_update on public.periodic_reports
  for update to authenticated
  using (
    researcher_id = (select auth.uid())
    and status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
  )
  with check (
    researcher_id = (select auth.uid())
    and status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
  );

-- report_activities
create policy report_activities_select on public.report_activities
  for select to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and public.can_view_plan(pr.plan_id)
    )
  );

create policy report_activities_insert on public.report_activities
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  );

create policy report_activities_update on public.report_activities
  for update to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  )
  with check (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  );

create policy report_activities_delete on public.report_activities
  for delete to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  );

-- report_evidences
create policy report_evidences_select on public.report_evidences
  for select to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and public.can_view_plan(pr.plan_id)
    )
  );

create policy report_evidences_insert on public.report_evidences
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  );

create policy report_evidences_update on public.report_evidences
  for update to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  )
  with check (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  );

create policy report_evidences_delete on public.report_evidences
  for delete to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.researcher_id = (select auth.uid())
        and pr.status in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
    )
  );

-- report_reviews
create policy report_reviews_select on public.report_reviews
  for select to authenticated
  using (
    exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and public.can_view_plan(pr.plan_id)
    )
  );

create policy report_reviews_insert on public.report_reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1
      from public.periodic_reports pr
      join public.work_plans wp on wp.id = pr.plan_id
      where pr.id = report_id
        and (
          public.is_project_coordinator(wp.project_id)
          or public.has_project_role(wp.project_id, array['REVIEWER'::public.member_role])
        )
    )
  );
