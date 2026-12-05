-- Fase 1C — Bloco B: T-DB-1C-B1 a T-DB-1C-B5
-- Medições (compose_seconds, editor_last_tab), pilot_facts, app_feedback/client_errors,
-- termos de uso e painel da plataforma (/admin).

create extension if not exists pgtap;

begin;
select plan(42);

create or replace function pg_temp.entrar(p_uid uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end;
$$;

create or replace function pg_temp.sair() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create or replace function pg_temp.criar_usuario(
  p_id uuid, p_email text, p_nome text, p_nivel public.academic_level
) returns void language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (
    p_id,
    p_email,
    jsonb_build_object('full_name', p_nome, 'academic_level', p_nivel::text),
    'authenticated',
    'authenticated'
  );
end;
$$;

-- Atores do teste
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000001', 'coord.bloco.b@lab.local', 'Coord B', 'POSDOC');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000002', 'vice.bloco.b@lab.local', 'Vice B', 'DOUTORADO');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000003', 'rev.bloco.b@lab.local', 'Revisor B', 'DOUTORADO');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000004', 'mentor.bloco.b@lab.local', 'Orientador B', 'POSDOC');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000005', 'ic.bloco.b@lab.local', 'Bolsista IC B', 'IC');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000006', 'mest.bloco.b@lab.local', 'Bolsista Mestrado B', 'MESTRADO');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000007', 'admin.plat.b@lab.local', 'Admin Plataforma', 'OUTRO');
select pg_temp.criar_usuario('1b000000-0000-0000-0000-000000000008', 'coord.outro.b@lab.local', 'Coord Outro Lab', 'POSDOC');

insert into public.platform_admins (user_id) values ('1b000000-0000-0000-0000-000000000007');

insert into public.laboratories (id, name, coordinator_id, vice_coordinator_id, timezone) values
  ('1b100000-0000-0000-0000-000000000001', 'Lab Bloco B', '1b000000-0000-0000-0000-000000000001', '1b000000-0000-0000-0000-000000000002', 'America/Belem'),
  ('1b100000-0000-0000-0000-000000000002', 'Lab Alheio B', '1b000000-0000-0000-0000-000000000008', null, 'America/Belem');

insert into public.umbrella_projects (id, lab_id, code, title) values
  ('1b200000-0000-0000-0000-000000000001', '1b100000-0000-0000-0000-000000000001', 'PRO-B1', 'Projeto B1'),
  ('1b200000-0000-0000-0000-000000000002', '1b100000-0000-0000-0000-000000000001', 'PRO-B2', 'Projeto B2');

insert into public.memberships (project_id, user_id, role, status) values
  ('1b200000-0000-0000-0000-000000000001', '1b000000-0000-0000-0000-000000000003', 'REVIEWER', 'ACTIVE'),
  ('1b200000-0000-0000-0000-000000000001', '1b000000-0000-0000-0000-000000000004', 'RESEARCHER', 'ACTIVE'),
  ('1b200000-0000-0000-0000-000000000001', '1b000000-0000-0000-0000-000000000005', 'RESEARCHER', 'ACTIVE'),
  ('1b200000-0000-0000-0000-000000000002', '1b000000-0000-0000-0000-000000000006', 'RESEARCHER', 'ACTIVE');

insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
values (
  '1b200000-0000-0000-0000-000000000001',
  '1b000000-0000-0000-0000-000000000004',
  '1b000000-0000-0000-0000-000000000005',
  '1b000000-0000-0000-0000-000000000001'
);

-- Planos e slots para B1, B2 e B5 (com textos sentinela para validar que platform_overview não vaza texto)
insert into public.work_plans (
  id, project_id, researcher_id, title, status, start_date, end_date,
  report_frequency, due_weekday, require_image, editor_last_tab
) values
  (
    '1b300000-0000-0000-0000-000000000001', '1b200000-0000-0000-0000-000000000001',
    '1b000000-0000-0000-0000-000000000005', 'SENTINELA_PLANO_SECRETO_IC', 'APPROVED',
    current_date - 21, current_date + 30, 'WEEKLY', 4, false, null
  ),
  (
    '1b300000-0000-0000-0000-000000000002', '1b200000-0000-0000-0000-000000000002',
    '1b000000-0000-0000-0000-000000000006', 'Plano Mestrado B2', 'APPROVED',
    current_date - 21, current_date + 30, 'WEEKLY', 4, false, null
  ),
  (
    '1b300000-0000-0000-0000-000000000003', '1b200000-0000-0000-0000-000000000001',
    '1b000000-0000-0000-0000-000000000005', 'Rascunho Editor Tab', 'DRAFT',
    current_date, current_date + 90, null, null, false, 1
  );

insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position) values
  ('1b310000-0000-0000-0000-000000000001', '1b300000-0000-0000-0000-000000000001', 'Atividade IC', 'METHODOLOGY', 1, 2, 1),
  ('1b310000-0000-0000-0000-000000000002', '1b300000-0000-0000-0000-000000000002', 'Atividade Mestrado', 'METHODOLOGY', 1, 2, 1);

insert into public.report_slots (id, plan_id, period_start, period_end, due_date) values
  ('1b400000-0000-0000-0000-000000000001', '1b300000-0000-0000-0000-000000000001', current_date - 14, current_date - 8, current_date - 9),
  ('1b400000-0000-0000-0000-000000000002', '1b300000-0000-0000-0000-000000000001', current_date - 7, current_date - 1, current_date - 2),
  ('1b400000-0000-0000-0000-000000000003', '1b300000-0000-0000-0000-000000000002', current_date - 14, current_date - 8, current_date - 9);

-- ============================================================================
-- T-DB-1C-B1: compose_seconds e editor_last_tab
-- ============================================================================
select ok(
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'submit_report'
      and pg_get_function_identity_arguments(p.oid) = 'p_slot uuid, p_report_id uuid, p_did text, p_blocked text, p_next text, p_activities jsonb, p_evidences jsonb'
  ),
  'T-DB-1C-B1a: assinatura antiga de 7 argumentos de submit_report não existe mais'
);

select pg_temp.entrar('1b000000-0000-0000-0000-000000000005');

-- compose_seconds válido gravado
select lives_ok(
  $$
  select public.submit_report(
    '1b400000-0000-0000-0000-000000000001',
    '1b500000-0000-0000-0000-000000000001',
    'SENTINELA_RELATORIO_SECRETO feito no período com sucesso.',
    null, null,
    '[{"activity_id":"1b310000-0000-0000-0000-000000000001","reported_progress":30}]'::jsonb,
    '[]'::jsonb,
    145
  )
  $$,
  'T-DB-1C-B1b: submit_report grava compose_seconds válido'
);

select is(
  (select compose_seconds from public.periodic_reports where id = '1b500000-0000-0000-0000-000000000001'),
  145,
  'T-DB-1C-B1c: compose_seconds gravado igual a 145'
);

-- compose_seconds fora da faixa (9999) vira nulo e não impede envio
select lives_ok(
  $$
  select public.submit_report(
    '1b400000-0000-0000-0000-000000000002',
    '1b500000-0000-0000-0000-000000000002',
    'Segundo relatório enviado com tempo acima do teto.',
    null, null,
    '[{"activity_id":"1b310000-0000-0000-0000-000000000001","reported_progress":40}]'::jsonb,
    '[]'::jsonb,
    9999
  )
  $$,
  'T-DB-1C-B1d: valor fora da faixa (9999) não impede envio'
);

select is(
  (select compose_seconds from public.periodic_reports where id = '1b500000-0000-0000-0000-000000000002'),
  null::integer,
  'T-DB-1C-B1e: valor fora da faixa vira null'
);

-- Coordenação pede ajuste e pesquisador reenvia: compose_seconds não muda
select pg_temp.entrar('1b000000-0000-0000-0000-000000000001');
insert into public.report_reviews (report_id, reviewer_id, action, comment)
values (
  '1b500000-0000-0000-0000-000000000001',
  '1b000000-0000-0000-0000-000000000001',
  'REQUEST_ADJUSTMENT',
  'SENTINELA_COMENTARIO_SECRETO ajustar detalhe'
);

select pg_temp.entrar('1b000000-0000-0000-0000-000000000005');
select lives_ok(
  $$
  select public.resubmit_report(
    '1b500000-0000-0000-0000-000000000001',
    'SENTINELA_RELATORIO_SECRETO reenviado com detalhes.',
    null, null,
    '[{"activity_id":"1b310000-0000-0000-0000-000000000001","reported_progress":40}]'::jsonb,
    '[]'::jsonb
  )
  $$,
  'T-DB-1C-B1f: reenvio funciona normalmente'
);

select is(
  (select compose_seconds from public.periodic_reports where id = '1b500000-0000-0000-0000-000000000001'),
  145,
  'T-DB-1C-B1g: reenvio preserva compose_seconds original'
);

-- editor_last_tab: dono grava, não dono não grava, fora do snapshot
select lives_ok(
  $$ update public.work_plans set editor_last_tab = 4 where id = '1b300000-0000-0000-0000-000000000003' $$,
  'T-DB-1C-B1h: dono grava editor_last_tab no rascunho'
);

select is(
  (select editor_last_tab from public.work_plans where id = '1b300000-0000-0000-0000-000000000003'),
  4::smallint,
  'T-DB-1C-B1i: editor_last_tab atualizado para 4'
);

select pg_temp.entrar('1b000000-0000-0000-0000-000000000001');
update public.work_plans set editor_last_tab = 6 where id = '1b300000-0000-0000-0000-000000000003';
select pg_temp.sair();
select is(
  (select editor_last_tab from public.work_plans where id = '1b300000-0000-0000-0000-000000000003'),
  4::smallint,
  'T-DB-1C-B1j: quem não é dono não altera editor_last_tab'
);

select ok(
  not (public.build_plan_snapshot('1b300000-0000-0000-0000-000000000003') ? 'editor_last_tab'),
  'T-DB-1C-B1k: editor_last_tab fica fora de build_plan_snapshot'
);

-- ============================================================================
-- T-DB-1C-B2: pilot_facts permissões, filtros e fuso (01:30 UTC -> dia anterior em Belém)
-- ============================================================================
-- Relatório do mestrando com submitted_at às 01:30 UTC (22h30 de Belém no dia 2026-11-10)
select pg_temp.sair();
update public.report_slots
   set due_date = '2026-11-10'
 where id = '1b400000-0000-0000-0000-000000000003';
insert into public.periodic_reports (
  id, slot_id, plan_id, researcher_id, did_text, status, submitted_at, compose_seconds
) values (
  '1b500000-0000-0000-0000-000000000003',
  '1b400000-0000-0000-0000-000000000003',
  '1b300000-0000-0000-0000-000000000002',
  '1b000000-0000-0000-0000-000000000006',
  'Relatório mestrado enviado às 22h30 de Belém (01:30 UTC).',
  'SUBMITTED',
  '2026-11-11 01:30:00+00'::timestamptz,
  95
);

-- Coordenadora recebe
select pg_temp.entrar('1b000000-0000-0000-0000-000000000001');
select is(
  (public.pilot_facts('1b100000-0000-0000-0000-000000000001', '2026-11-01', current_date + 10))->>'fuso',
  'America/Belem',
  'T-DB-1C-B2a: coordenação recebe pilot_facts'
);

-- Vice-coordenação recebe
select pg_temp.entrar('1b000000-0000-0000-0000-000000000002');
select ok(
  jsonb_array_length((public.pilot_facts('1b100000-0000-0000-0000-000000000001', '2026-11-01', current_date + 10))->'prazos') = 3,
  'T-DB-1C-B2b: vice-coordenação recebe todos os 3 prazos do lab'
);

-- Filtros por projeto e nível funcionam e 01:30 UTC aparece no dia anterior em Belém (2026-11-10)
select is(
  (
    select elem->>'enviado_data_local'
    from jsonb_array_elements(
      (public.pilot_facts(
        '1b100000-0000-0000-0000-000000000001',
        '2026-11-01',
        current_date + 10,
        '1b200000-0000-0000-0000-000000000002',
        'MESTRADO'
      ))->'prazos'
    ) as elem
    limit 1
  ),
  '2026-11-10',
  'T-DB-1C-B2c: filtros de projeto/nível funcionam e 01:30 UTC vira dia anterior (2026-11-10) em Belém'
);

select is(
  jsonb_array_length(
    (public.pilot_facts(
      '1b100000-0000-0000-0000-000000000001',
      '2026-11-01',
      current_date + 10,
      null,
      'IC'
    ))->'prazos'
  ),
  2,
  'T-DB-1C-B2d: filtro por nível IC devolve apenas os 2 prazos da IC'
);

-- Revisor recusado
select pg_temp.entrar('1b000000-0000-0000-0000-000000000003');
select throws_ok(
  $$ select public.pilot_facts('1b100000-0000-0000-0000-000000000001', current_date - 30, current_date) $$,
  '42501', null, 'T-DB-1C-B2e: revisor é recusado em pilot_facts'
);

-- Orientador recusado
select pg_temp.entrar('1b000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.pilot_facts('1b100000-0000-0000-0000-000000000001', current_date - 30, current_date) $$,
  '42501', null, 'T-DB-1C-B2f: orientador é recusado em pilot_facts'
);

-- Pesquisador recusado
select pg_temp.entrar('1b000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ select public.pilot_facts('1b100000-0000-0000-0000-000000000001', current_date - 30, current_date) $$,
  '42501', null, 'T-DB-1C-B2g: pesquisador é recusado em pilot_facts'
);

-- Admin da plataforma SEM papel no lab é recusado
select pg_temp.entrar('1b000000-0000-0000-0000-000000000007');
select throws_ok(
  $$ select public.pilot_facts('1b100000-0000-0000-0000-000000000001', current_date - 30, current_date) $$,
  '42501', null, 'T-DB-1C-B2h: admin da plataforma sem papel no lab é recusado em pilot_facts'
);

-- Estranho (coord de outro lab) recusado
select pg_temp.entrar('1b000000-0000-0000-0000-000000000008');
select throws_ok(
  $$ select public.pilot_facts('1b100000-0000-0000-0000-000000000001', current_date - 30, current_date) $$,
  '42501', null, 'T-DB-1C-B2i: coordenação de outro lab é recusada em pilot_facts'
);

-- ============================================================================
-- T-DB-1C-B3: send_feedback e log_client_error (limites, sem insert direto, RLS)
-- ============================================================================
select pg_temp.entrar('1b000000-0000-0000-0000-000000000005');

select throws_ok(
  $$ insert into public.app_feedback (user_id, kind, page, message) values ('1b000000-0000-0000-0000-000000000005', 'OPINIAO', '/', 'direto') $$,
  '42501', null, 'T-DB-1C-B3a: insert direto em app_feedback é recusado'
);

select throws_ok(
  $$ insert into public.client_errors (user_id, page, message) values ('1b000000-0000-0000-0000-000000000005', '/', 'direto') $$,
  '42501', null, 'T-DB-1C-B3b: insert direto em client_errors é recusado'
);

-- 20 feedbacks passam, o 21º é barrado
do $$
declare
  i int;
begin
  for i in 1..20 loop
    perform public.send_feedback('OPINIAO', '/perfil?token=segredo', 'Opinião ' || i, null);
  end loop;
end;
$$;

select throws_ok(
  $$ select public.send_feedback('OPINIAO', '/perfil', 'Opinião 21', null) $$,
  'P0001', null, 'T-DB-1C-B3c: 21º send_feedback na mesma hora é recusado'
);

-- Verifica que query string foi removida e lab_id resolvido automaticamente
select is(
  (select distinct page from public.app_feedback where user_id = '1b000000-0000-0000-0000-000000000005'),
  '/perfil',
  'T-DB-1C-B3d: send_feedback remove query string da rota'
);

-- 30 erros passam, o 31º é barrado
do $$
declare
  i int;
begin
  for i in 1..30 loop
    perform public.log_client_error('/planos/1?foo=bar', 'Erro simulado ' || i, '1.0.0', 'Agent/1.0');
  end loop;
end;
$$;

select throws_ok(
  $$ select public.log_client_error('/planos/1', 'Erro 31', '1.0.0', 'Agent/1.0') $$,
  'P0001', null, 'T-DB-1C-B3e: 31º log_client_error na mesma hora é recusado'
);

-- Autor não lê client_errors
select is(
  (select count(*)::int from public.client_errors),
  0,
  'T-DB-1C-B3f: pesquisador não lê client_errors'
);

-- Coordenação do próprio lab lê feedback do seu lab, mas não client_errors
select pg_temp.entrar('1b000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.app_feedback),
  20,
  'T-DB-1C-B3g: coordenação do lab lê feedbacks do próprio lab'
);
select is(
  (select count(*)::int from public.client_errors),
  0,
  'T-DB-1C-B3h: coordenação não lê client_errors'
);

-- Coordenação de outro lab não lê feedback do Lab B
select pg_temp.entrar('1b000000-0000-0000-0000-000000000008');
select is(
  (select count(*)::int from public.app_feedback),
  0,
  'T-DB-1C-B3i: coordenação de outro laboratório não lê feedbacks alheios'
);

-- Admin da plataforma lê client_errors
select pg_temp.entrar('1b000000-0000-0000-0000-000000000007');
select is(
  (select count(*)::int from public.client_errors),
  30,
  'T-DB-1C-B3j: somente administrador da plataforma lê client_errors'
);

-- ============================================================================
-- T-DB-1C-B4: accept_terms
-- ============================================================================
select pg_temp.entrar('1b000000-0000-0000-0000-000000000005');

select throws_ok(
  $$ select public.accept_terms('2025-01') $$,
  'P0001', null, 'T-DB-1C-B4a: versão antiga dos termos é recusada'
);

select throws_ok(
  $$ update public.profiles set terms_version = '2026-12' where id = '1b000000-0000-0000-0000-000000000005' $$,
  'P0001', null, 'T-DB-1C-B4b: cliente não altera terms_version por UPDATE direto'
);

select lives_ok(
  $$ select public.accept_terms(public.current_terms_version()) $$,
  'T-DB-1C-B4c: versão vigente é aceita via accept_terms'
);

select ok(
  (select terms_version = public.current_terms_version() and terms_accepted_at is not null
     from public.profiles where id = '1b000000-0000-0000-0000-000000000005'),
  'T-DB-1C-B4d: profiles registra terms_version e terms_accepted_at'
);

-- ============================================================================
-- T-DB-1C-B5: platform_overview, platform_feedback, platform_errors e platform_admins
-- ============================================================================
-- Não admin é recusado nas 3 RPCs e em escrita direta em platform_admins
select pg_temp.entrar('1b000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select public.platform_overview() $$,
  '42501', null, 'T-DB-1C-B5a: não administrador não acessa platform_overview'
);
select throws_ok(
  $$ select public.platform_feedback(10, 0) $$,
  '42501', null, 'T-DB-1C-B5b: não administrador não acessa platform_feedback'
);
select throws_ok(
  $$ select public.platform_errors(10, 0) $$,
  '42501', null, 'T-DB-1C-B5c: não administrador não acessa platform_errors'
);
select throws_ok(
  $$ insert into public.platform_admins (user_id) values ('1b000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'T-DB-1C-B5d: platform_admins recusa escrita pelo cliente'
);

-- Admin acessa platform_overview e saída não contém nenhum texto de relatório, plano ou comentário
select pg_temp.entrar('1b000000-0000-0000-0000-000000000007');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(public.platform_overview()) k),
  array['laboratorios', 'limites', 'totais', 'ultimo_heartbeat'],
  'T-DB-1C-B5e: chaves de topo de platform_overview são apenas agregados'
);

select ok(
  position('SENTINELA_' in public.platform_overview()::text) = 0,
  'T-DB-1C-B5f: platform_overview não vaza nenhum texto de plano, relatório ou comentário'
);

select is(
  ((public.platform_feedback(5, 0))->>'total')::int,
  20,
  'T-DB-1C-B5g: platform_feedback pagina opiniões para admin'
);

select is(
  ((public.platform_errors(5, 0))->>'total')::int,
  30,
  'T-DB-1C-B5h: platform_errors pagina erros para admin'
);

select pg_temp.sair();
select * from finish(true);
rollback;
