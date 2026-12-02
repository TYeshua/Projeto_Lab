-- Correções da auditoria da Fase 0 (C1, C2, C3, C5, C6, C7).
-- C4 (seed) está em supabase/seed.sql; C8 (máquina de estados do plano) está na migração seguinte.

-- ============================================================================
-- C1. Status de periodic_reports só muda por trigger (pg_trigger_depth), sem variável de sessão
-- ============================================================================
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

  -- Profundidade 1 = UPDATE vindo direto de um cliente; profundidade >= 2 = disparado por outro trigger
  -- (sync_report_status_from_review). Ao contrário de uma variável de sessão, não pode ser forjado.
  if new.status is distinct from old.status and pg_catalog.pg_trigger_depth() < 2 then
    raise exception 'O status de periodic_reports só pode ser alterado por uma revisão.';
  end if;

  return new;
end;
$$;

create or replace function public.sync_report_status_from_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.periodic_reports
     set status = case new.action
       when 'VALIDATE'::public.review_action then 'VALIDATED'::public.report_status
       when 'REQUEST_ADJUSTMENT'::public.review_action then 'NEEDS_ADJUSTMENT'::public.report_status
       when 'FLAG_SCOPE'::public.review_action then 'SCOPE_ALERT'::public.report_status
     end
   where id = new.report_id;
  return new;
end;
$$;

-- ============================================================================
-- C2. Sem TRUNCATE/REFERENCES/TRIGGER para clientes; TRUNCATE bloqueado em tabelas imutáveis
-- ============================================================================
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

create or replace function public.prevent_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% não pode ser esvaziada (TRUNCATE bloqueado).', tg_table_name;
end;
$$;

revoke all on function public.prevent_truncate() from public, anon, authenticated;

create trigger trg_plan_versions_no_truncate
  before truncate on public.plan_versions
  for each statement execute function public.prevent_truncate();

create trigger trg_audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.prevent_truncate();

-- ============================================================================
-- C3. Ninguém revisa o próprio relatório
-- ============================================================================
drop policy report_reviews_insert on public.report_reviews;

create policy report_reviews_insert on public.report_reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1
      from public.periodic_reports pr
      join public.work_plans wp on wp.id = pr.plan_id
      where pr.id = report_id
        and pr.researcher_id <> (select auth.uid())
        and (
          public.is_project_coordinator(wp.project_id)
          or public.has_project_role(wp.project_id, array['REVIEWER'::public.member_role])
        )
    )
  );

-- ============================================================================
-- C5. registrar_heartbeat com search_path vazio
-- ============================================================================
create or replace function public.registrar_heartbeat(p_origem text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.heartbeat (origem) values (p_origem);
  delete from public.heartbeat where criado_em < pg_catalog.now() - interval '30 days';
$$;

revoke all on function public.registrar_heartbeat(text) from public, anon, authenticated;

-- ============================================================================
-- C6. Plano aprovado precisa de frequência e do dia de corte correspondente
-- ============================================================================
alter table public.work_plans
  add constraint work_plans_frequency_when_approved_chk check (
    status not in (
      'APPROVED'::public.plan_status,
      'COMPLETED'::public.plan_status,
      'SUSPENDED'::public.plan_status
    )
    or (
      report_frequency is not null
      and (
        (report_frequency in ('WEEKLY'::public.report_frequency, 'BIWEEKLY'::public.report_frequency)
          and due_weekday is not null)
        or (report_frequency = 'MONTHLY'::public.report_frequency and due_day_of_month is not null)
      )
    )
  );

-- ============================================================================
-- C7. Relatório só em plano aprovado; atividade do relatório pertence ao mesmo plano
-- ============================================================================
drop policy periodic_reports_insert on public.periodic_reports;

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
        and wp.status = 'APPROVED'::public.plan_status
    )
  );

create or replace function public.enforce_report_activity_same_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.activity_id is not null and not exists (
    select 1
    from public.periodic_reports pr
    join public.schedule_activities sa on sa.plan_id = pr.plan_id
    where pr.id = new.report_id
      and sa.id = new.activity_id
  ) then
    raise exception 'A atividade informada não pertence ao plano deste relatório.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_report_activity_same_plan() from public, anon, authenticated;

create trigger trg_report_activities_same_plan
  before insert or update on public.report_activities
  for each row execute function public.enforce_report_activity_same_plan();
