-- Fase 2A — IA-2: ferramentas de leitura do assistente (RPCs ai_*).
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

-- Chaves (em qualquer nível do JSON) que nenhuma RPC ai_* pode devolver.
create function pg_temp.chaves(p jsonb) returns setof text language sql as $$
  select distinct kv ->> 'key'
  from jsonb_path_query(p, 'lax $.** ? (@.type() == "object").keyvalue()') kv;
$$;

-- Seed: lab 10..01 (coordenação 01) com projeto 20..01 (03 revisor, 04 e 05 pesquisadores) e
-- plano 40..01 de 04; lab 10..02 (coordenação 02) com projeto 20..02.
-- Aqui: 06, homônima parcial de 04, pesquisa no lab 10..02; bolsa, matrícula e egresso de exemplo.
update public.laboratories set allow_external_ai = true;
update public.work_plans set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31'
 where id = '40000000-0000-0000-0000-000000000001';
insert into auth.users (id, email, aud, role)
values ('31000000-0000-0000-0000-000000000006', 'ana.outra@teste.local', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, academic_level)
values ('31000000-0000-0000-0000-000000000006', 'Ana Clara de Outro Lab', 'IC')
on conflict (id) do update set full_name = excluded.full_name;
insert into public.memberships (project_id, user_id, role, status)
values ('20000000-0000-0000-0000-000000000002', '31000000-0000-0000-0000-000000000006', 'RESEARCHER', 'ACTIVE');
insert into public.profile_private (profile_id, matricula, matricula_orgao)
values ('00000000-0000-0000-0000-000000000004', '202600123', 'UFPA')
on conflict (profile_id) do update set matricula = excluded.matricula;
insert into public.scholarships (id, plan_id, profile_id, agency, modality, start_date, end_date)
values ('31000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000004', 'CNPQ', 'IC_PIBIC', '2026-09-01', '2027-08-31');
insert into public.scholarship_values (scholarship_id, monthly_amount_cents)
values ('31000000-0000-0000-0000-0000000000b1', 70000);
insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('31000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000001', '2026-09-21', '2026-09-27', '2026-09-26');
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status, submitted_at)
values ('31000000-0000-0000-0000-0000000000e1', '31000000-0000-0000-0000-000000000051',
        '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
        'Rodei os ensaios.', 'SUBMITTED', '2026-09-26 18:00-03');
insert into public.lab_demands (id, lab_id, project_id, created_by, title, description, priority, due_date)
values ('31000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
        'Enviar a planilha de ensaios', repeat('Texto longo. ', 60), 'HIGH', current_date + 3);
insert into public.lab_demand_assignees (demand_id, user_id)
values ('31000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000004');

-- ============================================================================
-- T-AI-C01: anon não chama; authenticated só vê o que já veria no app
-- ============================================================================
set local role anon;
select throws_ok($$ select public.ai_whoami() $$, '42501', null, 'T-AI-C01a: anon não chama ai_whoami');
select throws_ok($$ select public.ai_my_pending('abertas', null) $$, '42501', null, 'T-AI-C01b: anon não chama ai_my_pending');
select throws_ok($$ select public.ai_find_person('Ana', null) $$, '42501', null, 'T-AI-C01c: anon não chama ai_find_person');
reset role;

create temp table tmp_r (nome text, dados jsonb);
grant select, insert on tmp_r to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_r values
  ('whoami', public.ai_whoami()),
  ('pendencias', public.ai_my_pending('abertas', null)),
  ('agenda', public.ai_my_agenda(current_date - 30, current_date + 30, null)),
  ('agenda_app', public.my_agenda_items(current_date - 30, current_date + 30, null)),
  ('busca', public.ai_find_person('ana clara', null)),
  ('dia', public.ai_day_summary(null, null)),
  ('avisos', public.ai_unread_announcements()),
  ('notificacoes', public.ai_my_notifications());
select throws_ok(
  $$ select public.ai_researcher_progress('00000000-0000-0000-0000-000000000005') $$,
  '42501', 'Você não acompanha planos dessa pessoa.',
  'T-AI-C03a: pesquisador não vê o andamento de colega'
);
select pg_temp.sair();

select is(
  (select jsonb_array_length(dados -> 'itens') from tmp_r where nome = 'agenda'),
  (select jsonb_array_length(dados) from tmp_r where nome = 'agenda_app'),
  'T-AI-C01d: minha_agenda tem os mesmos itens da agenda do app'
);
select is(
  (select array_agg(i ->> 'tipo') from tmp_r, jsonb_array_elements(dados -> 'itens') i where nome = 'pendencias'),
  array['demanda'],
  'T-AI-C01e: minhas_pendencias traz a demanda atribuída, com o tipo'
);
select ok(
  (select (i -> 'descricao' ->> 'cortado')::boolean and char_length(i -> 'descricao' ->> 'texto_do_usuario') = 500
     from tmp_r, jsonb_array_elements(dados -> 'itens') i where nome = 'pendencias'),
  'T-AI-C01f: texto escrito por pessoas vem marcado e cortado em 500 caracteres'
);

-- ============================================================================
-- T-AI-C04: buscar_pessoa só entre quem a pessoa já vê
-- ============================================================================
select is(
  (select array_agg(c ->> 'nome') from tmp_r, jsonb_array_elements(dados -> 'candidatos') c where nome = 'busca'),
  array['Ana Clara Ribeiro'],
  'T-AI-C04a: não encontra a homônima de outro laboratório (busca sem acento e sem maiúsculas)'
);

-- ============================================================================
-- T-AI-C05: nenhuma RPC ai_* devolve dado sensível
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_r values
  ('coord_andamento', public.ai_researcher_progress('00000000-0000-0000-0000-000000000004')),
  ('coord_revisoes', public.ai_pending_reviews()),
  ('coord_busca', public.ai_find_person('an', null)),
  ('coord_dia', public.ai_day_summary(null, null));
select pg_temp.sair();

select is(
  (select array_agg(distinct k order by k) from tmp_r, pg_temp.chaves(dados) k
    where k ~* '(email|telefone|phone|avatar|foto|lattes|curricul|matricula|orgao|amount|valor|agenc|agency|bolsa|left_|motivo|egress|mfa|factor|totp|trusted|device|aparelho|mensag|message|convers|anexo|attachment|palet)'),
  null,
  'T-AI-C05a: nenhuma chave sensível em nenhuma resposta (e-mail, telefone, foto, currículo, matrícula, bolsa, saída, 2FA, aparelho confiável, mensagens, paletas)'
);
select ok(
  (select bool_and(dados::text !~ '(@teste\.local|202600123|70000)') from tmp_r),
  'T-AI-C05b: nem os valores (e-mail, matrícula, valor da bolsa) aparecem no conteúdo'
);
select ok(
  (select jsonb_array_length(dados -> 'planos') = 1 from tmp_r where nome = 'coord_andamento'),
  'T-AI-C03b: a coordenação (com aal2) vê o andamento'
);
select is(
  (select jsonb_array_length(dados -> 'itens') from tmp_r where nome = 'coord_revisoes'),
  1,
  'T-AI-C03c: revisões pendentes da coordenação'
);

-- ============================================================================
-- T-AI-C03: quem supervisiona; aal2 da gestão; co-encarregado não vira supervisor
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select lives_ok(
  $$ select public.ai_researcher_progress('00000000-0000-0000-0000-000000000004') $$,
  'T-AI-C03d: o revisor do projeto vê o andamento'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok(
  $$ select public.ai_researcher_progress('00000000-0000-0000-0000-000000000004') $$,
  '42501',
  'Para ver dados de supervisão, autorize o assistente depois de entrar com a verificação em duas etapas.',
  'T-AI-C03e: token sem aal2 da coordenação é recusado nas ferramentas de supervisão'
);
select throws_ok(
  $$ select public.ai_pending_reviews() $$,
  '42501', null,
  'T-AI-C03f: idem para revisões pendentes'
);
select pg_temp.sair();

insert into public.work_plan_members (plan_id, user_id, added_by)
values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005',
        '00000000-0000-0000-0000-000000000001');
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ select public.ai_researcher_progress('00000000-0000-0000-0000-000000000004') $$,
  '42501', 'Você não acompanha planos dessa pessoa.',
  'T-AI-C03g: co-encarregado do plano não vira supervisor'
);
select pg_temp.sair();

-- Orientador designado (sem papel de gestão, então sem exigir aal2) e pessoa com vínculo removido.
insert into auth.users (id, email, aud, role) values
  ('31000000-0000-0000-0000-000000000007', 'orientador.ia@teste.local', 'authenticated', 'authenticated'),
  ('31000000-0000-0000-0000-000000000008', 'bruna.saiu@teste.local', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, academic_level) values
  ('31000000-0000-0000-0000-000000000007', 'Orientador da IA', 'DOUTORADO'),
  ('31000000-0000-0000-0000-000000000008', 'Bruna Que Saiu', 'IC')
on conflict (id) do update set full_name = excluded.full_name;
insert into public.memberships (project_id, user_id, role, status) values
  ('20000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000007', 'RESEARCHER', 'ACTIVE'),
  ('20000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000008', 'RESEARCHER', 'REMOVED');
insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
values ('20000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000007',
        '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001');

select pg_temp.entrar('31000000-0000-0000-0000-000000000007', 'aal1');
select ok(
  jsonb_array_length(public.ai_researcher_progress('00000000-0000-0000-0000-000000000004') -> 'planos') >= 1,
  'T-AI-C03h: o orientador designado vê o andamento da orientanda'
);
select is(
  jsonb_array_length(public.ai_find_person('bruna', null) -> 'candidatos'),
  0,
  'T-AI-C04b: quem teve o vínculo removido não aparece na busca'
);
select pg_temp.sair();

-- ============================================================================
-- T-AI-C02: laboratório com o recurso desligado não aparece em nada
-- ============================================================================
update public.laboratories set allow_external_ai = false where id = '10000000-0000-0000-0000-000000000001';
delete from tmp_r;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_r values
  ('pendencias', public.ai_my_pending('abertas', null)),
  ('agenda', public.ai_my_agenda(current_date - 30, current_date + 30, null)),
  ('busca', public.ai_find_person('ana', null)),
  ('whoami', public.ai_whoami());
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_r values ('revisoes', public.ai_pending_reviews());
select throws_ok(
  $$ select public.ai_researcher_progress('00000000-0000-0000-0000-000000000004') $$,
  '42501', 'Você não acompanha planos dessa pessoa.',
  'T-AI-C02a: nem por pessoa'
);
select pg_temp.sair();
select is(
  (select sum(jsonb_array_length(coalesce(dados -> 'itens', dados -> 'candidatos'))) from tmp_r
    where nome in ('pendencias', 'agenda', 'busca', 'revisoes'))::int,
  0,
  'T-AI-C02b: pendências, agenda, busca e revisões ficam vazias'
);
select is(
  (select l ->> 'assistente_permitido' from tmp_r, jsonb_array_elements(dados -> 'laboratorios') l where nome = 'whoami'),
  'false',
  'T-AI-C02c: quem_sou_eu mostra o laboratório como desligado'
);

-- Interruptor: só a coordenação (aal2) liga; fica no audit_log.
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.set_lab_external_ai('10000000-0000-0000-0000-000000000001', true) $$,
  '42501', null,
  'T-AI-C02d: pesquisador não liga o recurso'
);
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ select public.set_lab_external_ai('10000000-0000-0000-0000-000000000001', true) $$,
  'T-AI-C02e: a coordenação liga'
);
select pg_temp.sair();
select is(
  (select count(*)::int from public.audit_log where action = 'IA_EXTERNA_ALTERADA'),
  1,
  'T-AI-C02f: a mudança fica no audit_log'
);

-- ============================================================================
-- T-AI-C06: registro sem texto livre e limite de 300 leituras
-- ============================================================================
select ok(
  not exists (
    select 1 from public.audit_log
    where table_name = 'mcp' and action = 'AI_TOOL_CALL'
      and (new_data::text ~* '(ana clara|texto longo)'
           or (select array_agg(k order by k) from jsonb_object_keys(new_data) k)
              <> array['client_id', 'contagem_de_resultados', 'ferramenta'])
  )
  and exists (select 1 from public.audit_log where table_name = 'mcp' and new_data ->> 'client_id' = 'cliente-teste'),
  'T-AI-C06a: cada chamada fica no audit_log com ferramenta, client_id e contagem, sem o texto pesquisado'
);
update public.ai_usage set leituras = 300 where user_id = '00000000-0000-0000-0000-000000000004';
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.ai_whoami() $$,
  'P0001', 'Limite diário do assistente atingido. Tente amanhã.',
  'T-AI-C06b: acima de 300 leituras no dia, o assistente para'
);
select throws_ok($$ select * from public.ai_usage $$, '42501', null, 'T-AI-C06c: ai_usage fechada');
select pg_temp.sair();

select * from finish();
rollback;
