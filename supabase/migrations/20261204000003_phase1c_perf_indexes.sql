-- Fase 1C — Bloco C (C3 e C5):
--  C3. Índices de desempenho para escala de 150 bolsistas (consultas <= 150 ms) e
--      otimização set-based de supervised_plan_ids(), review_queue_page() e RLS de leitura
--      (eliminando chamadas N×security definer por linha em work_plans/periodic_reports).
--  C5. Tabela public.deploy_log para o workflow de dois ambientes (homologacao -> producao).

-- ============================================================================
-- C5. Tabela public.deploy_log (gravada exclusivamente pelo workflow via DB_URL)
-- ============================================================================
create table if not exists public.deploy_log (
  id bigint generated always as identity primary key,
  environment text not null check (environment in ('homologacao', 'producao')),
  git_sha text not null check (char_length(git_sha) between 7 and 64),
  applied_at timestamptz not null default now()
);

create index if not exists idx_deploy_log_env_sha
  on public.deploy_log (environment, git_sha);

alter table public.deploy_log enable row level security;

revoke all on public.deploy_log from public, anon, authenticated;

-- ============================================================================
-- C3. Índices justificados para as 7 consultas críticas em escala de 150 bolsistas
-- ============================================================================

-- 1. Slots por plano ordenados por vencimento (my_report_slots, pilot_facts, platform_overview 4s)
create index if not exists idx_report_slots_plan_due
  on public.report_slots (plan_id, due_date);

-- 2. Relatórios aguardando revisão e fila paginada (review_queue_page, platform_overview 72h)
create index if not exists idx_periodic_reports_status_plan_sub
  on public.periodic_reports (status, plan_id, submitted_at)
  where status in ('SUBMITTED'::public.report_status, 'SCOPE_ALERT'::public.report_status);

-- 3. Relatórios validados por plano (activity_progress, pilot_facts)
create index if not exists idx_periodic_reports_plan_status
  on public.periodic_reports (plan_id, status);

-- 4. Planos por projeto e status (supervised_plan_ids, planos acompanhados, pilot_facts, platform_overview)
create index if not exists idx_work_plans_project_status_upd
  on public.work_plans (project_id, status, updated_at desc);

-- 5. Participações ativas por usuário e projeto (RLS has_project_role, supervised_plan_ids)
create index if not exists idx_memberships_user_active_project
  on public.memberships (user_id, project_id, role)
  where status = 'ACTIVE'::public.membership_status;

-- 6. Orientações por orientador (supervised_plan_ids, can_supervise_plan, my_mentees)
create index if not exists idx_mentorships_mentor_project_mentee
  on public.mentorships (mentor_id, project_id, mentee_id);

-- 7. Primeira revisão por relatório (lateral min(created_at) em pilot_facts e not exists em platform_overview)
create index if not exists idx_report_reviews_report_created
  on public.report_reviews (report_id, created_at);

-- 8. Progresso por atividade do plano (view activity_progress)
create index if not exists idx_report_activities_activity_in_scope
  on public.report_activities (activity_id, report_id)
  where not is_out_of_scope;

-- 9. Laboratórios por coordenador/vice (acelera supervised_plan_ids set-based)
create index if not exists idx_laboratories_coord_vice
  on public.laboratories (coordinator_id, vice_coordinator_id);

-- ============================================================================
-- C3. Otimização set-based de supervised_plan_ids, review_queue_page e RLS select
--     (mesma regra exata de can_supervise_plan/can_view_plan, sem loop N×por linha)
-- ============================================================================
create or replace function public.supervised_plan_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select wp.id
  from public.work_plans wp
  join public.umbrella_projects up on up.id = wp.project_id
  join public.laboratories l on l.id = up.lab_id
  where wp.researcher_id <> (select auth.uid())
    and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
  union
  select wp.id
  from public.work_plans wp
  join public.memberships m
    on m.project_id = wp.project_id
   and m.user_id = (select auth.uid())
   and m.status = 'ACTIVE'::public.membership_status
   and m.role = 'REVIEWER'::public.member_role
  where wp.researcher_id <> (select auth.uid())
  union
  select wp.id
  from public.work_plans wp
  join public.mentorships ms
    on ms.project_id = wp.project_id
   and ms.mentee_id = wp.researcher_id
   and ms.mentor_id = (select auth.uid())
  join public.memberships m_mentor
    on m_mentor.project_id = wp.project_id
   and m_mentor.user_id = (select auth.uid())
   and m_mentor.status = 'ACTIVE'::public.membership_status
  where wp.researcher_id <> (select auth.uid());
$$;

revoke all on function public.supervised_plan_ids() from public, anon;
grant execute on function public.supervised_plan_ids() to authenticated;

-- Políticas de leitura em work_plans e periodic_reports usam supervised_plan_ids() uma única vez
drop policy work_plans_select on public.work_plans;
create policy work_plans_select on public.work_plans
  for select to authenticated
  using (
    researcher_id = (select auth.uid())
    or id in (select public.supervised_plan_ids())
  );

drop policy periodic_reports_select on public.periodic_reports;
create policy periodic_reports_select on public.periodic_reports
  for select to authenticated
  using (
    researcher_id = (select auth.uid())
    or plan_id in (select public.supervised_plan_ids())
  );

-- review_queue_page junta diretamente com supervised_plan_ids() materializado uma vez
create or replace function public.review_queue_page(
  p_project uuid default null,
  p_level public.academic_level default null,
  p_only_late boolean default false,
  p_only_resubmitted boolean default false,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_total int;
  v_items jsonb;
begin
  if v_user is null then
    return jsonb_build_object('total', 0, 'items', '[]'::jsonb);
  end if;

  with sup as materialized (
    select id as plan_id from public.supervised_plan_ids() as id
  ),
  base as (
    select
      pr.id,
      pr.slot_id,
      pr.plan_id,
      pr.researcher_id,
      pr.status,
      pr.submitted_at,
      pr.resubmitted_at,
      rs.period_start,
      rs.period_end,
      rs.due_date,
      wp.title as plan_title,
      wp.project_id,
      up.code as project_code,
      up.title as project_title,
      l.id as lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      p.full_name as researcher_name,
      p.academic_level as researcher_level,
      ((pr.submitted_at at time zone l.timezone)::date > rs.due_date) as is_late
    from sup
    join public.periodic_reports pr
      on pr.plan_id = sup.plan_id
     and pr.status = 'SUBMITTED'::public.report_status
    join public.report_slots rs on rs.id = pr.slot_id
    join public.work_plans wp on wp.id = pr.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles p on p.id = pr.researcher_id
    where (p_project is null or wp.project_id = p_project)
      and (p_level is null or p.academic_level = p_level)
      and (not coalesce(p_only_resubmitted, false) or pr.resubmitted_at is not null)
      and (
        not coalesce(p_only_late, false)
        or (pr.submitted_at at time zone l.timezone)::date > rs.due_date
      )
      and (v_search is null or p.full_name ilike ('%' || v_search || '%'))
  ),
  counted as (
    select count(*)::int as total from base
  ),
  paged as (
    select *
    from base
    order by submitted_at asc, id asc
    limit v_limit offset v_offset
  )
  select
    (select total from counted),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', id,
            'slot_id', slot_id,
            'plan_id', plan_id,
            'researcher_id', researcher_id,
            'status', status,
            'submitted_at', submitted_at,
            'resubmitted_at', resubmitted_at,
            'is_late', is_late,
            'slot', jsonb_build_object(
              'period_start', period_start,
              'period_end', period_end,
              'due_date', due_date
            ),
            'plan', jsonb_build_object(
              'title', plan_title,
              'project_id', project_id,
              'project_code', project_code,
              'project_title', project_title,
              'lab_id', lab_id,
              'lab_name', lab_name,
              'lab_timezone', lab_timezone
            ),
            'researcher', jsonb_build_object(
              'full_name', researcher_name,
              'academic_level', researcher_level
            )
          )
          order by submitted_at asc, id asc
        )
        from paged
      ),
      '[]'::jsonb
    )
  into v_total, v_items;

  return jsonb_build_object('total', v_total, 'items', v_items);
end;
$$;

revoke all on function public.review_queue_page(uuid, public.academic_level, boolean, boolean, text, int, int) from public, anon;
grant execute on function public.review_queue_page(uuid, public.academic_level, boolean, boolean, text, int, int) to authenticated;
