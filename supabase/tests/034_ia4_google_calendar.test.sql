-- Fase 2A — IA-4 (Google): conexões, chamada nas reuniões, fila de sincronização.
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

-- Seed: 01 coordena o lab 10..01 (projeto 20..01, pesquisadores 04 e 05).
update public.laboratories set allow_external_ai = true, timezone = 'America/Belem';
create temp table tmp_v (nome text, valor text);
grant select, insert on tmp_v to authenticated, service_role;

-- ============================================================================
-- Tabelas fechadas
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from public.external_connections $$, '42501', null,
  'T-CX-A02: external_connections fechada para authenticated');
select throws_ok($$ select * from public.agenda_sync_outbox $$, '42501', null,
  'T-CX-B03a: agenda_sync_outbox fechada');
select throws_ok($$ select * from public.agenda_event_mirrors $$, '42501', null,
  'T-CX-B03b: agenda_event_mirrors fechada');
select throws_ok($$ select public.agenda_sync_claim(10) $$, '42501', null,
  'T-CX-B03c: só o service role pega itens da fila');
select throws_ok($$ select public._agenda_sync_payload(gen_random_uuid()) $$, '42501', null,
  'T-CX-B03d: só o service role lê o pacote do evento (e-mails dos convidados)');

-- ============================================================================
-- T-CX-B01: recusas de create_agenda_event
-- ============================================================================
select throws_ok(
  $$ select public.create_agenda_event('10000000-0000-0000-0000-000000000001', null, null, 'MEETING',
       'Reunião com Meet', null, now() + interval '1 day', null, null, null, null, 'GOOGLE_MEET') $$,
  'P0001', 'Para criar o link do Google Meet, conecte sua agenda Google em Meu perfil → Conexões.',
  'T-CX-B01a: Meet sem conexão Google é recusado'
);
select throws_ok(
  $$ select public.create_agenda_event('10000000-0000-0000-0000-000000000001', null, null, 'MEETING',
       'Reunião com Teams', null, now() + interval '1 day', null, null, null, null, 'TEAMS') $$,
  'P0001', 'O Microsoft Teams ainda não está disponível no lab-manager. Use o Google Meet ou um link.',
  'T-CX-B01b: Teams ainda não'
);
select throws_ok(
  $$ select public.create_agenda_event('10000000-0000-0000-0000-000000000001', null, null, 'MEETING',
       'Reunião com link', null, now() + interval '1 day', null, null, null, null, 'LINK') $$,
  'P0001', 'Cole o link da chamada (https://).',
  'T-CX-B01c: LINK sem URL é recusado'
);
-- Sem a chamada informada, as chamadas antigas continuam funcionando (link = LINK).
insert into tmp_v values ('antigo', public.create_agenda_event('10000000-0000-0000-0000-000000000001',
  null, null, 'MEETING', 'Reunião sem conexão', null, now() + interval '1 day', null, null,
  'https://meet.exemplo/x', null)::text);
select pg_temp.sair();

select is(
  (select call_provider from public.agenda_events where id = (select valor::uuid from tmp_v where nome = 'antigo')),
  'LINK', 'T-CX-B01d: chamada antiga com link vira LINK');
select is((select count(*) from public.agenda_sync_outbox), 0::bigint,
  'T-CX-B02a: quem não conectou a agenda não enfileira nada');

-- ============================================================================
-- Conexão ativa (como a conexoes-oauth grava) e my_connections sem tokens
-- ============================================================================
insert into public.external_connections (user_id, provider, account_email, scopes, token_ciphertext, token_iv)
values ('00000000-0000-0000-0000-000000000001', 'GOOGLE', 'coord@gmail.com',
        array['openid', 'email', 'https://www.googleapis.com/auth/calendar.events'], 'Y2lmcmFkbw==', 'aXY=');

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (select array_agg(k order by k) from jsonb_array_elements(public.my_connections()) c, jsonb_object_keys(c) k),
  array['account_email', 'created_at', 'provider', 'scopes', 'status', 'teams_available', 'updated_at'],
  'T-CX-A02b: my_connections não devolve tokens'
);

-- ============================================================================
-- T-CX-B02: gatilho enfileira UPSERT na criação e CANCEL no cancelamento
-- ============================================================================
insert into tmp_v values ('meet', public.create_agenda_event('10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001', null, 'MEETING', 'Andamento com Meet', 'Pauta curta.',
  now() + interval '2 days', null, null, 'https://ignorado.exemplo',
  array['00000000-0000-0000-0000-000000000004']::uuid[], 'GOOGLE_MEET', true)::text);
select is(
  (public.my_event_sync_status((select valor::uuid from tmp_v where nome = 'meet')) ->> 'status'),
  'ENVIANDO', 'T-CX-B04a: quem vê a reunião vê "Enviando…"');
select pg_temp.sair();

select is(
  (select meeting_url from public.agenda_events where id = (select valor::uuid from tmp_v where nome = 'meet')),
  null, 'T-CX-B01e: no Meet, o link vem do Google (o colado é ignorado)');
select is(
  (select array_agg(operation) from public.agenda_sync_outbox where event_id = (select valor::uuid from tmp_v where nome = 'meet')),
  array['UPSERT'], 'T-CX-B02b: criar enfileira UPSERT');

-- O carteiro (service role)
insert into tmp_v select 'convidados', jsonb_agg(email)::text from auth.users
 where id = '00000000-0000-0000-0000-000000000004';
set local role service_role;
select is((select count(*) from public.agenda_sync_claim(10)), 1::bigint, 'T-CX-B06a: o carteiro pega o item');
select is((select count(*) from public.agenda_sync_claim(10)), 0::bigint,
  'T-CX-B06b: o item reservado não é pego de novo por outro carteiro');
select is(
  (select public._agenda_sync_payload((select valor::uuid from tmp_v where nome = 'meet')) -> 'attendees'),
  (select valor::jsonb from tmp_v where nome = 'convidados'),
  'T-CX-B04b: convidados por e-mail, sem quem marcou'
);
select ok(
  not (public._agenda_sync_payload((select valor::uuid from tmp_v where nome = 'meet')) ?| array['plan_id', 'plano', 'relatorio']),
  'T-CX-B04c: nada de plano ou relatório no pacote'
);
select public._agenda_sync_result(
  (select id from public.agenda_sync_outbox where event_id = (select valor::uuid from tmp_v where nome = 'meet')),
  true, null, 'abc123', '"etag1"', 'https://meet.google.com/abc-defg-hij');
reset role;

select is(
  (select meeting_url from public.agenda_events where id = (select valor::uuid from tmp_v where nome = 'meet')),
  'https://meet.google.com/abc-defg-hij', 'T-CX-B04d: o link do Meet volta para a reunião');
select is(
  (select status || ':' || external_id from public.agenda_event_mirrors where event_id = (select valor::uuid from tmp_v where nome = 'meet')),
  'SINCRONIZADO:abc123', 'T-CX-B04e: espelho sincronizado');

-- A agenda assinada (ICS) não repete o que já está no Google: nem para quem marcou, nem para
-- o convidado; quem não foi convidado (05, sem convite) continua vendo pelo link.
set local role service_role;
insert into tmp_v values
  ('feed_org', (select count(*) from jsonb_array_elements(public._agenda_items_for(
     '00000000-0000-0000-0000-000000000001', current_date, current_date + 10)) i
     where i ->> 'item_id' = (select valor from tmp_v where nome = 'meet'))::text),
  ('feed_conv', (select count(*) from jsonb_array_elements(public._agenda_items_for(
     '00000000-0000-0000-0000-000000000004', current_date, current_date + 10)) i
     where i ->> 'item_id' = (select valor from tmp_v where nome = 'meet'))::text);
reset role;
select is((select valor from tmp_v where nome = 'feed_org'), '0',
  'T-CX-A03b: no link assinado de quem marcou, a reunião espelhada não se repete');
select is((select valor from tmp_v where nome = 'feed_conv'), '0',
  'T-CX-A03c: nem no do convidado, que recebe o convite do Google');

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.cancel_agenda_event((select valor::uuid from tmp_v where nome = 'meet'));
select pg_temp.sair();
select is(
  (select array_agg(operation order by id) from public.agenda_sync_outbox where event_id = (select valor::uuid from tmp_v where nome = 'meet')),
  array['UPSERT', 'CANCEL'], 'T-CX-B02c: cancelar enfileira CANCEL');

-- ============================================================================
-- T-CX-B07: recuo e PRECISA_RECONECTAR
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('falha', public.create_agenda_event('10000000-0000-0000-0000-000000000001',
  null, null, 'MEETING', 'Reunião que falha', null, now() + interval '3 days')::text);
select pg_temp.sair();
set local role service_role;
select count(*) from public.agenda_sync_claim(10);
select public._agenda_sync_result(
  (select id from public.agenda_sync_outbox where event_id = (select valor::uuid from tmp_v where nome = 'falha')),
  false, 'HTTP 500');
reset role;
select ok(
  (select next_attempt_at between now() + interval '50 seconds' and now() + interval '70 seconds' and done_at is null
     from public.agenda_sync_outbox where event_id = (select valor::uuid from tmp_v where nome = 'falha')),
  'T-CX-B07a: primeira falha tenta de novo em 1 minuto');

update public.agenda_sync_outbox set attempts = 5, next_attempt_at = now()
 where event_id = (select valor::uuid from tmp_v where nome = 'falha');
set local role service_role;
select public._agenda_sync_result(
  (select id from public.agenda_sync_outbox where event_id = (select valor::uuid from tmp_v where nome = 'falha')),
  false, 'HTTP 500');
reset role;
select is(
  (select status from public.agenda_event_mirrors where event_id = (select valor::uuid from tmp_v where nome = 'falha')),
  'ERRO', 'T-CX-B07b: depois da 5ª tentativa, ERRO');

set local role service_role;
insert into public.agenda_sync_outbox (event_id, operation)
  values ((select valor::uuid from tmp_v where nome = 'falha'), 'UPSERT');
select public._agenda_sync_result(
  (select max(id) from public.agenda_sync_outbox),
  false, 'invalid_grant', null, null, null, true);
reset role;
select is(
  (select status from public.external_connections where user_id = '00000000-0000-0000-0000-000000000001'),
  'PRECISA_RECONECTAR', 'T-CX-B07c: invalid_grant pede para reconectar');

-- ============================================================================
-- Assistente com Meet, desconectar e "tentar de novo"
-- ============================================================================
update public.external_connections set status = 'ATIVA'
 where user_id = '00000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('ia', (public.ai_propose_meeting('10000000-0000-0000-0000-000000000001',
  'Conversa pelo Meet', ((current_date + 5)::text || 'T10:00')::timestamp, null,
  array['00000000-0000-0000-0000-000000000004']::uuid[], 'meet', null, null,
  '20000000-0000-0000-0000-000000000001')) ->> 'acao_id');
select lives_ok(format('select public.ai_confirm_action(%L)', (select valor from tmp_v where nome = 'ia')),
  'T-AI-D07a: o assistente marca reunião com Meet');
select pg_temp.sair();
select is(
  (select call_provider || ':' || created_via from public.agenda_events where title = 'Conversa pelo Meet'),
  'GOOGLE_MEET:ASSISTENTE', 'T-AI-D07b: reunião do assistente com Google Meet');
select is(
  (select count(*) from public.agenda_sync_outbox o join public.agenda_events e on e.id = o.event_id
    where e.title = 'Conversa pelo Meet' and o.operation = 'UPSERT'),
  1::bigint, 'T-AI-D07c: e vai para a fila do Google');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  format('select public.retry_agenda_sync(%L)', (select id from public.agenda_events where title = 'Conversa pelo Meet')),
  '42501', null, 'T-CX-B04f: só quem marcou reenvia');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.disconnect_connection('google');
select is(public.my_connections(), '[]'::jsonb, 'T-CX-A04a: desconectar some da lista');
select throws_ok(
  $$ select public.ai_propose_meeting('10000000-0000-0000-0000-000000000001', 'Outra',
       ((current_date + 6)::text || 'T10:00')::timestamp, null, null, 'meet') $$,
  'P0001', 'Para criar o link do Google Meet, conecte sua agenda Google no lab-manager (Meu perfil → Conexões).',
  'T-AI-D02g: sem agenda Google, o assistente explica como conectar');
select pg_temp.sair();
select is(
  (select token_ciphertext from public.external_connections where user_id = '00000000-0000-0000-0000-000000000001'),
  null, 'T-CX-A04b: desconectar apaga o token');

select * from finish();
rollback;
