-- Fase 2A — Plano já em andamento: dispensar prazos anteriores e registrar o avanço já feito.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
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

-- Seed: 01 coordena o lab 10..01; plano 40..01 é de 04 (projeto 20..01).
-- Plano homologado de 1/set/2026 a 31/ago/2027, mensal, prazo no dia 10.
update public.laboratories set timezone = 'America/Belem';
update public.work_plans
   set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31',
       report_frequency = 'MONTHLY', due_day_of_month = 10, due_weekday = null
 where id = '40000000-0000-0000-0000-000000000001';
insert into public.report_slots (plan_id, period_start, period_end, due_date)
select '40000000-0000-0000-0000-000000000001', s.period_start, s.period_end, s.due_date
  from public.generate_plan_slots('2026-09-01', '2027-08-31', 'MONTHLY', 10::smallint) s;
-- Um relatório já enviado num prazo antigo (esse prazo nunca é retirado).
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status, submitted_at)
select '37000000-0000-0000-0000-0000000000e1', rs.id, rs.plan_id, '00000000-0000-0000-0000-000000000004',
       'Fiz a revisão.', 'SUBMITTED', now()
  from public.report_slots rs
 where rs.plan_id = '40000000-0000-0000-0000-000000000001'
 order by rs.due_date limit 1;
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('37000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        'Implementação do modelo', 'METHODOLOGY', 1, 6, 91);

create temp table tmp_v (nome text, valor int);
grant select, insert on tmp_v to authenticated;
insert into tmp_v select 'antes', count(*) from public.report_slots
 where plan_id = '40000000-0000-0000-0000-000000000001' and due_date < '2026-12-10';

-- ============================================================================
-- Quem pode
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.set_plan_follow_from('40000000-0000-0000-0000-000000000001', '2026-12-01', 'Começou antes do lab-manager.') $$,
  '42501', null, 'T-PA-01: o próprio bolsista não dispensa os prazos do plano dele');
select throws_ok(
  $$ select public.set_activity_baselines('40000000-0000-0000-0000-000000000001',
       '[{"atividade": "37000000-0000-0000-0000-0000000000a1", "avanco": 90}]', 'Já estava quase pronto.') $$,
  '42501', null, 'T-PA-02: nem declara o próprio avanço');
select is(public.can_adjust_ongoing_plan('40000000-0000-0000-0000-000000000001'), false,
  'T-PA-03: a tela não mostra o ajuste para o bolsista');
select pg_temp.sair();

-- ============================================================================
-- Acompanhar a partir de
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(public.can_adjust_ongoing_plan('40000000-0000-0000-0000-000000000001'), true,
  'T-PA-04: a coordenação pode ajustar');
select throws_ok(
  $$ select public.set_plan_follow_from('40000000-0000-0000-0000-000000000001', '2026-12-01', 'curto') $$,
  'P0001', null, 'T-PA-05: exige justificativa');
select lives_ok(
  $$ select public.set_plan_follow_from('40000000-0000-0000-0000-000000000001', '2026-12-01',
       'O plano começou em setembro, antes de o laboratório usar o lab-manager.') $$,
  'T-PA-06: a coordenação passa a acompanhar a partir de 1/dez');
select pg_temp.sair();

select is(
  (select count(*)::int from public.report_slots
    where plan_id = '40000000-0000-0000-0000-000000000001' and due_date < '2026-12-01'),
  1,
  'T-PA-07: os prazos anteriores sem relatório saem; o que tem relatório fica'
);
select is(
  (select follow_from::text || ':' || waived_slots from public.plan_adoptions
    where plan_id = '40000000-0000-0000-0000-000000000001'),
  '2026-12-01:3',
  'T-PA-08: a adesão fica registrada (data e quantos prazos ficaram de fora)'
);

-- Voltar a data recria os prazos daquele trecho
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.set_plan_follow_from('40000000-0000-0000-0000-000000000001', '2026-09-01',
  'Corrigindo: o acompanhamento vale desde o começo.');
select pg_temp.sair();
select is(
  (select count(*)::int from public.report_slots
    where plan_id = '40000000-0000-0000-0000-000000000001' and due_date < '2026-12-10'),
  (select valor from tmp_v where nome = 'antes'),
  'T-PA-09: voltar a data recria os prazos'
);

-- ============================================================================
-- Avanço anterior
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ select public.set_activity_baselines('40000000-0000-0000-0000-000000000001',
       '[{"atividade": "37000000-0000-0000-0000-0000000000a1", "avanco": 90}]',
       'A implementação já estava quase pronta antes da adesão.') $$,
  'T-PA-10: a coordenação registra o avanço anterior');
select is(
  (select validated_progress::int || ':' || baseline_progress from public.activity_progress
    where activity_id = '37000000-0000-0000-0000-0000000000a1'),
  '90:90',
  'T-PA-11: o avanço declarado conta no progresso e aparece separado'
);
select throws_ok(
  $$ select public.set_activity_baselines('40000000-0000-0000-0000-000000000001',
       '[{"atividade": "37000000-0000-0000-0000-0000000000a1", "avanco": 120}]', 'Valor inválido de teste.') $$,
  'P0001', null, 'T-PA-12: avanço acima de 100% é recusado');
select public.set_activity_baselines('40000000-0000-0000-0000-000000000001',
  '[{"atividade": "37000000-0000-0000-0000-0000000000a1", "avanco": 0}]', 'Retirando o declarado.');
select is(
  (select validated_progress::int from public.activity_progress
    where activity_id = '37000000-0000-0000-0000-0000000000a1'),
  0,
  'T-PA-13: zero retira o declarado'
);
select pg_temp.sair();

select is(
  (select count(*)::int from public.audit_log
    where record_id = '40000000-0000-0000-0000-000000000001'
      and action in ('PLANO_EM_ANDAMENTO', 'AVANCO_ANTERIOR')),
  4,
  'T-PA-14: cada ajuste fica no audit_log'
);

-- O pesquisador vê a adesão do próprio plano (transparência)
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from public.plan_adoptions where plan_id = '40000000-0000-0000-0000-000000000001'),
  1, 'T-PA-15: o bolsista vê o registro da adesão do próprio plano');
select pg_temp.sair();

select * from finish();
rollback;
