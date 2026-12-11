-- Modo teste — T1: laboratório de teste com as duas personas e as pessoas fictícias. Preenchimento,
-- segunda etapa das contas sintéticas, marcações protegidas, prazo, e-mail redirecionado, painel
-- da plataforma, limpeza completa (inclusive plan_versions) e retomada.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal1', p_client text default null)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal, 'session_id', gen_random_uuid(),
    'client_id', p_client))::text, true);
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

-- Seis contas sintéticas no Auth (a função modo-teste é quem cria, no T2).
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(), '{}',
       '{}', now(), now(), '', '', '', ''
from (values
  ('5a000000-0000-4000-8000-000000000001'::uuid, 'coordenacao.x@teste.invalid'),
  ('5a000000-0000-4000-8000-000000000002'::uuid, 'bolsista.x@teste.invalid'),
  ('5a000000-0000-4000-8000-000000000003'::uuid, 'ficticio1.x@teste.invalid'),
  ('5a000000-0000-4000-8000-000000000004'::uuid, 'ficticio2.x@teste.invalid'),
  ('5a000000-0000-4000-8000-000000000005'::uuid, 'ficticio3.x@teste.invalid'),
  ('5a000000-0000-4000-8000-000000000006'::uuid, 'ficticio4.x@teste.invalid')
) as x(id, email);

create temp table tmp_v (nome text primary key, valor text);
grant all on tmp_v to authenticated, service_role;
create temp table tmp_claim (id bigint, to_email text, kind text, subject text, body_text text,
  link text, merged_count int, unsubscribe_token text, lab_nome text, lab_logo_path text);
grant all on tmp_claim to service_role;

-- ============================================================================
-- Criar
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select public._sandbox_begin('00000000-0000-0000-0000-000000000004', 7, 'America/Belem') $$,
  '42501', null, 'T-MT-01: o app não cria laboratório de teste direto (só a função, com o service role)');
select is(public.my_sandbox(), null, 'T-MT-02: sem teste, my_sandbox volta vazio');
select pg_temp.sair();

set local role service_role;
insert into tmp_v select 'teste', public._sandbox_begin('00000000-0000-0000-0000-000000000004', 7, 'America/Belem');
select throws_ok($$ select public._sandbox_begin('00000000-0000-0000-0000-000000000004', 7, 'America/Belem') $$,
  '23505', 'Você já tem um laboratório de teste.', 'T-MT-03: um laboratório de teste por pessoa');
insert into tmp_v select 'seed', public._sandbox_seed((select valor from tmp_v where nome = 'teste')::uuid,
  '5a000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000002',
  array['5a000000-0000-4000-8000-000000000003', '5a000000-0000-4000-8000-000000000004',
        '5a000000-0000-4000-8000-000000000005', '5a000000-0000-4000-8000-000000000006']::uuid[])::text;
reset role;

set local role service_role;
select throws_ok($$ select public._sandbox_begin('5a000000-0000-4000-8000-000000000001', 7, 'America/Belem') $$,
  '42501', null, 'T-MT-04: só conta real liga o Modo teste');
reset role;
insert into tmp_v select 'lab', (select valor from tmp_v where nome = 'seed')::jsonb ->> 'lab_id';
insert into tmp_v select 'plano', (select wp.id::text from public.work_plans wp
  where wp.researcher_id = '5a000000-0000-4000-8000-000000000002');

select ok((select is_sandbox and allow_external_ai from public.laboratories
  where id = (select valor from tmp_v where nome = 'lab')::uuid), 'T-MT-05: laboratório de teste, com o assistente ligado');
select is((select count(*) from public.profiles where id::text like '5a000000-%' and is_synthetic), 6::bigint,
  'T-MT-06: as seis contas ficam marcadas como sintéticas');
select is((select full_name from public.profiles where id = '5a000000-0000-4000-8000-000000000001'),
  'Coordenação de teste', 'T-MT-07: nome da Coordenação de teste');
select is((select count(*) from public.umbrella_projects
  where lab_id = (select valor from tmp_v where nome = 'lab')::uuid), 2::bigint, 'T-MT-08: dois projetos');
select is((select status::text from public.work_plans where id = (select valor from tmp_v where nome = 'plano')::uuid),
  'APPROVED', 'T-MT-09: plano da Bolsista de teste homologado');
select is((select count(*) from public.plan_versions where plan_id = (select valor from tmp_v where nome = 'plano')::uuid),
  1::bigint, 'T-MT-10: com a versão homologada');
select ok((select count(distinct level) = 3 from public.schedule_activities
  where plan_id = (select valor from tmp_v where nome = 'plano')::uuid), 'T-MT-11: Gantt com macro, etapas e subetapa');
select is((select count(*) from public.periodic_reports
  where plan_id = (select valor from tmp_v where nome = 'plano')::uuid and status = 'SUBMITTED'), 1::bigint,
  'T-MT-12: um relatório aguardando revisão');
select is((select count(*) from public.periodic_reports
  where plan_id = (select valor from tmp_v where nome = 'plano')::uuid and status = 'NEEDS_ADJUSTMENT'), 1::bigint,
  'T-MT-13: um relatório com ajuste pedido');
select ok((select count(*) >= 8 from public.periodic_reports
  where plan_id = (select valor from tmp_v where nome = 'plano')::uuid and status = 'VALIDATED'),
  'T-MT-14: relatórios validados de cerca de 90 dias');
select is(jsonb_array_length((select valor from tmp_v where nome = 'seed')::jsonb -> 'evidencias'), 3,
  'T-MT-15: três imagens de evidência para a função enviar');
select ok(exists (select 1 from public.report_slots rs
  where rs.plan_id = (select valor from tmp_v where nome = 'plano')::uuid
    and rs.due_date >= (now() at time zone 'America/Belem')::date
    and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)),
  'T-MT-16: o relatório da semana em aberto');
select is((select count(*) from public.scholarships where plan_id = (select valor from tmp_v where nome = 'plano')::uuid
  and status = 'ATIVA'), 1::bigint, 'T-MT-17: bolsa ativa');
select ok((select count(*) = 1 from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
  where up.lab_id = (select valor from tmp_v where nome = 'lab')::uuid and wp.status = 'DRAFT'
    and wp.pending_invite_id is not null), 'T-MT-18: plano em rascunho com convite pessoal');
select ok((select count(*) = 1 from public.memberships m join public.umbrella_projects up on up.id = m.project_id
  where up.lab_id = (select valor from tmp_v where nome = 'lab')::uuid and m.status = 'REMOVED'), 'T-MT-19: uma egressa');
select is((select count(*) from public.tasks where lab_id = (select valor from tmp_v where nome = 'lab')::uuid),
  3::bigint, 'T-MT-20: tarefas no projeto e no laboratório');
select is((select count(*) from public.lab_demands where lab_id = (select valor from tmp_v where nome = 'lab')::uuid),
  2::bigint, 'T-MT-21: duas demandas');
select is((select count(*) from public.agenda_events where lab_id = (select valor from tmp_v where nome = 'lab')::uuid),
  2::bigint, 'T-MT-22: uma reunião passada e uma futura');
select is((select count(*) from public.messages ms join public.conversations c on c.id = ms.conversation_id
  where c.lab_id = (select valor from tmp_v where nome = 'lab')::uuid), 4::bigint, 'T-MT-23: conversa com quatro mensagens');
select ok((select count(*) >= 4 from public.notifications
  where user_id = '5a000000-0000-4000-8000-000000000002' and read_at is null),
  'T-MT-24: a Bolsista de teste tem notificações não lidas (tarefa, demanda, mensagem, relatório)');
select is((select count(*) from public.email_outbox where user_id::text like '5a000000-%'), 0::bigint,
  'T-MT-25: nenhum e-mail sai durante o preenchimento');
select is((select count(*) from public.audit_log where record_id = (select valor from tmp_v where nome = 'plano')::uuid),
  0::bigint, 'T-MT-26: o preenchimento não deixa conteúdo no histórico');

-- ============================================================================
-- Segunda etapa e marcações
-- ============================================================================
select pg_temp.entrar('5a000000-0000-4000-8000-000000000001');
select is(public.session_aal(), 'aal2', 'T-MT-27: conta sintética em sessão do app vale aal2');
select ok(public.is_lab_coordinator((select valor from tmp_v where nome = 'lab')::uuid),
  'T-MT-28: a Coordenação de teste coordena sem a segunda etapa');
select is((public.my_mfa_status() ->> 'required')::boolean, false, 'T-MT-29: a segunda etapa não é obrigatória para ela');
select is((public.my_mfa_status() ->> 'synthetic')::boolean, true, 'T-MT-30: e a tela sabe que é conta de teste');
select is(public.my_sandbox() ->> 'eu_sou', 'coordenacao', 'T-MT-31: my_sandbox diz qual persona');
select throws_ok(format($$ update public.laboratories set is_sandbox = false where id = %L $$,
  (select valor from tmp_v where nome = 'lab')), '42501', null, 'T-MT-32: nem a coordenação desmarca o laboratório de teste');
select pg_temp.sair();

select pg_temp.entrar('5a000000-0000-4000-8000-000000000001', 'aal1', 'cliente-ia');
select is(public.session_aal(), 'aal1', 'T-MT-33: token de assistente de IA segue a regra de antes');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(public.session_aal(), 'aal1', 'T-MT-34: conta real não muda');
select throws_ok($$ update public.profiles set is_synthetic = true where id = '00000000-0000-0000-0000-000000000004' $$,
  '42501', null, 'T-MT-35: ninguém se marca como sintético para fugir da segunda etapa');
select is(public.my_sandbox() ->> 'eu_sou', 'dona', 'T-MT-36: a dona vê o próprio teste');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(public.my_sandbox(), null, 'T-MT-37: outra pessoa não vê o teste');
select pg_temp.sair();

-- As contas de teste podem ir para outros laboratórios (decisão do responsável).
select lives_ok($$ insert into public.memberships (project_id, user_id, role, status)
  values ('20000000-0000-0000-0000-000000000001', '5a000000-0000-4000-8000-000000000002', 'COLLABORATOR', 'ACTIVE') $$,
  'T-MT-38: a Bolsista de teste pode entrar num laboratório real');

-- ============================================================================
-- Prazo
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.set_sandbox_retention(5) $$, '22023', null, 'T-MT-39: prazo só de 3, 7, 15 ou 30 dias');
select lives_ok($$ select public.set_sandbox_retention(30) $$, 'T-MT-40: a dona muda o prazo');
select lives_ok($$ select public.extend_sandbox() $$, 'T-MT-41: "Manter por mais 7 dias"');
select lives_ok($$ select public.extend_sandbox() $$, 'T-MT-42: mais 7');
select lives_ok($$ select public.extend_sandbox() $$, 'T-MT-43: mais 7');
select ok((public.my_sandbox() ->> 'apaga_em')::timestamptz <= (public.my_sandbox() ->> 'prazo_maximo')::timestamptz,
  'T-MT-44: nunca além de 60 dias');
select pg_temp.sair();
select pg_temp.entrar('5a000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.extend_sandbox() $$, '42501', null, 'T-MT-45: a persona não mexe no prazo');
select pg_temp.sair();

-- ============================================================================
-- E-mail
-- ============================================================================
select public._notify('5a000000-0000-4000-8000-000000000002', (select valor from tmp_v where nome = 'lab')::uuid,
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Nova tarefa para você', 'Teste do redirecionamento.', 'MT-1');
select public._notify('5a000000-0000-4000-8000-000000000003', (select valor from tmp_v where nome = 'lab')::uuid,
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Nova tarefa para o fictício', 'Nada sai.', 'MT-2');
-- Pessoa real convidada para o laboratório de teste.
insert into public.memberships (project_id, user_id, role, status)
select up.id, '00000000-0000-0000-0000-000000000005', 'RESEARCHER', 'ACTIVE'
  from public.umbrella_projects up where up.lab_id = (select valor from tmp_v where nome = 'lab')::uuid and up.code = 'TESTE-01';
select public._notify('00000000-0000-0000-0000-000000000005', (select valor from tmp_v where nome = 'lab')::uuid,
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Tarefa no laboratório de teste', 'Para conta real.', 'MT-3');

select is((select count(*) from public.email_outbox where user_id = '5a000000-0000-4000-8000-000000000003'), 0::bigint,
  'T-MT-46: pessoa fictícia não gera e-mail');
set local role service_role;
insert into tmp_claim select * from public.email_claim(50);
reset role;
select is((select to_email from tmp_claim where subject like '%Nova tarefa para você'),
  (select email::text from auth.users where id = '00000000-0000-0000-0000-000000000004'),
  'T-MT-47: o e-mail da Bolsista de teste vai para a dona do teste');
select ok((select subject like '[Teste · como bolsista] %' and body_text like 'Este aviso vem de um ambiente de teste%'
  from tmp_claim where subject like '%Nova tarefa para você'), 'T-MT-48: com o assunto e a linha de teste');
select ok((select subject like '[Teste] %' from tmp_claim where subject like '%Tarefa no laboratório de teste'),
  'T-MT-49: conta real recebe com [Teste] no assunto');

-- ============================================================================
-- Painel da plataforma
-- ============================================================================
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000001') on conflict do nothing;
insert into tmp_v select 'reais', (select count(*) from public.profiles where not is_synthetic)::text;
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2');
select is((public.platform_overview() -> 'totais' ->> 'laboratorios_de_teste')::int, 1,
  'T-MT-50: o painel conta os testes ativos');
select ok(not exists (select 1 from jsonb_array_elements(public.platform_overview() -> 'laboratorios') x
  where x ->> 'id' = (select valor from tmp_v where nome = 'lab')), 'T-MT-51: e não mostra o laboratório de teste');
select is((public.platform_overview() -> 'totais' ->> 'usuarios')::bigint,
  (select valor from tmp_v where nome = 'reais')::bigint, 'T-MT-52: nem conta as contas sintéticas');
select pg_temp.sair();

-- ============================================================================
-- Apagar
-- ============================================================================
insert into storage.objects (bucket_id, name, owner)
values ('evidencias', ((select valor from tmp_v where nome = 'seed')::jsonb -> 'evidencias' ->> 0),
        '5a000000-0000-4000-8000-000000000002');

select throws_ok(format($$ delete from public.plan_versions where plan_id = %L $$, (select valor from tmp_v where nome = 'plano')),
  'P0001', 'plan_versions é imutável', 'T-MT-53: fora da limpeza, a versão homologada continua imutável');

set local role service_role;
insert into tmp_v select 'lista', public._sandbox_purge_list((select valor from tmp_v where nome = 'teste')::uuid)::text;
insert into tmp_v select 'apagado', public._sandbox_purge_db((select valor from tmp_v where nome = 'teste')::uuid)::text;
insert into tmp_v select 'de_novo', public._sandbox_purge_db((select valor from tmp_v where nome = 'teste')::uuid)::text;
reset role;

select is(jsonb_array_length((select valor from tmp_v where nome = 'lista')::jsonb -> 'usuarios'), 6,
  'T-MT-54: a lista traz as seis contas para tirar do Auth');
select ok(exists (select 1 from jsonb_array_elements((select valor from tmp_v where nome = 'lista')::jsonb -> 'arquivos') a
  where a ->> 'bucket' = 'evidencias'), 'T-MT-55: e os arquivos do laboratório no Storage');
select is((select count(*) from public.laboratories where id = (select valor from tmp_v where nome = 'lab')::uuid),
  0::bigint, 'T-MT-56: o laboratório de teste some');
select is((select count(*) from public.work_plans where id = (select valor from tmp_v where nome = 'plano')::uuid),
  0::bigint, 'T-MT-57: com os planos');
select is((select count(*) from public.plan_versions where plan_id = (select valor from tmp_v where nome = 'plano')::uuid),
  0::bigint, 'T-MT-58: e as versões homologadas do teste');
select is((select count(*) from public.periodic_reports where researcher_id = '5a000000-0000-4000-8000-000000000002'),
  0::bigint, 'T-MT-59: e os relatórios');
select is((select count(*) from public.audit_log where record_id = (select valor from tmp_v where nome = 'plano')::uuid),
  0::bigint, 'T-MT-60: o histórico não guarda conteúdo do teste');
select ok(exists (select 1 from public.audit_log where action = 'MODO_TESTE_APAGADO'
  and new_data ? 'relatorios'), 'T-MT-61: só as contagens');
select is((select status from public.sandboxes where id = (select valor from tmp_v where nome = 'teste')::uuid),
  'APAGADO', 'T-MT-62: o teste fica como apagado');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000005'
  and kind = 'MODO_TESTE'), 'T-MT-63: a pessoa real convidada é avisada');
select is((select count(*) from public.memberships where user_id = '00000000-0000-0000-0000-000000000005'
  and project_id = '20000000-0000-0000-0000-000000000001'), 1::bigint,
  'T-MT-64: e continua com o vínculo de fora do teste');
select is((select valor from tmp_v where nome = 'de_novo')::jsonb -> 'usuarios', '[]'::jsonb,
  'T-MT-65: repetir a limpeza não quebra (retoma)');

select * from finish();
rollback;
