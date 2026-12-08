-- Fase 2A — O bolsista pede o registro do avanço anterior; quem supervisiona homologa ou recusa.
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

-- Seed: 01 coordena; plano 40..01 é de 04 (projeto 20..01, 05 também pesquisador).
update public.work_plans
   set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31',
       report_frequency = 'MONTHLY', due_day_of_month = 10, due_weekday = null
 where id = '40000000-0000-0000-0000-000000000001';
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('38000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        'Registro do software no INPI', 'METHODOLOGY', 10, 12, 92);

create temp table tmp_v (nome text, valor uuid);
grant select, insert on tmp_v to authenticated;

-- Quem pede
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ select public.request_activity_baselines('40000000-0000-0000-0000-000000000001',
       '[{"atividade": "38000000-0000-0000-0000-0000000000a1", "avanco": 80}]', 'Pedido de um colega.') $$,
  '42501', null, 'T-AB-01: um colega não pede pelo plano de outra pessoa');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(public.can_request_baseline('40000000-0000-0000-0000-000000000001'), true,
  'T-AB-02: o bolsista vê o botão "Registrar avanço"');
insert into tmp_v values ('pedido1', public.request_activity_baselines('40000000-0000-0000-0000-000000000001',
  '[{"atividade": "38000000-0000-0000-0000-0000000000a1", "avanco": 60}]',
  'O pedido de registro já foi preparado e enviado ao INPI.'));
insert into tmp_v values ('pedido2', public.request_activity_baselines('40000000-0000-0000-0000-000000000001',
  '[{"atividade": "38000000-0000-0000-0000-0000000000a1", "avanco": 80}]',
  'O pedido de registro foi enviado e já tem número de protocolo.'));
select throws_ok(
  $$ select public.decide_baseline_request((select valor from tmp_v where nome = 'pedido2'), true) $$,
  '42501', null, 'T-AB-03: o bolsista não homologa o próprio pedido');
select pg_temp.sair();

select is(
  (select array_agg(status order by created_at) from public.baseline_requests
    where plan_id = '40000000-0000-0000-0000-000000000001'),
  array['SUBSTITUIDO', 'PENDENTE'],
  'T-AB-04: um pedido pendente por plano; o novo substitui o anterior'
);
select ok(
  (select count(*) from public.notifications
    where kind = 'AVANCO_PEDIDO' and user_id = '00000000-0000-0000-0000-000000000001') >= 1,
  'T-AB-05: a coordenação recebe o aviso do pedido'
);
select is(
  (select coalesce(max(validated_progress), 0)::int from public.activity_progress
    where activity_id = '38000000-0000-0000-0000-0000000000a1'),
  0,
  'T-AB-06: antes da homologação, o progresso não muda'
);

-- Recusa exige motivo; homologação grava o avanço
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select public.decide_baseline_request((select valor from tmp_v where nome = 'pedido2'), false, 'não') $$,
  'P0001', null, 'T-AB-07: recusar exige explicar o motivo');
select lives_ok(
  $$ select public.decide_baseline_request((select valor from tmp_v where nome = 'pedido2'), true) $$,
  'T-AB-08: a coordenação homologa');
select throws_ok(
  $$ select public.decide_baseline_request((select valor from tmp_v where nome = 'pedido2'), true) $$,
  'P0001', 'Este pedido já foi decidido.', 'T-AB-09: não decide duas vezes');
select pg_temp.sair();

select is(
  (select validated_progress::int || ':' || baseline_progress from public.activity_progress
    where activity_id = '38000000-0000-0000-0000-0000000000a1'),
  '80:80',
  'T-AB-10: homologado, o avanço conta no progresso com o selo de declarado'
);
select is(
  (select count(*)::int from public.notifications
    where kind = 'AVANCO_DECIDIDO' and user_id = '00000000-0000-0000-0000-000000000004'),
  1,
  'T-AB-11: o bolsista é avisado da decisão'
);
select is(
  (select count(*)::int from public.audit_log
    where record_id = '40000000-0000-0000-0000-000000000001'
      and action in ('AVANCO_PEDIDO', 'AVANCO_HOMOLOGADO')),
  3,
  'T-AB-12: pedidos e homologação ficam no audit_log'
);

select * from finish();
rollback;
