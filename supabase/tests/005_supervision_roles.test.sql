-- Vice-coordenador(a), orientação designada e revisor com todos os poderes de revisão
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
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

-- Usuária 9 (futura vice do Lab A, sem vínculo em projeto) e planos enviados de A1 e A2
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000009', 'authenticated',
  'authenticated', 'vice.a@lab.local', '', now(), '{}', '{"full_name":"Vice A"}', now(), now(), '', '', '', '');

update public.work_plans set status = 'SUBMITTED', start_date = '2026-09-01', end_date = '2026-10-31'
 where id in ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002');

create temp table slots_2m as
select '[{"period_start":"2026-09-01","period_end":"2026-09-30","due_date":"2026-09-10"},
         {"period_start":"2026-10-01","period_end":"2026-10-31","due_date":"2026-10-10"}]'::jsonb as s;
grant select on slots_2m to authenticated;

-- ============================================================================
-- Vice-coordenador(a)
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000009');
select is((select count(*)::int from public.work_plans where project_id = '20000000-0000-0000-0000-000000000001'), 0,
  'V-01: antes de ser vice, não vê os planos do laboratório');

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
update public.laboratories set vice_coordinator_id = '00000000-0000-0000-0000-000000000003'
 where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.sair();
select is((select vice_coordinator_id from public.laboratories where id = '10000000-0000-0000-0000-000000000001'), null::uuid,
  'V-02: quem não coordena não se nomeia vice');

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ update public.laboratories set vice_coordinator_id = '00000000-0000-0000-0000-000000000009'
      where id = '10000000-0000-0000-0000-000000000001' $$,
  'V-03: a coordenadora titular define a vice');

select pg_temp.entrar('00000000-0000-0000-0000-000000000009');
select is((select count(*)::int from public.work_plans where project_id = '20000000-0000-0000-0000-000000000001'), 2,
  'V-04: a vice vê os planos do laboratório');
select lives_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 5) $$,
  'V-05: a vice gera convites');
select lives_ok(
  $$ update public.laboratories set name = 'Laboratório A (editado pela vice)' where id = '10000000-0000-0000-0000-000000000001' $$,
  'V-06: a vice edita os dados do laboratório');
select throws_ok(
  $$ update public.laboratories set vice_coordinator_id = null where id = '10000000-0000-0000-0000-000000000001' $$,
  'P0001', 'Só o(a) coordenador(a) titular pode definir o coordenador ou o vice.',
  'V-07: a vice não troca o coordenador nem o vice');
select lives_ok(
  $$ select public.request_plan_revision('40000000-0000-0000-0000-000000000002', 'Ajustes pedidos pela vice') $$,
  'V-08: a vice pede ajustes num plano');

-- ============================================================================
-- Orientação designada (A2, mestrado, orienta A1, IC)
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is((select count(*)::int from public.work_plans where id = '40000000-0000-0000-0000-000000000001'), 0,
  'M-01: sem orientação, A2 não vê o plano de A1');
select throws_ok(
  $$ insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005',
             '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000005') $$,
  '42501', null, 'M-02: pesquisador não se designa orientador');

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
             '00000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000001') $$,
  'P0001', 'O(a) orientando(a) precisa ser pesquisador(a) ativo(a) no projeto.',
  'M-03: orientando precisa ser pesquisador ativo do projeto');
select lives_ok(
  $$ insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005',
             '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001') $$,
  'M-04: a coordenadora designa A2 como orientador de A1');

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is((select count(*)::int from public.work_plans where id = '40000000-0000-0000-0000-000000000001'), 1,
  'M-05: o orientador vê o plano do orientando');
select is((public.my_plan_permissions('40000000-0000-0000-0000-000000000001'))->>'can_supervise', 'true',
  'M-06: my_plan_permissions indica que o orientador supervisiona');
select is((public.my_plan_permissions('40000000-0000-0000-0000-000000000002'))->>'can_supervise', 'false',
  'M-07: ninguém supervisiona o próprio plano');
select lives_ok(
  $$ insert into public.field_comments (plan_id, tab, field, author_id, body)
     values ('40000000-0000-0000-0000-000000000001', 3, 'objectives', '00000000-0000-0000-0000-000000000005', 'Revise os objetivos.') $$,
  'M-08: o orientador comenta');
select is(
  (public.approve_plan('40000000-0000-0000-0000-000000000001', 'MONTHLY', null, 10::smallint, false,
                       (select s from slots_2m)))->>'version_number',
  '1', 'M-09: o orientador homologa o plano do orientando');
select is(array(select public.supervised_plan_ids()), array['40000000-0000-0000-0000-000000000001'::uuid],
  'M-10: supervised_plan_ids lista só o plano do orientando');
select lives_ok(
  $$ select public.set_plan_status('40000000-0000-0000-0000-000000000001', 'SUSPENDED', 'Afastamento') $$,
  'M-11: o orientador suspende o plano com motivo');

-- Orientação perde efeito quando o orientador sai do projeto
select pg_temp.sair();
update public.memberships set status = 'REMOVED'
 where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-000000000005';
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is((select count(*)::int from public.work_plans where id = '40000000-0000-0000-0000-000000000001'), 0,
  'M-12: orientador removido do projeto perde o acesso');

-- ============================================================================
-- Revisor com todos os poderes de revisão (sem administração)
-- ============================================================================
select pg_temp.sair();
update public.work_plans set status = 'SUBMITTED' where id = '40000000-0000-0000-0000-000000000002';
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is(
  (public.approve_plan('40000000-0000-0000-0000-000000000002', 'MONTHLY', null, 10::smallint, true,
                       (select s from slots_2m)))->>'version_number',
  '1', 'R-01: o revisor homologa');
select lives_ok(
  $$ select public.set_plan_status('40000000-0000-0000-0000-000000000002', 'SUSPENDED', 'Pedido do revisor') $$,
  'R-02: o revisor muda o status com motivo');
select throws_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 5) $$,
  '42501', null, 'R-03: o revisor não administra convites');
select is((public.my_plan_permissions('40000000-0000-0000-0000-000000000002'))->>'is_lab_admin', 'false',
  'R-04: o revisor não é administrador do laboratório');

select pg_temp.sair();
select * from finish(true);
rollback;
