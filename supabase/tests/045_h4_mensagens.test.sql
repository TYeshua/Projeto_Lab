-- Fase 2B — H4: mensagens diretas. Quem conversa com quem (decisão 4), leitura só por quem está
-- na conversa (a coordenação não lê a dos outros; o assistente de IA não lê nenhuma), aviso e
-- e-mail sem o texto e um por leva de não lidas, anexos, edição, exclusão e "Ex-membro".
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_client text default null) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', 'aal2', 'client_id', p_client))::text, true);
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

-- Mundo do seed: lab A com coordenação 01, revisor 03 e pesquisadores 04 e 05; lab B com 02.
create temp table tmp_v (nome text primary key, valor uuid);
grant all on tmp_v to authenticated;

-- ============================================================================
-- Tabelas fechadas
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select * from public.conversations $$, '42501', null,
  'T-H4-01: conversations fechada para authenticated');
select throws_ok($$ select * from public.message_reads $$, '42501', null,
  'T-H4-02: message_reads fechada para authenticated');
select throws_ok($$ insert into public.messages (conversation_id, body)
  values (gen_random_uuid(), 'oi') $$, '42501', null, 'T-H4-03: escrita só por RPC');

-- ============================================================================
-- Quem conversa com quem
-- ============================================================================
select set_eq(
  $$ select user_id from public.my_message_contacts() $$,
  array['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003']::uuid[],
  'T-H4-04: a pesquisadora vê a coordenação e o revisor; nem a colega (interruptor desligado) nem o outro lab'
);
select is((select papel from public.my_message_contacts() where user_id = '00000000-0000-0000-0000-000000000001'),
  'Coordenação', 'T-H4-05: papel da coordenação na lista');
select throws_ok($$ select public.start_conversation('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000005') $$, '42501', null,
  'T-H4-06: pesquisador com pesquisador não começa conversa com o interruptor desligado');
select throws_ok($$ select public.start_conversation('10000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000002') $$, '42501', null,
  'T-H4-07: ninguém conversa com quem é de outro laboratório');

insert into tmp_v select 'conv', public.start_conversation('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000003');
select is(public.start_conversation('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000003'), (select valor from tmp_v where nome = 'conv'),
  'T-H4-08: a mesma conversa volta na segunda vez');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is(public.start_conversation('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000004'), (select valor from tmp_v where nome = 'conv'),
  'T-H4-09: o revisor acha a mesma conversa ao começar pelo outro lado');
select pg_temp.sair();

-- ============================================================================
-- Enviar, aviso e e-mail
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(format($$ select public.send_message(%L, '   ') $$, (select valor from tmp_v where nome = 'conv')),
  '22023', 'Escreva a mensagem.', 'T-H4-10: mensagem vazia não vai');
select throws_ok(format($$ select public.send_message(%L, repeat('a', 4001)) $$, (select valor from tmp_v where nome = 'conv')),
  '22023', null, 'T-H4-11: até 4.000 caracteres');
insert into tmp_v select 'm1', public.send_message((select valor from tmp_v where nome = 'conv'),
  '  Texto secreto da primeira mensagem  ');
insert into tmp_v select 'm2', public.send_message((select valor from tmp_v where nome = 'conv'),
  'Texto secreto da segunda');
select pg_temp.sair();

select is((select body from public.messages where id = (select valor from tmp_v where nome = 'm1')),
  'Texto secreto da primeira mensagem', 'T-H4-12: texto guardado sem os espaços das pontas');
select is((select count(*) from public.notifications
  where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'MENSAGEM'), 1::bigint,
  'T-H4-13: duas mensagens seguidas, um aviso só');
select is((select title || ' | ' || body from public.notifications
  where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'MENSAGEM'),
  'Mensagem de Ana Clara Ribeiro | 2 mensagens novas. Abra a conversa no lab-manager para ler.',
  'T-H4-14: o aviso conta as novas e não traz o texto');
select is((select count(*) from public.email_outbox
  where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'MENSAGEM' and mode = 'NA_HORA'),
  1::bigint, 'T-H4-15: um e-mail na hora por leva de não lidas');
select ok((select bool_and(body_text !~ 'secreto' and subject !~ 'secreto') from public.email_outbox
  where kind = 'MENSAGEM'), 'T-H4-16: o e-mail não leva o texto da mensagem');
select is((select link from public.email_outbox
  where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'MENSAGEM'),
  '/mensagens/' || (select valor from tmp_v where nome = 'conv'), 'T-H4-17: o e-mail leva à conversa');

-- ============================================================================
-- Leitura
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is(public.my_unread_messages_count(), 2, 'T-H4-18: o revisor tem 2 não lidas');
select is((public.my_conversations() -> 0 ->> 'nao_lidas')::int, 2, 'T-H4-19: a conversa mostra 2 não lidas');
select is(public.my_conversations() -> 0 ->> 'outra_nome', 'Ana Clara Ribeiro',
  'T-H4-20: nome da outra pessoa na lista');
select is(jsonb_array_length(public.conversation_messages((select valor from tmp_v where nome = 'conv')) -> 'mensagens'),
  2, 'T-H4-21: o revisor lê as duas mensagens');
select is((select count(*) from public.messages), 2::bigint,
  'T-H4-22: leitura direta (para o tempo real) mostra só as da própria conversa');
select is((select link from jsonb_to_recordset(public.my_notifications()) as n(kind text, link text)
  where kind = 'MENSAGEM'), '/mensagens/' || (select valor from tmp_v where nome = 'conv'),
  'T-H4-23: o aviso no app leva à conversa');
select lives_ok(format($$ select public.mark_conversation_read(%L) $$, (select valor from tmp_v where nome = 'conv')),
  'T-H4-24: abrir a conversa marca como lida');
select is(public.my_unread_messages_count(), 0, 'T-H4-25: nenhuma não lida depois de abrir');
select pg_temp.sair();
select ok((select read_at is not null from public.notifications
  where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'MENSAGEM'),
  'T-H4-26: o aviso da conversa fica lido junto');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_v select 'm3', public.send_message((select valor from tmp_v where nome = 'conv'), 'Mais uma');
select pg_temp.sair();
select is((select count(*) from public.notifications
  where user_id = '00000000-0000-0000-0000-000000000003' and kind = 'MENSAGEM'), 2::bigint,
  'T-H4-27: depois de ler, a próxima mensagem gera aviso novo');

-- A coordenação não lê a conversa dos outros; a colega também não.
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(format($$ select public.conversation_messages(%L) $$, (select valor from tmp_v where nome = 'conv')),
  '42501', null, 'T-H4-28: a coordenação não lê conversa de que não participa');
select is((select count(*) from public.messages), 0::bigint, 'T-H4-29: nem pela leitura direta');
select is(jsonb_array_length(public.my_conversations()), 0, 'T-H4-30: nem na lista');
select throws_ok(format($$ select public.send_message(%L, 'intromissão') $$, (select valor from tmp_v where nome = 'conv')),
  '42501', null, 'T-H4-31: nem escreve nela');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(format($$ select public.conversation_messages(%L) $$, (select valor from tmp_v where nome = 'conv')),
  '42501', null, 'T-H4-32: a colega do laboratório também não');
select pg_temp.sair();

-- O assistente de IA não lê mensagens nem os avisos delas.
update public.laboratories set allow_external_ai = true where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000003', 'cliente-ia');
select throws_ok(format($$ select public.conversation_messages(%L) $$, (select valor from tmp_v where nome = 'conv')),
  '42501', null, 'T-H4-33: o assistente não abre a conversa');
select is((select count(*) from public.messages), 0::bigint, 'T-H4-34: nem pela leitura direta');
select is((select count(*) from public.my_message_contacts()), 0::bigint, 'T-H4-35: nem a lista de contatos');
select throws_ok($$ select public.start_conversation('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000004') $$, '42501', null, 'T-H4-36: nem começa conversa');
select ok(not exists (
  select 1 from jsonb_array_elements(public.ai_my_notifications() -> 'itens') i where i ->> 'tipo' = 'MENSAGEM'),
  'T-H4-37: minhas_notificacoes do assistente não traz aviso de mensagem');
select pg_temp.sair();

-- ============================================================================
-- Editar e apagar
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select throws_ok(format($$ select public.edit_message(%L, 'mudado') $$, (select valor from tmp_v where nome = 'm1')),
  '42501', null, 'T-H4-38: ninguém edita a mensagem do outro');
select throws_ok(format($$ select public.delete_message(%L) $$, (select valor from tmp_v where nome = 'm1')),
  '42501', null, 'T-H4-39: nem apaga');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(format($$ select public.edit_message(%L, 'Texto corrigido') $$, (select valor from tmp_v where nome = 'm1')),
  'T-H4-40: quem escreveu edita');
select ok((select (m ->> 'editada_em') is not null and m ->> 'texto' = 'Texto corrigido'
  from jsonb_array_elements(public.conversation_messages((select valor from tmp_v where nome = 'conv')) -> 'mensagens') m
  where (m ->> 'id')::uuid = (select valor from tmp_v where nome = 'm1')), 'T-H4-41: a edição fica marcada');
select lives_ok(format($$ select public.delete_message(%L) $$, (select valor from tmp_v where nome = 'm2')),
  'T-H4-42: quem escreveu apaga');
select ok((select (m ->> 'apagada')::boolean and m ->> 'texto' = ''
  from jsonb_array_elements(public.conversation_messages((select valor from tmp_v where nome = 'conv')) -> 'mensagens') m
  where (m ->> 'id')::uuid = (select valor from tmp_v where nome = 'm2')), 'T-H4-43: fica "apagada", sem o texto');

-- ============================================================================
-- Anexos
-- ============================================================================
select throws_ok(format($$ select public.send_message(%L, '', %L, 'a.pdf', 'application/pdf', 10) $$,
  (select valor from tmp_v where nome = 'conv'),
  (select valor from tmp_v where nome = 'conv') || '/00000000-0000-0000-0000-000000000004/' || gen_random_uuid() || '.pdf'),
  '22023', 'O arquivo não foi encontrado. Envie de novo.', 'T-H4-44: anexo sem o arquivo não vai');
select throws_ok(format($$ select public.send_message(%L, '', %L, 'a.pdf', 'application/pdf', 10) $$,
  (select valor from tmp_v where nome = 'conv'),
  (select valor from tmp_v where nome = 'conv') || '/00000000-0000-0000-0000-000000000003/' || gen_random_uuid() || '.pdf'),
  '22023', 'Caminho do anexo fora do permitido.', 'T-H4-45: anexo só na pasta de quem envia');
select pg_temp.sair();

insert into tmp_v select 'arquivo', gen_random_uuid();
insert into storage.objects (bucket_id, name, owner)
values ('mensagens', (select valor from tmp_v where nome = 'conv') || '/00000000-0000-0000-0000-000000000004/'
  || (select valor from tmp_v where nome = 'arquivo') || '.pdf', '00000000-0000-0000-0000-000000000004');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(format($$ select public.send_message(%L, '', %L, 'cronograma.pdf', 'application/pdf', 2048) $$,
  (select valor from tmp_v where nome = 'conv'),
  (select valor from tmp_v where nome = 'conv') || '/00000000-0000-0000-0000-000000000004/'
    || (select valor from tmp_v where nome = 'arquivo') || '.pdf'),
  'T-H4-46: anexo enviado sem texto');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is((select count(*) from storage.objects where bucket_id = 'mensagens'), 1::bigint,
  'T-H4-47: o revisor vê o anexo da conversa');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is((select count(*) from storage.objects where bucket_id = 'mensagens'), 0::bigint,
  'T-H4-48: a coordenação não vê o anexo');
select pg_temp.sair();

-- ============================================================================
-- Interruptor do laboratório
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.set_lab_peer_messages('10000000-0000-0000-0000-000000000001', true) $$,
  '42501', null, 'T-H4-49: só a coordenação liga o interruptor');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_lab_peer_messages('10000000-0000-0000-0000-000000000001', true) $$,
  'T-H4-50: a coordenação liga pesquisador com pesquisador');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
insert into tmp_v select 'par', public.start_conversation('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000004');
select lives_ok(format($$ select public.send_message(%L, 'Oi, colega') $$, (select valor from tmp_v where nome = 'par')),
  'T-H4-51: com o interruptor ligado, pesquisadores conversam');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_lab_peer_messages('10000000-0000-0000-0000-000000000001', false) $$,
  'T-H4-52: a coordenação desliga de novo');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(format($$ select public.send_message(%L, 'Ainda dá?') $$, (select valor from tmp_v where nome = 'par')),
  '42501', null, 'T-H4-53: desligado, a conversa entre pesquisadores fica só para leitura');
select is((public.conversation_messages((select valor from tmp_v where nome = 'par')) ->> 'pode_enviar')::boolean,
  false, 'T-H4-54: e a tela sabe que não pode enviar');
select pg_temp.sair();

-- ============================================================================
-- Ex-membro
-- ============================================================================
update public.memberships set status = 'REMOVED'
 where user_id = '00000000-0000-0000-0000-000000000003'
   and project_id = '20000000-0000-0000-0000-000000000001';

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(public.conversation_messages((select valor from tmp_v where nome = 'conv')) ->> 'outra_nome',
  'Ex-membro', 'T-H4-55: quem saiu do laboratório aparece como Ex-membro');
select is((public.conversation_messages((select valor from tmp_v where nome = 'conv')) ->> 'pode_enviar')::boolean,
  false, 'T-H4-56: e não recebe mais mensagens');
select is(jsonb_array_length(public.conversation_messages((select valor from tmp_v where nome = 'conv')) -> 'mensagens'),
  4, 'T-H4-57: as mensagens continuam com quem ficou');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select throws_ok(format($$ select public.conversation_messages(%L) $$, (select valor from tmp_v where nome = 'conv')),
  '42501', null, 'T-H4-58: quem saiu não lê mais a conversa do laboratório');
select pg_temp.sair();

-- ============================================================================
-- Tempo real
-- ============================================================================
select ok(
  not exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
  or exists (select 1 from pg_catalog.pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'),
  'T-H4-59: messages está na publicação do Realtime');

select * from finish();
rollback;
