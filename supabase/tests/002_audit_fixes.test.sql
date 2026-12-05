-- Testes das correções da auditoria da Fase 0 (C1, C2, C3, C5, C6, C7)
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

-- Troca de usuário simulado (mesmo efeito do JWT do Supabase)
create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
end;
$$;

create function pg_temp.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

-- Preparação (como postgres): plano de A1 aprovado com prazo e relatório;
-- coordenador A também como pesquisador, com plano e relatório próprios.
update public.work_plans
   set status = 'APPROVED', report_frequency = 'WEEKLY', due_weekday = 4
 where id = '40000000-0000-0000-0000-000000000001';

insert into public.report_slots (id, plan_id, period_start, period_end, due_date) values
  ('60000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000001', '2026-09-01', '2026-09-06', '2026-09-04'),
  ('60000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000001', '2026-09-07', '2026-09-13', '2026-09-11');

insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text)
values ('70000000-0000-0000-0000-000000000011', '60000000-0000-0000-0000-000000000011',
        '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'Semana 1');

insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position) values
  ('80000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Revisão bibliográfica', 'METHODOLOGY', 1, 3, 1),
  ('80000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'Atividade do plano de A2', 'METHODOLOGY', 1, 2, 1);

insert into public.memberships (id, project_id, user_id, role, status)
values ('30000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001', 'RESEARCHER', 'ACTIVE');

insert into public.work_plans (id, project_id, researcher_id, title, status, report_frequency, due_weekday)
values ('40000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001', 'Plano do próprio coordenador', 'APPROVED', 'WEEKLY', 4);

insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('60000000-0000-0000-0000-000000000021', '40000000-0000-0000-0000-000000000011', '2026-09-01', '2026-09-06', '2026-09-04');

insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text)
values ('70000000-0000-0000-0000-000000000021', '60000000-0000-0000-0000-000000000021',
        '40000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'Relatório do coordenador');

-- ============================================================================
-- C1: a variável de sessão antiga não libera mais a troca de status
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select set_config('lab_manager.review_trigger', '1', true);

select throws_ok(
  $$ update public.periodic_reports set status = 'VALIDATED' where id = '70000000-0000-0000-0000-000000000011' $$,
  '42501',
  null,
  'C1a: pesquisador não valida o próprio relatório nem forjando a variável de sessão antiga (sem UPDATE desde a auditoria 1B)'
);

select throws_ok(
  $$ update public.periodic_reports set did_text = 'Semana 1 (corrigido)' where id = '70000000-0000-0000-0000-000000000011' $$,
  '42501',
  null,
  'C1b: depois de enviado, o texto só muda por resubmit_report (auditoria 1B, A1)'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
insert into public.report_reviews (report_id, reviewer_id, action, comment)
values ('70000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000003', 'REQUEST_ADJUSTMENT', 'Detalhar resultados.');
select pg_temp.sair();

select is(
  (select status::text from public.periodic_reports where id = '70000000-0000-0000-0000-000000000011'),
  'NEEDS_ADJUSTMENT',
  'C1c: a revisão continua mudando o status (trigger em profundidade 2)'
);

-- ============================================================================
-- C2: sem TRUNCATE para clientes; TRUNCATE bloqueado em tabelas imutáveis
-- ============================================================================
select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('anon'), ('authenticated')) r(role_name)
    where n.nspname = 'public'
      and c.relkind = 'r'
      and (
        has_table_privilege(r.role_name, c.oid, 'TRUNCATE')
        or has_table_privilege(r.role_name, c.oid, 'TRIGGER')
        or has_table_privilege(r.role_name, c.oid, 'REFERENCES')
      )
  ),
  0,
  'C2a: anon e authenticated não têm TRUNCATE, TRIGGER nem REFERENCES em nenhuma tabela de public'
);

select throws_ok(
  $$ truncate public.plan_versions $$,
  'P0001',
  'plan_versions não pode ser esvaziada (TRUNCATE bloqueado).',
  'C2b: TRUNCATE em plan_versions falha até como postgres'
);

select throws_ok(
  $$ truncate public.audit_log $$,
  'P0001',
  'audit_log não pode ser esvaziada (TRUNCATE bloqueado).',
  'C2c: TRUNCATE em audit_log falha até como postgres'
);

-- Volta o relatório de A1 para SUBMITTED para validar C3b (Fase 1B exige SUBMITTED na revisão)
update public.periodic_reports set status = 'SUBMITTED' where id = '70000000-0000-0000-0000-000000000011';

-- ============================================================================
-- C3: ninguém revisa o próprio relatório
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select throws_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action)
    values ('70000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000001', 'VALIDATE')
  $$,
  '42501',
  null,
  'C3a: coordenador que também é pesquisador não valida o próprio relatório'
);

select lives_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action)
    values ('70000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'VALIDATE')
  $$,
  'C3b: coordenador continua validando o relatório de outra pessoa'
);

select pg_temp.sair();

-- ============================================================================
-- C5: registrar_heartbeat com search_path vazio
-- ============================================================================
select ok(
  (
    select 'search_path=""' = any(p.proconfig)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'registrar_heartbeat'
  ),
  'C5: registrar_heartbeat usa search_path vazio'
);

-- ============================================================================
-- C6: plano aprovado precisa de frequência e dia de corte
-- ============================================================================
select throws_ok(
  $$ update public.work_plans set status = 'APPROVED', report_frequency = null where id = '40000000-0000-0000-0000-000000000002' $$,
  '23514',
  null,
  'C6a: plano sem frequência não pode ficar APPROVED'
);

select throws_ok(
  $$
    update public.work_plans
       set report_frequency = 'WEEKLY', due_weekday = null
     where id = '40000000-0000-0000-0000-000000000001'
  $$,
  '23514',
  null,
  'C6b: plano aprovado semanal não pode ficar sem dia da semana de corte'
);

-- ============================================================================
-- C7: relatório só em plano aprovado; atividade do mesmo plano
-- ============================================================================
insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('60000000-0000-0000-0000-000000000031', '40000000-0000-0000-0000-000000000002', '2026-09-01', '2026-09-30', '2026-09-10');

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');

select throws_ok(
  $$
    insert into public.periodic_reports (slot_id, plan_id, researcher_id, did_text)
    values ('60000000-0000-0000-0000-000000000031', '40000000-0000-0000-0000-000000000002',
            '00000000-0000-0000-0000-000000000005', 'Relatório em plano DRAFT')
  $$,
  '42501',
  null,
  'C7a: pesquisador não envia relatório de plano que não está APPROVED'
);

-- Preparação como postgres: o cliente não grava mais direto (auditoria 1B, A1); o trigger vale para todos.
select pg_temp.sair();
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text)
values ('70000000-0000-0000-0000-000000000012', '60000000-0000-0000-0000-000000000012',
        '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'Semana 2');

select throws_ok(
  $$
    insert into public.report_activities (report_id, activity_id, reported_progress)
    values ('70000000-0000-0000-0000-000000000012', '80000000-0000-0000-0000-000000000002', 50)
  $$,
  'P0001',
  'A atividade informada não pertence ao plano deste relatório.',
  'C7b: relatório não aceita atividade de outro plano'
);

select pg_temp.sair();

select * from finish(true);
rollback;
