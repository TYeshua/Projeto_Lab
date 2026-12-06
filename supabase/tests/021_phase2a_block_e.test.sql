-- Fase 2A — Bloco E: modalidade no plano, bolsas, valores só para a coordenação, acúmulo e
-- painel por vencimento.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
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

-- Seed: 01 coordena o Lab A; 02 coordena o Lab B; 03 revisor do Projeto A; 04 e 05 pesquisadores
-- do Projeto A. Plano 40..01 é de 04; plano 40..02 é de 05.

-- ============================================================================
-- T-DB-2A-E1: modalidade a partir do texto antigo e edição pelo bolsista
-- ============================================================================
select is(public._modalidade_do_texto('PIBIC/CNPq')::text, 'IC_PIBIC', 'T-DB-2A-E1a: PIBIC');
select is(public._modalidade_do_texto('PIBITI CNPq')::text, 'IC_PIBITI', 'T-DB-2A-E1b: PIBITI antes de PIBIC');
select is(public._modalidade_do_texto('Pós-doutorado FAPESPA')::text, 'POS_DOUTORADO', 'T-DB-2A-E1c: pós-doutorado antes de doutorado');
select is(public._modalidade_do_texto('Mestrado CAPES')::text, 'MESTRADO', 'T-DB-2A-E1d: mestrado');
select is(public._modalidade_do_texto('sem bolsa')::text, 'SEM_BOLSA', 'T-DB-2A-E1e: sem bolsa');
select is(public._modalidade_do_texto('Bolsa da empresa X')::text, 'OUTRA', 'T-DB-2A-E1f: texto desconhecido vira OUTRA');
select is(public._modalidade_do_texto('  ')::text, null, 'T-DB-2A-E1g: vazio continua sem modalidade');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ update public.work_plans set grant_modality = 'IC_PIBIC'
      where id = '40000000-0000-0000-0000-000000000001' $$,
  'T-DB-2A-E1h: o bolsista escolhe a modalidade no plano em rascunho'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-E2: bolsas — escrita só pela coordenação, regras de período e sobreposição
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ insert into public.scholarships (id, plan_id, profile_id, agency, modality, start_date, end_date)
     values ('2e000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000004', 'CNPQ', 'IC_PIBIC', '2026-03-01', '2027-02-28') $$,
  'T-DB-2A-E2a: a coordenação cadastra a bolsa do plano'
);
select is(
  (select created_by from public.scholarships where id = '2e000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-000000000001'::uuid,
  'T-DB-2A-E2b: quem cadastrou fica registrado'
);
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005',
             'CNPQ', 'IC_PIBIC', '2026-03-01', '2027-02-28') $$,
  'P0001',
  'O bolsista precisa ser a pessoa responsável pelo plano.',
  'T-DB-2A-E2c: bolsista diferente do responsável pelo plano é recusado'
);
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005',
             'CAPES', 'MESTRADO', '2027-03-01', '2027-02-28') $$,
  'P0001',
  'O fim da bolsa precisa ser igual ou posterior ao início.',
  'T-DB-2A-E2d: fim antes do início é recusado'
);
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005',
             'CAPES', 'SEM_BOLSA', '2026-03-01', '2027-02-28') $$,
  '23514',
  null,
  'T-DB-2A-E2e: "sem bolsa" não é modalidade de uma bolsa'
);
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
             'CNPQ', 'IC_PIBIC', '2027-01-01', '2027-06-30') $$,
  'P0001',
  'Este bolsista já tem uma bolsa ativa neste plano com período que se sobrepõe.',
  'T-DB-2A-E2f: duas bolsas ativas sobrepostas no mesmo plano são recusadas'
);
select lives_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date, status)
     values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
             'CNPQ', 'IC_PIBIC', '2025-03-01', '2026-06-30', 'ENCERRADA') $$,
  'T-DB-2A-E2g: bolsa encerrada pode ter período sobreposto (histórico)'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005',
             'CAPES', 'MESTRADO', '2026-03-01', '2028-02-29') $$,
  '42501',
  null,
  'T-DB-2A-E2h: coordenação sem a segunda etapa não cadastra bolsa'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
             'CNPQ', 'IC_PIBIC', '2028-01-01', '2028-06-30') $$,
  '42501',
  null,
  'T-DB-2A-E2i: o bolsista não cadastra a própria bolsa'
);
select pg_temp.sair();

-- Acúmulo: um segundo plano do mesmo bolsista no mesmo laboratório.
insert into public.work_plans (id, project_id, researcher_id, title, status)
values ('2e000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000004', 'Segundo plano de A1', 'DRAFT');

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('2e000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000004',
             'INSTITUCIONAL', 'IC_INSTITUCIONAL', '2026-08-01', '2027-07-31') $$,
  'P0001',
  'Este laboratório não permite acúmulo de bolsas: o bolsista já tem outra bolsa ativa no mesmo período.',
  'T-DB-2A-E2j: acúmulo bloqueado por padrão'
);
update public.laboratories set allow_scholarship_stacking = true
 where id = '10000000-0000-0000-0000-000000000001';
select lives_ok(
  $$ insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date)
     values ('2e000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000004',
             'INSTITUCIONAL', 'IC_INSTITUCIONAL', '2026-08-01', '2027-07-31') $$,
  'T-DB-2A-E2k: com a opção do laboratório ligada, o acúmulo é aceito'
);
update public.laboratories set allow_scholarship_stacking = false
 where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-E3: quem vê a bolsa e quem vê o valor
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ insert into public.scholarship_values (scholarship_id, monthly_amount_cents)
     values ('2e000000-0000-0000-0000-000000000001', 70000) $$,
  'T-DB-2A-E3a: a coordenação registra o valor mensal'
);
select is(
  (select monthly_amount_cents from public.scholarship_values
    where scholarship_id = '2e000000-0000-0000-0000-000000000001'),
  70000,
  'T-DB-2A-E3b: a coordenação vê o valor'
);
select pg_temp.sair();

select is(
  (select count(*)::int from public.audit_log
    where table_name = 'scholarship_values' and record_id = '2e000000-0000-0000-0000-000000000001'),
  1,
  'T-DB-2A-E3c: o valor registrado vai para audit_log'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select cmp_ok(
  (select count(*)::int from public.scholarships where profile_id = '00000000-0000-0000-0000-000000000004'),
  '>=',
  1,
  'T-DB-2A-E3d: o bolsista vê a própria bolsa'
);
select is(
  (select count(*)::int from public.scholarship_values),
  0,
  'T-DB-2A-E3e: o bolsista não vê o valor'
);
select throws_ok(
  $$ insert into public.scholarship_values (scholarship_id, monthly_amount_cents)
     values ('2e000000-0000-0000-0000-000000000001', 99999) $$,
  '42501',
  null,
  'T-DB-2A-E3f: o bolsista não altera o valor'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(
  (select count(*)::int from public.scholarships where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-E3g: outro pesquisador não vê a bolsa'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from public.scholarships where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-E3h: revisor do projeto não vê a bolsa'
);
select pg_temp.sair();

insert into public.mentorships (project_id, mentor_id, mentee_id)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
        '00000000-0000-0000-0000-000000000004');

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select cmp_ok(
  (select count(*)::int from public.scholarships where profile_id = '00000000-0000-0000-0000-000000000004'),
  '>=',
  1,
  'T-DB-2A-E3i: o orientador designado vê a bolsa do orientando'
);
select is(
  (select count(*)::int from public.scholarship_values),
  0,
  'T-DB-2A-E3j: o orientador não vê o valor'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.scholarships),
  0,
  'T-DB-2A-E3k: coordenação de outro laboratório não vê as bolsas'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-E5: meses, total previsto e painel por vencimento
-- ============================================================================
select is(public.scholarship_months('2026-03-01', '2027-02-28'), 12, 'T-DB-2A-E5a: 12 meses de março a fevereiro');
select is(public.scholarship_months('2026-03-15', '2026-03-20'), 1, 'T-DB-2A-E5b: dentro do mesmo mês conta 1');
select is(public.scholarship_months('2026-03-15', '2026-03-01'), 0, 'T-DB-2A-E5c: período invertido conta 0');

-- Bolsa de 05 que acaba em 45 dias (no fuso do laboratório).
insert into public.scholarships (id, plan_id, profile_id, agency, agency_detail, modality, start_date, end_date)
values ('2e000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000002',
        '00000000-0000-0000-0000-000000000005', 'FAP', 'FAPESPA', 'MESTRADO',
        (now() at time zone 'America/Belem')::date - 300,
        (now() at time zone 'America/Belem')::date + 45);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (select alert_band from public.lab_scholarships('10000000-0000-0000-0000-000000000001')
    where scholarship_id = '2e000000-0000-0000-0000-000000000005'),
  60,
  'T-DB-2A-E5d: bolsa que vence em 45 dias está na faixa de 60 dias'
);
select is(
  (select total_amount_cents from public.lab_scholarships('10000000-0000-0000-0000-000000000001')
    where scholarship_id = '2e000000-0000-0000-0000-000000000001'),
  840000::bigint,
  'T-DB-2A-E5e: total previsto = valor mensal × meses do período'
);
select is(
  (select scholarship_id from public.lab_scholarships('10000000-0000-0000-0000-000000000001') limit 1),
  '2e000000-0000-0000-0000-000000000005'::uuid,
  'T-DB-2A-E5f: o painel começa pela bolsa ativa que vence primeiro'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select * from public.lab_scholarships('10000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'T-DB-2A-E5g: pesquisador não abre o painel de bolsas'
);
select pg_temp.sair();

select * from finish();
rollback;
