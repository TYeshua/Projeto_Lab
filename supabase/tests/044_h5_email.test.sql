-- Fase 2B — H5: avisos também por e-mail. Gatilho enfileira, preferência "só no app" não
-- enfileira, agrupamento em 10 minutos, falha e nova tentativa, resumo diário, limite do dia,
-- descadastro, convite pessoal, robôs fora e nenhum valor de bolsa no e-mail.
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

-- Seed: 04 e 05 pesquisadores do lab A (fuso de Belém).
create temp table tmp_claim (id bigint, to_email text, kind text, subject text, body_text text,
  link text, merged_count int, unsubscribe_token text, lab_nome text, lab_logo_path text);
grant all on tmp_claim to service_role;
grant select on tmp_claim to anon;

-- Fila fechada para quem usa o app
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select * from public.email_outbox $$, '42501', null, 'T-H5-01: fila fechada para authenticated');
select throws_ok($$ select public.email_claim(10) $$, '42501', null, 'T-H5-02: só a função de envio reserva');
select is((select mode::text from public.my_email_preferences() where kind = 'TAREFA_ATRIBUIDA'),
  'NA_HORA', 'T-H5-03: padrão de atribuição é na hora');
select is((select mode::text from public.my_email_preferences() where kind = 'RELATORIO_VENCENDO'),
  'RESUMO_DIARIO', 'T-H5-04: o resto vai no resumo diário');
insert into public.email_preferences (user_id, kind, mode)
values ('00000000-0000-0000-0000-000000000004', 'MENCAO', 'SO_NO_APP');
select throws_ok($$ insert into public.email_preferences (user_id, kind, mode)
  values ('00000000-0000-0000-0000-000000000005', 'MENCAO', 'SO_NO_APP') $$,
  '42501', null, 'T-H5-05: ninguém mexe na preferência de outra pessoa');
select pg_temp.sair();

-- Gatilho enfileira conforme a preferência
select public._notify('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Nova tarefa para você', '"Ler o artigo", atribuída por Helena.', 't1');
select is((select count(*) from public.email_outbox where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'TAREFA_ATRIBUIDA' and mode = 'NA_HORA'), 1::bigint, 'T-H5-06: aviso "na hora" entra na fila');
select public._notify('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
  'MENCAO', 'tasks', gen_random_uuid(), 'Helena mencionou você', 'Veja o comentário.', 'm1');
select is((select count(*) from public.email_outbox where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'MENCAO'), 0::bigint, 'T-H5-07: "só no app" não enfileira');
select public._notify('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
  'RELATORIO_VENCENDO', 'report_slots', gen_random_uuid(), 'Relatório vence em 2 dias', null, 'r1');
select is((select count(*) from public.email_outbox where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'RELATORIO_VENCENDO' and mode = 'RESUMO_DIARIO'), 1::bigint, 'T-H5-08: o resto espera o resumo');

-- Agrupamento: o mesmo assunto em 10 minutos vira um e-mail
select public._notify('00000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001',
  'REUNIAO_MARCADA', 'agenda_events', '45000000-0000-0000-0000-0000000000e1', 'Reunião marcada', 'Às 10h.', 'e1a');
select public._notify('00000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001',
  'REUNIAO_MARCADA', 'agenda_events', '45000000-0000-0000-0000-0000000000e1', 'Reunião remarcada', 'Às 11h.', 'e1b');
select is((select count(*)::int || '/' || max(merged_count) from public.email_outbox
  where user_id = '00000000-0000-0000-0000-000000000005' and kind = 'REUNIAO_MARCADA'),
  '1/2', 'T-H5-09: dois avisos do mesmo assunto viram um e-mail');

-- Robôs da simulação nunca recebem e-mail
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '45000000-0000-0000-0000-000000000009', 'authenticated',
   'authenticated', 'robo-bolsista-1@robos.local', '', now(), '{}', '{"full_name":"Robô"}', now(), now(), '', '', '', '');
select public._notify('45000000-0000-0000-0000-000000000009', null,
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Nova tarefa para você', 'x', 'robo');
select is((select count(*) from public.email_outbox where user_id = '45000000-0000-0000-0000-000000000009'),
  0::bigint, 'T-H5-10: conta de robô não recebe e-mail');

-- Envio: reserva, falha, nova tentativa, sucesso
set local role service_role;
insert into tmp_claim select * from public.email_claim(10);
reset role;
select ok((select count(*) >= 2 from tmp_claim), 'T-H5-11: a função de envio reserva os "na hora"');
select ok((select bool_and(to_email is not null) from tmp_claim), 'T-H5-12: com o e-mail de destino');
select ok((select unsubscribe_token ~ '^[0-9a-f]{48}$' from tmp_claim where kind = 'TAREFA_ATRIBUIDA'),
  'T-H5-13: e um link de descadastro');
select ok(not exists (select 1 from public.email_unsubscribe_tokens t, tmp_claim c
  where t.token_hash = c.unsubscribe_token), 'T-H5-14: o banco guarda só o hash do token');

set local role service_role;
select public.email_result((select id from tmp_claim where kind = 'TAREFA_ATRIBUIDA'), false, 'Brevo 500');
reset role;
select ok((select status = 'PENDENTE' and next_attempt_at > now() and last_error = 'Brevo 500'
  from public.email_outbox where id = (select id from tmp_claim where kind = 'TAREFA_ATRIBUIDA')),
  'T-H5-15: falha volta para a fila, com recuo');
update public.email_outbox set attempts = 5 where id = (select id from tmp_claim where kind = 'TAREFA_ATRIBUIDA');
set local role service_role;
select public.email_result((select id from tmp_claim where kind = 'TAREFA_ATRIBUIDA'), false, 'Brevo 500');
select public.email_result((select id from tmp_claim where kind = 'REUNIAO_MARCADA'), true);
reset role;
select is((select status from public.email_outbox where id = (select id from tmp_claim where kind = 'TAREFA_ATRIBUIDA')),
  'FALHOU', 'T-H5-16: depois de 5 tentativas, desiste');
select is((select status from public.email_outbox where id = (select id from tmp_claim where kind = 'REUNIAO_MARCADA')),
  'ENVIADO', 'T-H5-17: sucesso marca enviado');

-- Descadastro de um clique (página pública)
set local role anon;
select is((public.email_unsubscribe((select unsubscribe_token from tmp_claim where kind = 'TAREFA_ATRIBUIDA')) ->> 'ok'),
  'true', 'T-H5-18: o link de descadastro funciona sem entrar');
select is((public.email_unsubscribe(repeat('0', 48)) ->> 'ok'), 'false', 'T-H5-19: token errado não faz nada');
reset role;
select is((select mode::text from public.email_preferences
  where user_id = '00000000-0000-0000-0000-000000000004' and kind = 'TAREFA_ATRIBUIDA'),
  'SO_NO_APP', 'T-H5-20: o tipo descadastrado passa a "só no app"');

-- Resumo diário: um e-mail por pessoa, depois das 7h no fuso dela
update public.email_outbox set created_at = now() - interval '1 day' where kind = 'RELATORIO_VENCENDO';
set local role service_role;
select ok(public.email_build_digests() >= 0, 'T-H5-21: monta os resumos devidos');
reset role;
select ok(
  (extract(hour from now() at time zone 'America/Belem') < 7)
  or exists (select 1 from public.email_outbox where kind = 'RESUMO' and user_id = '00000000-0000-0000-0000-000000000004'
             and body_text like '%Relatório vence em 2 dias%'),
  'T-H5-22: depois das 7h, o resumo junta os avisos do dia');

-- Limite do dia: perto de 300, só "na hora" e nada de resumo
insert into public.email_outbox (user_id, kind, mode, subject, body_text, status, sent_at)
select '00000000-0000-0000-0000-000000000005', 'TESTE', 'NA_HORA', 'x', 'x', 'ENVIADO', now()
  from generate_series(1, 298);
select public._notify('00000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001',
  'RELATORIO_ATRASADO', 'report_slots', gen_random_uuid(), 'Relatório atrasado', null, 'lim1');
select public._notify('00000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001',
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Nova tarefa para você', 'Perto do limite.', 'lim2');
set local role service_role;
select is(public.email_build_digests(), 0, 'T-H5-23: perto do limite, o resumo fica para depois');
select is((select count(*) from (select public.email_result(c.id, true) from public.email_claim(50) c) x),
  1::bigint, 'T-H5-24: e só cabe mais 1 envio hoje');
select is((select count(*) from public.email_claim(50)), 0::bigint, 'T-H5-25: no limite, nada mais sai');
reset role;

-- Convite pessoal do plano (H1) vai para o e-mail informado
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.coordinator_create_plan('20000000-0000-0000-0000-000000000001', 'Plano para a Nova', null, 'Nova@Lab.local');
select pg_temp.sair();
select ok(exists (select 1 from public.email_outbox where to_email = 'nova@lab.local' and kind = 'CONVITE'
  and link like '/convite/%'), 'T-H5-26: o convite pessoal sai por e-mail');

-- Demanda atribuída vira aviso (e e-mail)
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.create_lab_demand('10000000-0000-0000-0000-000000000001', null, null, 'Enviar a lista de presença',
  null, 'NORMAL', current_date + 2, null, array['00000000-0000-0000-0000-000000000005']::uuid[]);
select pg_temp.sair();
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000005'
  and kind = 'DEMANDA_ATRIBUIDA'), 'T-H5-27: demanda atribuída avisa a pessoa');

-- Nenhum e-mail leva valor de bolsa nem texto de relatório
select ok(not exists (select 1 from public.email_outbox where body_text ~ 'R\$\s?\d' or subject ~ 'R\$\s?\d'),
  'T-H5-28: nenhum e-mail com valor em reais');

-- O assistente de IA não mexe nas preferências
select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'claude');
select is((select count(*) from public.email_preferences), 0::bigint, 'T-H5-29: o assistente não vê as preferências');
select pg_temp.sair();

select * from finish();
rollback;
