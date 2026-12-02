-- Fase 1C — Bloco C (C3 e C5):
--  C3. Índices de desempenho para escala de 150 bolsistas (consultas <= 150 ms) e
--      registro de deploy (C5) para o workflow de dois ambientes (homologacao -> producao).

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

-- 6. Orientações ativas por orientador (supervised_plan_ids, can_supervise_plan, my_mentees)
create index if not exists idx_mentorships_mentor_active
  on public.mentorships (mentor_id, project_id, mentee_id)
  where ended_at is null;

-- 7. Primeira revisão por relatório (lateral min(created_at) em pilot_facts e not exists em platform_overview)
create index if not exists idx_report_reviews_report_created
  on public.report_reviews (report_id, created_at);

-- 8. Progresso por atividade do plano (view activity_progress)
create index if not exists idx_report_activities_activity_in_scope
  on public.report_activities (activity_id, report_id)
  where not is_out_of_scope;
