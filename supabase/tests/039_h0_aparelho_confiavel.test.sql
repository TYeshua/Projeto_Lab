-- Fase 2B — H0: aparelho confiável eleva só a sessão direta do app, e cai com 2FA, senha ou pedido.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

-- Sessão direta do app (sem client_id) ou token do servidor OAuth (com client_id).
create function pg_temp.entrar(p_user uuid, p_aal text, p_sessao text default null, p_client text default null)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal,
    'client_id', p_client, 'session_id', p_sessao))::text, true);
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

-- Seed: 01 coordena o lab 10..01; 04 é pesquisador. Os dois com o aplicativo cadastrado.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('2b000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000001',
        'teste-h0', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP'),
       ('2b000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-000000000004',
        'teste-h0', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP');

create temp table tmp_v (nome text, valor uuid);
grant select, insert on tmp_v to authenticated;

-- Tabelas fechadas
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'sessao-1');
select throws_ok($$ select * from public.trusted_devices $$, '42501', null,
  'T-H0-01: trusted_devices fechada para authenticated');
select throws_ok($$ select * from public.trusted_sessions $$, '42501', null,
  'T-H0-02: trusted_sessions fechada para authenticated');
select pg_temp.sair();

-- Registrar exige o código digitado nesta sessão, numa sessão direta
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-1');
select throws_ok($$ select public.register_trusted_device(repeat('a', 43), 'Chrome no Windows') $$,
  '42501', 'Confirme o código do aplicativo antes de confiar neste aparelho.',
  'T-H0-03: sessão aal1 não registra aparelho');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-ia', 'claude');
select throws_ok($$ select public.register_trusted_device(repeat('a', 43), 'IA') $$,
  '42501', 'O aparelho só é registrado pela tela do app.',
  'T-H0-04: token OAuth não registra aparelho');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'sessao-1');
select throws_ok($$ select public.register_trusted_device('curto', 'x') $$,
  'P0001', 'Segredo do aparelho inválido.', 'T-H0-05: segredo curto recusado');
insert into tmp_v select 'aparelho', public.register_trusted_device(repeat('a', 43), 'Chrome no Windows');
select ok((select valor from tmp_v where nome = 'aparelho') is not null,
  'T-H0-06: sessão aal2 registra o aparelho');
select is((select count(*) from public.list_my_trusted_devices() where this_device), 1::bigint,
  'T-H0-07: a lista marca este aparelho');
select pg_temp.sair();

select is((select device_hash from public.trusted_devices where user_id = '00000000-0000-0000-0000-000000000001')
          <> repeat('a', 43), true, 'T-H0-08: guarda só o hash, nunca o segredo');
select ok(exists (select 1 from public.audit_log where action = 'APARELHO_CONFIAVEL_ADICIONADO'
  and actor_id = '00000000-0000-0000-0000-000000000001'), 'T-H0-09: registro vai para o audit_log');

-- Novo login (senha) nesse aparelho: sessão nasce aal1
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-2');
select is(public.session_aal(), 'aal1', 'T-H0-10: sessão nova sem confiança é aal1');
select ok(not public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'),
  'T-H0-11: e a coordenação não age');
select is(public.trust_session_from_device(repeat('b', 43)), false, 'T-H0-12: segredo errado não eleva');
select is(public.session_aal(), 'aal1', 'T-H0-13: continua aal1 depois do segredo errado');
select is(public.trust_session_from_device(repeat('a', 43)), true, 'T-H0-14: segredo certo eleva a sessão');
select is(public.session_aal(), 'aal2', 'T-H0-15: a sessão confiável vale aal2');
select ok(public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'),
  'T-H0-16: sessão confiável passa nas guardas da coordenação');
select is((public.my_mfa_status() ->> 'trusted_device')::boolean, true,
  'T-H0-17: my_mfa_status diz que a sessão vem do aparelho');
select is((public.my_mfa_status() ->> 'code_verified')::boolean, false,
  'T-H0-18: e que o código não foi digitado nesta sessão');
select throws_ok($$ select public.generate_mfa_recovery_codes() $$, '42501', null,
  'T-H0-19: códigos de recuperação novos exigem o código digitado');
select throws_ok($$ select public.register_trusted_device(repeat('c', 43), 'Outro') $$, '42501', null,
  'T-H0-20: aparelho confiável não registra outro aparelho');
select pg_temp.sair();

-- Outra pessoa com o mesmo segredo, ou o assistente de IA, não aproveitam
select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1', 'sessao-4');
select is(public.trust_session_from_device(repeat('a', 43)), false,
  'T-H0-21: segredo de outra pessoa não eleva');
select is(public.session_aal(), 'aal1', 'T-H0-22: a outra pessoa continua aal1');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-2', 'claude');
select is(public.session_aal(), 'aal1',
  'T-H0-23: token OAuth com o session_id de uma sessão confiável não vira aal2');
select is(public.trust_session_from_device(repeat('a', 43)), false, 'T-H0-24: o assistente nunca usa aparelho');
select pg_temp.sair();

-- Aparelho vencido
update public.trusted_devices set trusted_until = now() - interval '1 minute'
 where user_id = '00000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-2');
select is(public.session_aal(), 'aal1', 'T-H0-25: aparelho vencido deixa de elevar a sessão');
select is(public.trust_session_from_device(repeat('a', 43)), false, 'T-H0-26: e não eleva sessão nova');
select is((select count(*) from public.list_my_trusted_devices()), 0::bigint, 'T-H0-27: vencido sai da lista');
select pg_temp.sair();
update public.trusted_devices set trusted_until = now() + interval '30 days'
 where user_id = '00000000-0000-0000-0000-000000000001';

-- Removido pela pessoa
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-2');
select is(public.session_aal(), 'aal2', 'T-H0-28: de volta ao prazo, a sessão vale aal2');
select is(public.remove_trusted_device((select valor from tmp_v where nome = 'aparelho')), true,
  'T-H0-29: a pessoa remove o aparelho');
select is(public.session_aal(), 'aal1', 'T-H0-30: aparelho removido derruba a sessão para aal1');
select is(public.trust_session_from_device(repeat('a', 43)), false, 'T-H0-31: e o segredo não vale mais');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal2', 'sessao-4b');
insert into tmp_v select 'de-04', public.register_trusted_device(repeat('d', 43), 'Firefox no Linux');
select is(public.remove_trusted_device((select valor from tmp_v where nome = 'aparelho')), false,
  'T-H0-32: ninguém remove aparelho de outra pessoa');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'sessao-1');
select is(public.remove_trusted_device((select valor from tmp_v where nome = 'de-04')), false,
  'T-H0-33: nem o de outra pessoa pelo id');
select pg_temp.sair();

-- Remover o 2FA apaga os aparelhos (o mesmo vale para o código de recuperação, que apaga os fatores)
select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1', 'sessao-4c');
select is(public.trust_session_from_device(repeat('d', 43)), true, 'T-H0-34: aparelho de 04 eleva a sessão');
select pg_temp.sair();
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-000000000004';
select is((select count(*) from public.trusted_devices where user_id = '00000000-0000-0000-0000-000000000004'),
  0::bigint, 'T-H0-35: remover o 2FA apaga os aparelhos confiáveis');
select is((select count(*) from public.trusted_sessions where user_id = '00000000-0000-0000-0000-000000000004'),
  0::bigint, 'T-H0-36: e as sessões elevadas por eles');
select ok(exists (select 1 from public.audit_log where action = 'APARELHOS_CONFIAVEIS_REMOVIDOS'
  and actor_id = '00000000-0000-0000-0000-000000000004' and new_data ->> 'motivo' = 'MFA_REMOVIDO'),
  'T-H0-37: remoção registrada no audit_log');

-- Trocar a senha apaga os aparelhos
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'sessao-5');
select public.register_trusted_device(repeat('e', 43), 'Safari no iPhone');
select pg_temp.sair();
update auth.users set encrypted_password = 'outra-senha'
 where id = '00000000-0000-0000-0000-000000000001';
select is((select count(*) from public.trusted_devices where user_id = '00000000-0000-0000-0000-000000000001'),
  0::bigint, 'T-H0-38: trocar a senha apaga os aparelhos confiáveis');

-- "Remover todos"
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'sessao-6');
select public.register_trusted_device(repeat('f', 43), 'A');
select public.register_trusted_device(repeat('g', 43), 'B');
select is(public.remove_all_trusted_devices(), 2, 'T-H0-39: "Remover todos" apaga os dois');
select is((select count(*) from public.list_my_trusted_devices()), 0::bigint, 'T-H0-40: lista vazia');
select pg_temp.sair();

-- Os casos de session_aal() juntos (IA-3b continua valendo)
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'sessao-7');
select is(public.ai_register_consent('claude'), true, 'T-H0-41: consentimento da IA em aal2 segue valendo');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-ia2', 'claude');
select is(public.ai_bind_session(), true, 'T-H0-42: a sessão OAuth se vincula');
select is(public.session_aal(), 'aal2', 'T-H0-43: e vale aal2 (caso 2 de session_aal)');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'sessao-8');
select is(public.ai_register_consent('claude'), false,
  'T-H0-44: sessão sem o código não registra consentimento da IA');
select pg_temp.sair();

-- Nenhuma função nova aberta para anon
select ok(not has_function_privilege('anon', 'public.trust_session_from_device(text)', 'execute'),
  'T-H0-45: anon não chama trust_session_from_device');
select ok(not has_function_privilege('authenticated', 'public._revoke_trusted_devices(uuid, text)', 'execute'),
  'T-H0-46: authenticated não chama a revogação interna');

-- H0.3: conta nova pelo Google traz o nome (name), sem nível nem termo
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', '2b000000-0000-0000-0000-0000000000a1', 'authenticated',
   'authenticated', 'maria.google@lab.local', '', now(), '{"provider":"google"}',
   '{"name":"Maria do Google","email":"maria.google@lab.local"}', now(), now(), '', '', '', '');
select is((select full_name from public.profiles where id = '2b000000-0000-0000-0000-0000000000a1'),
  'Maria do Google', 'T-H0-47: nome do Google (name) vira o nome do perfil');
select ok((select academic_level is null and terms_version is null from public.profiles
  where id = '2b000000-0000-0000-0000-0000000000a1'),
  'T-H0-48: nível e termo ficam para o primeiro acesso');

select * from finish();
rollback;
