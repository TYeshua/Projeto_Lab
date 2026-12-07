-- Fase 2A — IA-3b: autorização dada em aal2 vale para a sessão OAuth vinculada.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

-- Sessão direta do app (sem client_id) ou token do servidor OAuth (com client_id e session_id).
create function pg_temp.entrar(p_user uuid, p_aal text, p_client text default null, p_sessao text default null)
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

-- Seed: 01 coordena o lab 10..01.
update public.laboratories set allow_external_ai = true;

-- Fechada para authenticated
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2');
select throws_ok($$ select * from public.ai_trusted_consents $$, '42501', null,
  'T-AI-3b-01: ai_trusted_consents fechada para authenticated');
select pg_temp.sair();

-- Sem registro: token OAuth aal1 da coordenação não tem a gestão
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'claude', 'sessao-a');
select is(public.ai_bind_session(), false, 'T-AI-3b-02: sem consentimento registrado, nada a vincular');
select is(public.session_aal(), 'aal1', 'T-AI-3b-03: token OAuth sem vínculo continua aal1');
select ok(not public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'),
  'T-AI-3b-04: e a coordenação não age (como no teste real)');
select throws_ok($$ select public.ai_register_consent('claude') $$, '42501',
  'O consentimento só é registrado pela tela do app.',
  'T-AI-3b-05: o próprio token OAuth não registra consentimento');
select pg_temp.sair();

-- Consentimento numa sessão direta só com a senha: não registra
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select is(public.ai_register_consent('claude'), false, 'T-AI-3b-06: sessão aal1 não registra confiança');
select pg_temp.sair();
select is((select count(*) from public.ai_trusted_consents), 0::bigint, 'T-AI-3b-07: nenhum registro criado');

-- Consentimento em aal2 e vínculo da primeira sessão OAuth
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2');
select is(public.ai_register_consent('claude'), true, 'T-AI-3b-08: sessão aal2 registra o consentimento');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'claude', 'sessao-a');
select is(public.ai_bind_session(), true, 'T-AI-3b-09: a sessão OAuth do mesmo assistente se vincula');
select is(public.ai_bind_session(), true, 'T-AI-3b-10: chamar de novo é inofensivo');
select is(public.session_aal(), 'aal2', 'T-AI-3b-11: a sessão vinculada vale como aal2');
select ok(public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'),
  'T-AI-3b-12: e a coordenação age pelo assistente');
select pg_temp.sair();

-- Outra sessão, outro assistente ou outra pessoa não aproveitam o registro
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'claude', 'sessao-b');
select is(public.ai_bind_session(), false, 'T-AI-3b-13: cada consentimento vincula uma única sessão');
select is(public.session_aal(), 'aal1', 'T-AI-3b-14: a segunda sessão continua aal1');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2');
select public.ai_register_consent('claude');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'outro-app', 'sessao-c');
select is(public.ai_bind_session(), false, 'T-AI-3b-15: outro assistente não usa o consentimento do Claude');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1', 'claude', 'sessao-d');
select is(public.ai_bind_session(), false, 'T-AI-3b-16: outra pessoa não usa o consentimento');
select pg_temp.sair();

-- Consentimento antigo (mais de 10 minutos) não vincula; confiança vencida volta a aal1
update public.ai_trusted_consents set approved_at = now() - interval '11 minutes' where session_id is null;
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'claude', 'sessao-e');
select is(public.ai_bind_session(), false, 'T-AI-3b-17: consentimento de mais de 10 minutos não vincula');
select pg_temp.sair();

update public.ai_trusted_consents set trusted_until = now() - interval '1 second' where session_id = 'sessao-a';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1', 'claude', 'sessao-a');
select is(public.session_aal(), 'aal1', 'T-AI-3b-18: depois de 30 dias, a sessão volta a aal1');
select pg_temp.sair();

-- Sessão direta do app não muda
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select is(public.session_aal(), 'aal1', 'T-AI-3b-19: sessão direta aal1 continua aal1');
select pg_temp.sair();

select is(
  (select count(*) from public.audit_log where action = 'AI_CONSENT_AAL2'),
  2::bigint,
  'T-AI-3b-20: cada consentimento em aal2 fica no audit_log'
);

select * from finish();
rollback;
