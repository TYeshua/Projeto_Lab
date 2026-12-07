-- Fase 2A — IA-3: ações pelo assistente em dois passos (propor → confirmar) e relatórios.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal, 'client_id', 'cliente-teste')::text,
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

-- Seed: lab 10..01 (coordenação 01, fuso America/Belem) com projeto 20..01 (03 revisor, 04 e 05
-- pesquisadores) e plano 40..01 de 04; lab 10..02 com projeto 20..02.
update public.laboratories set allow_external_ai = true, timezone = 'America/Belem';
update public.work_plans set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31'
 where id = '40000000-0000-0000-0000-000000000001';
insert into auth.users (id, email, aud, role)
values ('32000000-0000-0000-0000-000000000006', 'fora@teste.local', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, academic_level)
values ('32000000-0000-0000-0000-000000000006', 'Pessoa de Outro Lab', 'IC')
on conflict (id) do update set full_name = excluded.full_name;
insert into public.memberships (project_id, user_id, role, status)
values ('20000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000006', 'RESEARCHER', 'ACTIVE');
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('32000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        'Ensaios de bancada', 'METHODOLOGY', 1, 2, 90);
insert into public.lab_announcements (id, lab_id, created_by, title, body)
values ('32000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000001', 'Seminário na sexta', 'Às 14h, no auditório.');

create temp table tmp_v (nome text, valor jsonb);
grant select, insert, update on tmp_v to authenticated;

-- Quadro do plano e uma tarefa atribuída a 04.
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select count(*) from public.ensure_task_board('20000000-0000-0000-0000-000000000001',
                                              '40000000-0000-0000-0000-000000000001');
select pg_temp.sair();
insert into public.tasks (id, project_id, plan_id, bucket_id, title, created_by, activity_id)
values ('32000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-000000000001',
        '40000000-0000-0000-0000-000000000001',
        (select id from public.task_buckets where plan_id = '40000000-0000-0000-0000-000000000001' limit 1),
        'Calibrar o sensor', '00000000-0000-0000-0000-000000000004', '32000000-0000-0000-0000-0000000000a1');
insert into public.task_assignees (task_id, profile_id)
values ('32000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000004');

-- ============================================================================
-- Fechado para anon; a tabela de propostas não tem grants
-- ============================================================================
set local role anon;
select throws_ok(
  $$ select public.ai_propose_meeting('10000000-0000-0000-0000-000000000001', 'x', now()::timestamp) $$,
  '42501', null, 'T-AI-D00a: anon não propõe'
);
reset role;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select * from public.ai_pending_actions $$, '42501', null,
  'T-AI-D00b: ai_pending_actions fechada para authenticated');
select pg_temp.sair();

-- ============================================================================
-- T-AI-D01 e D06: propor não cria; confirmar cria uma única vez; 10:00 em Belém = 13:00Z
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('reuniao', public.ai_propose_meeting(
  '10000000-0000-0000-0000-000000000001', 'Andamento do plano',
  ((current_date + 7)::text || 'T10:00')::timestamp, null,
  array['00000000-0000-0000-0000-000000000004']::uuid[], 'link', 'https://meet.exemplo/abc',
  null, '20000000-0000-0000-0000-000000000001', null));
select pg_temp.sair();

select is(
  (select count(*) from public.agenda_events where title = 'Andamento do plano'),
  0::bigint,
  'T-AI-D01a: a proposta não cria a reunião'
);
select is(
  (select (payload ->> 'inicio')::timestamptz from public.ai_pending_actions
    where id = (select (valor ->> 'acao_id')::uuid from tmp_v where nome = 'reuniao')),
  ((current_date + 7)::text || ' 13:00:00+00')::timestamptz,
  'T-AI-D06: 10:00 em America/Belem vira 13:00Z (30 minutos por padrão)'
);
select ok(
  (select valor ->> 'resumo' from tmp_v where nome = 'reuniao') ~
  '^Reunião "Andamento do plano" em .*, das 10:00 às 10:30 \(America/Belem\), com Ana Clara Ribeiro, chamada pelo link https://meet.exemplo/abc\.$',
  'T-AI-D01b: resumo legível, no fuso do laboratório'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('confirmada',
  public.ai_confirm_action((select (valor ->> 'acao_id')::uuid from tmp_v where nome = 'reuniao')));
select throws_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'reuniao')),
  'P0001', 'Esta ação já foi confirmada.',
  'T-AI-D01c: confirmar duas vezes não cria de novo'
);
insert into tmp_v values ('agenda_04', null);
select pg_temp.sair();

select is(
  (select count(*) from public.agenda_events where title = 'Andamento do plano' and created_via = 'ASSISTENTE'),
  1::bigint,
  'T-AI-D01d: a confirmação cria exatamente uma reunião, marcada como do assistente'
);
select is(
  (select count(*) from public.notifications
    where user_id = '00000000-0000-0000-0000-000000000001' and kind = 'REUNIAO_PELO_ASSISTENTE'),
  1::bigint,
  'T-AI-D01e: quem marcou recebe a notificação "reunião criada pelo assistente"'
);

-- T-AI-D07 (sem Meet nesta etapa): a reunião com link aparece em minha_agenda do participante.
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
update tmp_v set valor = public.ai_my_agenda(current_date, current_date + 14, null) where nome = 'agenda_04';
select pg_temp.sair();
select is(
  (select i ->> 'link_da_chamada' from tmp_v, jsonb_array_elements(valor -> 'itens') i
    where nome = 'agenda_04' and i ->> 'titulo' = 'Andamento do plano'),
  'https://meet.exemplo/abc',
  'T-AI-D07: a reunião confirmada aparece em minha_agenda com o link da chamada'
);

-- ============================================================================
-- Recusas com mensagem clara
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select public.ai_propose_meeting('10000000-0000-0000-0000-000000000001', 'Conversa',
       ((current_date + 1)::text || 'T10:00')::timestamp, null, null, 'meet') $$,
  'P0001',
  'Para criar o link do Google Meet, conecte sua agenda Google no lab-manager (Meu perfil → Conexões).',
  'T-AI-D02a: Meet sem agenda Google conectada é recusado (IA-4 liga o Meet)'
);
select throws_ok(
  $$ select public.ai_propose_meeting('10000000-0000-0000-0000-000000000001', 'Conversa',
       '2020-01-01T10:00'::timestamp) $$,
  'P0001', 'Esse horário já passou. Escolha um horário no futuro.',
  'T-AI-D02b: horário no passado é recusado'
);
select throws_ok(
  $$ select public.ai_propose_meeting('10000000-0000-0000-0000-000000000001', 'Conversa',
       ((current_date + 1)::text || 'T10:00')::timestamp, null,
       array['32000000-0000-0000-0000-000000000006']::uuid[], 'nenhuma', null,
       null, '20000000-0000-0000-0000-000000000001') $$,
  'P0001', 'Cada participante precisa fazer parte do laboratório ou projeto escolhido.',
  'T-AI-D02c: participante de outro laboratório é recusado (mesma regra do app)'
);
select is(
  (select count(*) from public.agenda_events where title = 'Conversa'),
  0::bigint,
  'T-AI-D02d: o ensaio das recusas não deixa nada criado'
);
select pg_temp.sair();

-- ============================================================================
-- T-AI-D02: outra pessoa não confirma; proposta vencida não confirma
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_v values ('tarefa', public.ai_propose_task_status('32000000-0000-0000-0000-0000000000f1', 'concluida'));
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'tarefa')),
  'P0001', 'Ação não encontrada.',
  'T-AI-D02e: outra pessoa não confirma a ação de alguém'
);
select pg_temp.sair();

update public.ai_pending_actions set expires_at = now() - interval '1 minute'
 where id = (select (valor ->> 'acao_id')::uuid from tmp_v where nome = 'tarefa');
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'tarefa')),
  'P0001', 'A ação venceu (10 minutos). Proponha de novo.',
  'T-AI-D02f: proposta vencida não confirma'
);
select pg_temp.sair();

-- ============================================================================
-- Tarefa pela IA: concluir não muda o avanço do plano
-- ============================================================================
insert into tmp_v values ('avanco_antes', (
  select to_jsonb(array_agg(validated_progress order by activity_id)) from public.activity_progress
  where plan_id = '40000000-0000-0000-0000-000000000001'));
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_v values ('tarefa2', public.ai_propose_task_status('32000000-0000-0000-0000-0000000000f1', 'concluida'));
select ok(
  (select valor ->> 'resumo' from tmp_v where nome = 'tarefa2') ~ 'não é entrega',
  'T-AI-D09a: o resumo de concluir tarefa avisa que não é entrega'
);
select lives_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'tarefa2')),
  'T-AI-D09b: o responsável conclui a tarefa pelo assistente'
);
select pg_temp.sair();
select is(
  (select status::text from public.tasks where id = '32000000-0000-0000-0000-0000000000f1'),
  'CONCLUIDA',
  'T-AI-D09c: a tarefa ficou concluída'
);
select is(
  (select to_jsonb(array_agg(validated_progress order by activity_id)) from public.activity_progress
    where plan_id = '40000000-0000-0000-0000-000000000001'),
  (select valor from tmp_v where nome = 'avanco_antes'),
  'T-AI-D09d: concluir tarefa pela IA não muda o avanço validado do plano'
);

-- ============================================================================
-- T-AI-D03: confirmar repete as checagens (permissão perdida entre propor e confirmar)
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('demanda', public.ai_propose_demand(
  '10000000-0000-0000-0000-000000000001', 'Enviar a planilha', current_date + 5, 'alta',
  array['00000000-0000-0000-0000-000000000004']::uuid[], null, '20000000-0000-0000-0000-000000000001'));
select pg_temp.sair();
update public.laboratories set allow_external_ai = false where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'demanda')),
  '42501', null,
  'T-AI-D03a: laboratório desligado entre propor e confirmar: recusa'
);
select pg_temp.sair();
update public.laboratories set allow_external_ai = true where id = '10000000-0000-0000-0000-000000000001';

-- A coordenação perde a segunda etapa (aal1): create_lab_demand recusa na confirmação.
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'demanda')),
  '42501', null,
  'T-AI-D03b: sem a permissão da gestão na hora de confirmar, a RPC original recusa'
);
select pg_temp.sair();
select is(
  (select count(*) from public.lab_demands where title = 'Enviar a planilha'),
  0::bigint,
  'T-AI-D03c: nada foi criado nas confirmações recusadas'
);
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'demanda')),
  'T-AI-D03d: com a permissão de volta, a mesma proposta confirma'
);
select pg_temp.sair();
select is(
  (select created_via || ':' || priority::text from public.lab_demands where title = 'Enviar a planilha'),
  'ASSISTENTE:HIGH',
  'T-AI-D03e: demanda criada pelo assistente, com a prioridade pedida'
);

-- ============================================================================
-- T-AI-D04: cancelar só a reunião que a própria pessoa marcou
-- ============================================================================
insert into public.agenda_events (id, lab_id, project_id, created_by, kind, title, starts_at)
values ('32000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
        'MEETING', 'Reunião do revisor', now() + interval '3 days');
insert into public.agenda_event_participants (event_id, user_id)
values ('32000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000001');
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select public.ai_propose_cancel_meeting('32000000-0000-0000-0000-0000000000e1') $$,
  '42501', 'Pelo assistente, só dá para cancelar reunião que você mesmo marcou.',
  'T-AI-D04a: nem a coordenação cancela pelo assistente a reunião de outra pessoa'
);
insert into tmp_v values ('cancelar', public.ai_propose_cancel_meeting(
  (select id from public.agenda_events where title = 'Andamento do plano')));
select lives_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'cancelar')),
  'T-AI-D04b: cancela a reunião que ela mesma marcou'
);
select pg_temp.sair();
select ok(
  (select cancelled from public.agenda_events where title = 'Andamento do plano'),
  'T-AI-D04c: a reunião ficou cancelada'
);

-- ============================================================================
-- T-AI-D05: limite de 20 ações confirmadas por dia
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('limite', public.ai_propose_demand(
  '10000000-0000-0000-0000-000000000001', 'Mais uma demanda', current_date + 5));
select pg_temp.sair();
update public.ai_usage set escritas = 20
 where user_id = '00000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  format('select public.ai_confirm_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'limite')),
  'P0001', 'Limite diário de ações do assistente atingido (20). Tente amanhã.',
  'T-AI-D05: a 21ª ação do dia é recusada'
);
select lives_ok(
  format('select public.ai_discard_action(%L)', (select valor ->> 'acao_id' from tmp_v where nome = 'limite')),
  'T-AI-D05b: descartar não conta como ação'
);
select pg_temp.sair();
select is(
  (select status from public.ai_pending_actions where id = (select (valor ->> 'acao_id')::uuid from tmp_v where nome = 'limite')),
  'DESCARTADA',
  'T-AI-D05c: a proposta ficou descartada'
);

-- ============================================================================
-- Aviso lido, relatórios e T-AI-D08
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ select public.ai_mark_announcement_read('32000000-0000-0000-0000-0000000000c1') $$,
  'T-AI-D10a: marcar aviso lido não precisa de confirmação'
);
select is(
  jsonb_array_length(public.ai_unread_announcements() -> 'itens'),
  0,
  'T-AI-D10b: o aviso sai dos não lidos'
);
select throws_ok(
  $$ select public.ai_team_progress(null) $$,
  '42501', 'Você não supervisiona planos de bolsistas.',
  'T-AI-D08a: relatorio_andamento_equipe só para quem supervisiona'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values
  ('equipe', public.ai_team_progress(null)),
  ('supervisionados', (select to_jsonb(count(*)) from public.supervised_plan_ids() s(id)
     join public.work_plans wp on wp.id = s.id
     where wp.status in ('APPROVED', 'SUSPENDED', 'SUBMITTED', 'NEEDS_REVISION'))),
  ('reunioes', public.ai_meetings_report(current_date, current_date + 14, null));
select throws_ok(
  $$ select public.ai_meetings_report(current_date, current_date + 90, null) $$,
  'P0001', 'O período do relatório vai de 1 a 62 dias.',
  'T-AI-D11a: relatório de reuniões limitado a 62 dias'
);
select pg_temp.sair();
select is(
  (select jsonb_array_length(valor -> 'equipe') from tmp_v where nome = 'equipe'),
  (select valor::int from tmp_v where nome = 'supervisionados'),
  'T-AI-D08b: uma linha por plano que supervised_plan_ids() permite'
);
select is(
  (select array_agg(r ->> 'titulo' || ':' || (r ->> 'situacao') order by r ->> 'titulo')
     from tmp_v, jsonb_array_elements(valor -> 'reunioes') r where nome = 'reunioes'),
  array['Andamento do plano:cancelada', 'Reunião do revisor:futura'],
  'T-AI-D11b: relatório de reuniões traz as canceladas e as futuras, com a situação'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok(
  $$ select public.ai_team_progress(null) $$,
  '42501', null,
  'T-AI-D08c: token sem aal2 da coordenação não vê o andamento da equipe'
);
select pg_temp.sair();

select * from finish();
rollback;
