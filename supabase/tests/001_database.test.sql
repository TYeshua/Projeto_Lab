-- Suíte pgTAP obrigatória da Fase 0 (6.3: T-DB-01 a T-DB-14)
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(26);

-- Preparação auxiliar dentro da transação de teste (revertida ao final pelo rollback):
-- Cria um plano no Lab B para que T-DB-04 valide isolamento real entre Lab A e Lab B,
-- além de slot, relatório e versão de plano para T-DB-08, T-DB-09, T-DB-10 e T-DB-12.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-000000000006',
  'authenticated',
  'authenticated',
  'pesq.b1@lab.local',
  '$2a$10$7EqJtq98hPqEX7fNZaFWoOHiZ4P8x6H5B0v2s2fK6v8Q5w1y1z2aG',
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Pesquisadora Lab B"}'::jsonb,
  now(),
  now(),
  '', '', '', ''
);

insert into public.memberships (id, project_id, user_id, role, status)
values (
  '30000000-0000-0000-0000-000000000004',
  '20000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000006',
  'RESEARCHER',
  'ACTIVE'
);

insert into public.work_plans (id, project_id, researcher_id, title, status)
values (
  '40000000-0000-0000-0000-000000000003',
  '20000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000006',
  'Plano Confidencial do Lab B',
  'DRAFT'
);

insert into public.plan_versions (id, plan_id, version_number, snapshot, approved_by)
values (
  '50000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001',
  1,
  '{"title":"Snapshot v1"}'::jsonb,
  '00000000-0000-0000-0000-000000000001'
);

insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values (
  '60000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001',
  '2026-09-01',
  '2026-09-14',
  '2026-09-11'
);

insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status)
values (
  '70000000-0000-0000-0000-000000000001',
  '60000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000004',
  'Revisão bibliográfica concluída.',
  'SUBMITTED'
);

-- ============================================================================
-- T-DB-01: Toda tabela de public tem RLS ativado (pg_class.relrowsecurity)
-- ============================================================================
select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and not c.relrowsecurity
  ),
  0,
  'T-DB-01: todas as tabelas de public têm RLS ativado'
);

-- ============================================================================
-- T-DB-08: UPDATE e DELETE em plan_versions falham até como postgres
-- ============================================================================
select throws_ok(
  $$ update public.plan_versions set version_number = 2 where id = '50000000-0000-0000-0000-000000000001' $$,
  'P0001',
  'plan_versions é imutável',
  'T-DB-08a: UPDATE em plan_versions falha mesmo como postgres'
);

select throws_ok(
  $$ delete from public.plan_versions where id = '50000000-0000-0000-0000-000000000001' $$,
  'P0001',
  'plan_versions é imutável',
  'T-DB-08b: DELETE em plan_versions falha mesmo como postgres'
);

-- ============================================================================
-- T-DB-12 (parte postgres): postgres executa registrar_heartbeat
-- ============================================================================
select lives_ok(
  $$ select public.registrar_heartbeat('pgtap-test') $$,
  'T-DB-12a: postgres consegue executar registrar_heartbeat'
);

-- ============================================================================
-- T-DB-14: Funções auxiliares têm search_path fixo e não são executáveis por anon
-- ============================================================================
select is(
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'is_lab_coordinator',
        'is_project_coordinator',
        'has_project_role',
        'is_project_member',
        'can_view_plan',
        'can_edit_plan_content'
      )
      and exists (
        select 1
        from unnest(coalesce(p.proconfig, array[]::text[])) cfg
        where cfg like 'search_path=%'
      )
      and not has_function_privilege('anon', p.oid, 'EXECUTE')
  ),
  6,
  'T-DB-14: todas as 6 funções auxiliares têm search_path fixo e bloqueiam EXECUTE para anon'
);

-- ============================================================================
-- T-DB-02, T-DB-12 (parte anon) e T-DB-13: papel anon
-- ============================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);

select is(
  (
    (select count(*)::int from public.profiles)
    + (select count(*)::int from public.laboratories)
    + (select count(*)::int from public.umbrella_projects)
    + (select count(*)::int from public.invites)
    + (select count(*)::int from public.memberships)
    + (select count(*)::int from public.work_plans)
    + (select count(*)::int from public.plan_versions)
    + (select count(*)::int from public.plan_objectives)
    + (select count(*)::int from public.methodology_steps)
    + (select count(*)::int from public.schedule_activities)
    + (select count(*)::int from public.plan_references)
    + (select count(*)::int from public.report_slots)
    + (select count(*)::int from public.periodic_reports)
    + (select count(*)::int from public.report_activities)
    + (select count(*)::int from public.report_evidences)
    + (select count(*)::int from public.report_reviews)
    + (select count(*)::int from public.audit_log)
    + (select count(*)::int from public.heartbeat)
  ),
  0,
  'T-DB-02: anon não lê nenhuma linha de nenhuma das 18 tabelas de public'
);

select is(
  (select count(*)::int from public.heartbeat),
  0,
  'T-DB-12b: anon não lê registros de heartbeat'
);

select throws_ok(
  $$ select public.registrar_heartbeat('anon-attempt') $$,
  '42501',
  null,
  'T-DB-12c: anon não consegue executar registrar_heartbeat'
);

select is(
  public.health(),
  'ok',
  'T-DB-13: anon executa health() e recebe ok'
);

-- ============================================================================
-- T-DB-03, T-DB-09 (parte pesquisador), T-DB-11 e T-DB-12 (parte authenticated): Pesquisador A1
-- ============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select results_eq(
  $$ select id from public.work_plans order by id $$,
  $$ values ('40000000-0000-0000-0000-000000000001'::uuid) $$,
  'T-DB-03: pesquisador A1 vê apenas o próprio plano e não vê o plano de A2'
);

select is(
  (select count(*)::int from public.heartbeat),
  0,
  'T-DB-12d: authenticated não lê registros de heartbeat'
);

select throws_ok(
  $$ select public.registrar_heartbeat('auth-attempt') $$,
  '42501',
  null,
  'T-DB-12e: authenticated não consegue executar registrar_heartbeat'
);

select throws_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action, comment)
    values (
      '70000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000004',
      'VALIDATE',
      'Auto-aprovação indevida'
    )
  $$,
  '42501',
  null,
  'T-DB-09a: pesquisador A1 não consegue inserir em report_reviews'
);

update public.work_plans
   set summary = 'Resumo atualizado pelo pesquisador A1'
 where id = '40000000-0000-0000-0000-000000000001';

reset role;
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', '', true);

select is(
  (
    select count(*)::int
    from public.audit_log
    where table_name = 'work_plans'
      and record_id = '40000000-0000-0000-0000-000000000001'
      and action = 'UPDATE'
      and actor_id = '00000000-0000-0000-0000-000000000004'
  ),
  1,
  'T-DB-11: update em work_plans grava audit_log com actor_id correto'
);

-- ============================================================================
-- T-DB-04 e T-DB-07: Coordenador A
-- ============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select results_eq(
  $$ select id from public.work_plans order by id $$,
  $$ values ('40000000-0000-0000-0000-000000000001'::uuid), ('40000000-0000-0000-0000-000000000002'::uuid) $$,
  'T-DB-04: coordenador A vê os planos do Lab A e não vê o plano do Lab B'
);

-- Fase 1A (C8): o status do plano só muda por RPC, nem a coordenação o altera direto.
select throws_ok(
  $$ update public.work_plans set status = 'SUBMITTED'
      where id = '40000000-0000-0000-0000-000000000002' $$,
  'P0001',
  'O status do plano só muda pelas ações do sistema (enviar, pedir ajustes, aprovar).',
  'T-DB-07a: coordenador A não altera o status do plano diretamente (só por RPC)'
);

-- Fase 2B (H1.2, mudança de regra pedida pelo responsável): a coordenação edita o conteúdo de
-- qualquer plano do laboratório. Antes (1A), este teste dizia o contrário.
select lives_ok(
  $$ update public.work_plans set title = 'Título revisto pela coordenação'
      where id = '40000000-0000-0000-0000-000000000002' $$,
  'T-DB-07b: coordenador A edita o título do plano (Fase 2B, H1)'
);
select is(
  (select title from public.work_plans where id = '40000000-0000-0000-0000-000000000002'),
  'Título revisto pela coordenação',
  'T-DB-07c: o título mudou'
);
update public.work_plans set title = 'Plano de Trabalho Mestrado — Otimização Combinatória'
 where id = '40000000-0000-0000-0000-000000000002';

-- Preparação para T-DB-06: o plano de A2 vai para SUBMITTED pelo caminho administrativo.
reset role;
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', '', true);
update public.work_plans set status = 'SUBMITTED' where id = '40000000-0000-0000-0000-000000000002';

select is(
  (select status::text from public.work_plans where id = '40000000-0000-0000-0000-000000000002'),
  'SUBMITTED',
  'T-DB-07c: preparação — plano de A2 em SUBMITTED'
);

-- ============================================================================
-- T-DB-06: Pesquisador A2 não consegue editar o plano quando status é SUBMITTED
-- ============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

update public.work_plans
   set title = 'Tentativa de edição em SUBMITTED'
 where id = '40000000-0000-0000-0000-000000000002';

select is(
  (select title from public.work_plans where id = '40000000-0000-0000-0000-000000000002'),
  'Plano de Trabalho Mestrado — Otimização Combinatória',
  'T-DB-06a: pesquisador A2 não altera colunas de work_plans quando status é SUBMITTED'
);

select throws_ok(
  $$
    insert into public.plan_objectives (plan_id, type, description, position)
    values ('40000000-0000-0000-0000-000000000002', 'SPECIFIC_OBJECTIVE', 'Objetivo tardio', 1)
  $$,
  '42501',
  null,
  'T-DB-06b: pesquisador A2 não insere objetivos quando o plano está em SUBMITTED'
);

-- ============================================================================
-- T-DB-05, T-DB-09 (parte revisor) e T-DB-10: Revisor A
-- ============================================================================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select results_eq(
  $$ select id from public.work_plans order by id $$,
  $$ values ('40000000-0000-0000-0000-000000000001'::uuid), ('40000000-0000-0000-0000-000000000002'::uuid) $$,
  'T-DB-05a: revisor A vê os planos do Projeto A'
);

update public.work_plans
   set summary = 'Tentativa de edição pelo revisor'
 where id = '40000000-0000-0000-0000-000000000001';

select is(
  (select summary from public.work_plans where id = '40000000-0000-0000-0000-000000000001'),
  'Resumo atualizado pelo pesquisador A1',
  'T-DB-05b: revisor A não consegue editar work_plans'
);

select throws_ok(
  $$
    insert into public.plan_objectives (plan_id, type, description, position)
    values ('40000000-0000-0000-0000-000000000001', 'SPECIFIC_OBJECTIVE', 'Tentativa revisor', 1)
  $$,
  '42501',
  null,
  'T-DB-05c: revisor A não consegue inserir conteúdo em plan_objectives'
);

select lives_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action, comment)
    values (
      '70000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000003',
      'VALIDATE',
      'Relatório validado pelo revisor A'
    )
  $$,
  'T-DB-09b: revisor A consegue inserir revisão em report_reviews'
);

select is(
  (select status::text from public.periodic_reports where id = '70000000-0000-0000-0000-000000000001'),
  'VALIDATED',
  'T-DB-10: insert em report_reviews com VALIDATE atualiza periodic_reports.status para VALIDATED'
);

reset role;
select * from finish(true);

rollback;
