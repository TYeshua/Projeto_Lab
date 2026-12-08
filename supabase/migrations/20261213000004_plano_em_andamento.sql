-- Fase 2A — Plano já em andamento (pedido e decisões do responsável, 07/12/2026).
--
-- Um plano que começou antes do lab-manager nascia com os prazos passados "atrasados" e com o
-- avanço das atividades em 0%, prejudicando o bolsista. Agora quem supervisiona o plano
-- (orientação designada ou coordenação/vice; NUNCA o próprio bolsista ou co-responsável) pode:
--  1. "Acompanhar a partir de" uma data: os prazos anteriores SEM relatório deixam de existir
--     (nenhuma conta de atraso os vê: grade, notificações, métricas, assistente); a adesão fica
--     registrada (data, quantos prazos, justificativa, quem e quando). Voltar a data recria os
--     prazos daquele trecho.
--  2. Registrar o avanço já feito por atividade, com justificativa. Ele CONTA no progresso
--     (activity_progress.validated_progress = o maior entre o declarado e o validado por
--     relatório), e a tela mostra o selo "declarado na adesão" (baseline_progress).
-- Vale na homologação e depois dela. Tudo vai para o audit_log.

-- ============================================================================
-- 1. Adesão do plano ("acompanhar a partir de")
-- ============================================================================
create table public.plan_adoptions (
  plan_id uuid primary key references public.work_plans(id) on delete cascade,
  follow_from date not null,
  waived_slots integer not null default 0,
  note text not null constraint plan_adoptions_note_chk check (char_length(btrim(note)) between 10 and 1000),
  set_by uuid not null references public.profiles(id),
  set_at timestamptz not null default now()
);
alter table public.plan_adoptions enable row level security;
revoke all on public.plan_adoptions from public, anon, authenticated;
grant select on public.plan_adoptions to authenticated;
create policy plan_adoptions_select on public.plan_adoptions
  for select to authenticated using (public.can_view_plan(plan_id));

-- Quem pode ajustar: supervisiona o plano e não é dono nem co-responsável dele.
create or replace function public._can_adjust_ongoing_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_supervise_plan(p_plan)
    and not exists (
      select 1 from public.work_plans wp
      where wp.id = p_plan and wp.researcher_id = (select auth.uid())
    )
    and not public.is_plan_assignee(p_plan);
$$;

revoke all on function public._can_adjust_ongoing_plan(uuid) from public, anon, authenticated;

create or replace function public.set_plan_follow_from(p_plan uuid, p_desde date, p_justificativa text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_tz text;
  v_hoje date;
  v_cut smallint;
  v_removidos integer;
  v_criados integer;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public._can_adjust_ongoing_plan(p_plan) then
    raise exception 'Só a orientação ou a coordenação do plano ajusta um plano em andamento (nunca o próprio bolsista).'
      using errcode = '42501';
  end if;
  if v_plan.status not in ('APPROVED'::public.plan_status, 'SUSPENDED'::public.plan_status)
     or v_plan.report_frequency is null then
    raise exception 'O plano precisa estar homologado para ajustar os prazos.';
  end if;
  if char_length(btrim(coalesce(p_justificativa, ''))) not between 10 and 1000 then
    raise exception 'Explique o ajuste em pelo menos 10 caracteres (ex.: o plano começou antes do lab-manager).';
  end if;
  select l.timezone into v_tz
    from public.umbrella_projects up join public.laboratories l on l.id = up.lab_id
   where up.id = v_plan.project_id;
  v_hoje := (pg_catalog.now() at time zone v_tz)::date;
  if p_desde is null or p_desde < v_plan.start_date or p_desde > v_hoje + 1 then
    raise exception 'A data precisa estar entre o início do plano e hoje.';
  end if;

  v_cut := case when v_plan.report_frequency = 'MONTHLY'::public.report_frequency
                then v_plan.due_day_of_month else v_plan.due_weekday end;

  -- Recria os prazos a partir da data (se ela voltou para trás) ...
  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select p_plan, s.period_start, s.period_end, s.due_date
    from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, v_plan.report_frequency, v_cut) s
   where s.due_date >= p_desde
  on conflict (plan_id, period_start) do nothing;
  get diagnostics v_criados = row_count;

  -- ... e retira os anteriores que não têm relatório.
  delete from public.report_slots rs
   where rs.plan_id = p_plan and rs.due_date < p_desde
     and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id);
  get diagnostics v_removidos = row_count;

  insert into public.plan_adoptions (plan_id, follow_from, waived_slots, note, set_by)
  values (p_plan, p_desde,
          (select count(*) from public.generate_plan_slots(v_plan.start_date, v_plan.end_date,
             v_plan.report_frequency, v_cut) s where s.due_date < p_desde)::int,
          btrim(p_justificativa), (select auth.uid()))
  on conflict (plan_id) do update
    set follow_from = excluded.follow_from, waived_slots = excluded.waived_slots,
        note = excluded.note, set_by = excluded.set_by, set_at = now();

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', p_plan, 'PLANO_EM_ANDAMENTO', (select auth.uid()), jsonb_build_object(
    'acompanhar_desde', p_desde, 'prazos_retirados', v_removidos, 'prazos_recriados', v_criados,
    'justificativa', btrim(p_justificativa)));

  return jsonb_build_object('retirados', v_removidos, 'recriados', v_criados);
end;
$$;

-- ============================================================================
-- 2. Avanço anterior por atividade
-- ============================================================================
create table public.activity_baselines (
  activity_id uuid primary key references public.schedule_activities(id) on delete cascade,
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  progress smallint not null constraint activity_baselines_progress_chk check (progress between 1 and 100),
  note text not null constraint activity_baselines_note_chk check (char_length(btrim(note)) between 10 and 1000),
  set_by uuid not null references public.profiles(id),
  set_at timestamptz not null default now()
);
create index idx_activity_baselines_plan on public.activity_baselines (plan_id);
alter table public.activity_baselines enable row level security;
revoke all on public.activity_baselines from public, anon, authenticated;
grant select on public.activity_baselines to authenticated;
create policy activity_baselines_select on public.activity_baselines
  for select to authenticated using (public.can_view_plan(plan_id));

-- p_avancos: [{ "atividade": uuid, "avanco": 0..100 }]; 0 apaga o declarado da atividade.
create or replace function public.set_activity_baselines(p_plan uuid, p_avancos jsonb, p_justificativa text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_atividade uuid;
  v_avanco integer;
  v_n integer := 0;
begin
  if not public._can_adjust_ongoing_plan(p_plan) then
    raise exception 'Só a orientação ou a coordenação do plano registra o avanço anterior (nunca o próprio bolsista).'
      using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.work_plans wp
    where wp.id = p_plan and wp.status in ('APPROVED'::public.plan_status, 'SUSPENDED'::public.plan_status)
  ) then
    raise exception 'O plano precisa estar homologado para registrar o avanço anterior.';
  end if;
  if char_length(btrim(coalesce(p_justificativa, ''))) not between 10 and 1000 then
    raise exception 'Explique de onde vem o avanço em pelo menos 10 caracteres.';
  end if;
  if jsonb_typeof(p_avancos) <> 'array' or jsonb_array_length(p_avancos) > 300 then
    raise exception 'Lista de avanços inválida.';
  end if;

  for v_item in select * from jsonb_array_elements(p_avancos) loop
    v_atividade := (v_item ->> 'atividade')::uuid;
    v_avanco := (v_item ->> 'avanco')::integer;
    if v_avanco is null or v_avanco not between 0 and 100 then
      raise exception 'O avanço de cada atividade vai de 0 a 100%%.';
    end if;
    if not exists (
      select 1 from public.schedule_activities sa
      where sa.id = v_atividade and sa.plan_id = p_plan
        and not exists (select 1 from public.schedule_activities f where f.parent_id = sa.id)
    ) then
      raise exception 'Atividade não encontrada no cronograma deste plano (as etapas com subatividades somam as filhas).';
    end if;
    if v_avanco = 0 then
      delete from public.activity_baselines where activity_id = v_atividade;
    else
      insert into public.activity_baselines (activity_id, plan_id, progress, note, set_by)
      values (v_atividade, p_plan, v_avanco, btrim(p_justificativa), (select auth.uid()))
      on conflict (activity_id) do update
        set progress = excluded.progress, note = excluded.note,
            set_by = excluded.set_by, set_at = now();
    end if;
    v_n := v_n + 1;
  end loop;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', p_plan, 'AVANCO_ANTERIOR', (select auth.uid()), jsonb_build_object(
    'avancos', p_avancos, 'justificativa', btrim(p_justificativa)));
  return v_n;
end;
$$;

revoke all on function public.set_plan_follow_from(uuid, date, text) from public, anon;
revoke all on function public.set_activity_baselines(uuid, jsonb, text) from public, anon;
grant execute on function public.set_plan_follow_from(uuid, date, text) to authenticated;
grant execute on function public.set_activity_baselines(uuid, jsonb, text) to authenticated;

-- Quem pode ajustar (para a tela mostrar os botões).
create or replace function public.can_adjust_ongoing_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public._can_adjust_ongoing_plan(p_plan);
$$;

revoke all on function public.can_adjust_ongoing_plan(uuid) from public, anon;
grant execute on function public.can_adjust_ongoing_plan(uuid) to authenticated;

-- ============================================================================
-- 3. O avanço declarado conta no progresso
-- ============================================================================
create or replace view public.activity_progress
with (security_invoker = true) as
select
  sa.id as activity_id,
  sa.plan_id,
  greatest(
    coalesce(
      max(ra.reported_progress) filter (where pr.status = 'VALIDATED'::public.report_status),
      0
    ),
    coalesce(max(ab.progress), 0)
  )::smallint as validated_progress,
  coalesce(
    max(rr.created_at) filter (
      where pr.status = 'VALIDATED'::public.report_status
        and rr.action = 'VALIDATE'::public.review_action
    ),
    max(pr.updated_at) filter (where pr.status = 'VALIDATED'::public.report_status)
  ) as last_validated_at,
  coalesce(max(ab.progress), 0)::smallint as baseline_progress
from public.schedule_activities sa
left join public.report_activities ra on ra.activity_id = sa.id
left join public.periodic_reports pr on pr.id = ra.report_id
left join public.report_reviews rr
  on rr.report_id = pr.id
 and rr.action = 'VALIDATE'::public.review_action
left join public.activity_baselines ab on ab.activity_id = sa.id
group by sa.id, sa.plan_id;

revoke all on public.activity_progress from public, anon;
grant select on public.activity_progress to authenticated;
