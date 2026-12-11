-- Auditoria da Fase 1C: D1 e D2 (migração 20261205000001_phase1c_audit_fixes.sql)
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(11);

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
end;
$$;

-- Coordenação do Lab A (seed)
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

-- D1
select throws_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'REVIEWER', 7, 5, true) $$,
  'P0001', 'Convite de supervisor não pode ter aprovação automática: aprove cada supervisor.',
  'D1a: convite de revisor com aprovação automática é recusado'
);

select throws_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'REVIEWER', 7, 11, false) $$,
  'P0001', 'Convite de supervisor pode ter no máximo 10 usos.',
  'D1b: convite de revisor com mais de 10 usos é recusado'
);

select lives_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'REVIEWER', 7, 10, false) $$,
  'D1c: convite de revisor com aprovação manual e até 10 usos é aceito'
);

select lives_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 500, true) $$,
  'D1d: convite de pesquisador continua aceitando aprovação automática e 500 usos'
);

-- D2
select throws_ok(
  $$ insert into public.memberships (project_id, user_id, role, status)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'REVIEWER', 'ACTIVE') $$,
  '42501', null,
  'D2a: a coordenação não insere participação direto (só convite e RPCs)'
);

select throws_ok(
  $$ delete from public.memberships where project_id = '20000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'D2b: a coordenação não apaga participação direto (remove_member confere planos ativos)'
);

select throws_ok(
  $$ insert into public.invites (project_id, code, role, expires_at, max_uses, auto_approve, created_by)
     values ('20000000-0000-0000-0000-000000000001', 'aaaaaaaaaaaa', 'RESEARCHER', now() + interval '1 day',
             500, true, '00000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'D2c: convite não é criado direto com código escolhido'
);

select throws_ok(
  $$ update public.invites set uses = 0 where project_id = '20000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'D2d: o contador de usos do convite não é zerado direto'
);

select throws_ok(
  $$ insert into public.report_slots (plan_id, period_start, period_end, due_date)
     values ('40000000-0000-0000-0000-000000000001', '2030-01-01', '2030-01-07', '2030-01-05') $$,
  '42501', null,
  'D2e: prazo não é criado direto (só approve_plan gera prazos)'
);

select throws_ok(
  $$ delete from public.report_slots where plan_id = '40000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'D2f: prazo não é apagado direto'
);

select is(
  (select count(*)::int from public.memberships where project_id = '20000000-0000-0000-0000-000000000001'
     and user_id = '00000000-0000-0000-0000-000000000002'),
  0,
  'D2g: nenhuma participação foi criada pelas tentativas acima'
);

select * from finish();
rollback;
