-- Fase 2B — H1.1 e H1.2: a coordenação cria, edita, homologa, transfere e muda o status de
-- planos do laboratório; ninguém mais ganha poder; a coordenação de outro laboratório não age.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2', p_client text default null)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal, 'client_id', p_client,
    'session_id', 'sessao-' || p_user))::text, true);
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

-- Seed: 01 coordena o lab A (projeto 20..01); 02 coordena o lab B; 03 revisor; 04 e 05
-- pesquisadores do projeto A. Plano 40..01 é de 04 (rascunho); 40..02 é de 05.
create temp table tmp_v (nome text, valor jsonb);
grant select, insert on tmp_v to authenticated;

-- Plano 40..02 homologado, com relatório num prazo passado
update public.work_plans set status = 'SUBMITTED' where id = '40000000-0000-0000-0000-000000000002';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.approve_plan('40000000-0000-0000-0000-000000000002', 'MONTHLY', null, 10::smallint, false) $$,
  'prep: plano de 05 homologado');
select pg_temp.sair();

-- ============================================================================
-- H1.2: edição do conteúdo
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select ok(public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'),
  'T-H1-01: a coordenação edita plano homologado');
select ok(public.can_edit_plan_content('40000000-0000-0000-0000-000000000001'),
  'T-H1-02: e plano em rascunho de outra pessoa');
select lives_ok($$ update public.work_plans set summary = 'Resumo revisto pela coordenação, com o foco novo.'
                    where id = '40000000-0000-0000-0000-000000000002' $$,
  'T-H1-03: a coordenação altera o conteúdo do plano homologado');
select is((public.my_plan_permissions('40000000-0000-0000-0000-000000000002') ->> 'changes_pending')::boolean, true,
  'T-H1-04: a alteração fica pendente até ser registrada');
select throws_ok($$ update public.work_plans set status = 'COMPLETED' where id = '40000000-0000-0000-0000-000000000002' $$,
  'P0001', null, 'T-H1-05: status nunca por update direto, nem pela coordenação');
select throws_ok($$ update public.work_plans set researcher_id = '00000000-0000-0000-0000-000000000004'
                     where id = '40000000-0000-0000-0000-000000000002' $$,
  'P0001', 'O responsável pelo plano só muda por transferência, feita pela coordenação.',
  'T-H1-06: responsável só por transferência');
select pg_temp.sair();

-- Bolsista não edita o próprio plano homologado; revisor e orientador não editam
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select ok(not public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'),
  'T-H1-07: o bolsista continua sem editar o plano homologado');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select ok(not public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'),
  'T-H1-08: o revisor não edita');
select pg_temp.sair();

-- Coordenação de outro laboratório, sem aal2 ou pelo assistente de IA: nada
select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select ok(not public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'),
  'T-H1-09: coordenação de outro laboratório não edita');
select throws_ok($$ select public.coordinator_publish_plan_changes('40000000-0000-0000-0000-000000000002', 'Tentativa de fora do laboratório.') $$,
  '42501', null, 'T-H1-10: nem registra alteração (42501)');
select throws_ok($$ select public.transfer_plan('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000004', 'Tentativa de fora do laboratório.') $$,
  '42501', null, 'T-H1-11: nem transfere (42501)');
select throws_ok($$ select public.coordinator_create_plan('20000000-0000-0000-0000-000000000001', 'Plano de fora') $$,
  '42501', null, 'T-H1-12: nem cria plano no projeto alheio (42501)');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select ok(not public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'),
  'T-H1-13: coordenação sem aal2 (nem aparelho confiável) não edita');
select throws_ok($$ select public.coordinator_publish_plan_changes('40000000-0000-0000-0000-000000000002', 'Sem a verificação em duas etapas.') $$,
  '42501', null, 'T-H1-14: nem registra');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'claude');
select ok(not public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'),
  'T-H1-15: o assistente de IA não ganha a edição da coordenação');
select throws_ok($$ select public.coordinator_create_plan('20000000-0000-0000-0000-000000000001', 'Plano pela IA') $$,
  '42501', null, 'T-H1-16: nem cria plano');
select pg_temp.sair();

-- Vice tem os mesmos poderes
update public.laboratories set vice_coordinator_id = '00000000-0000-0000-0000-000000000003'
 where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select ok(public.can_edit_plan_content('40000000-0000-0000-0000-000000000002'), 'T-H1-17: o vice edita');
select pg_temp.sair();
update public.laboratories set vice_coordinator_id = null
 where id = '10000000-0000-0000-0000-000000000001';

-- ============================================================================
-- Registrar a alteração: versão, ciência, aviso e prazos
-- ============================================================================
insert into tmp_v select 'futuros_antes', to_jsonb((select count(*) from public.report_slots
  where plan_id = '40000000-0000-0000-0000-000000000002'
    and due_date >= (now() at time zone 'America/Belem')::date));
insert into public.periodic_reports (slot_id, plan_id, researcher_id, did_text)
select rs.id, rs.plan_id, '00000000-0000-0000-0000-000000000005', 'Relatório já enviado no primeiro mês.'
  from public.report_slots rs
 where rs.plan_id = '40000000-0000-0000-0000-000000000002' order by rs.period_start limit 1;

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.coordinator_publish_plan_changes('40000000-0000-0000-0000-000000000002', 'curto') $$,
  'P0001', 'Explique a alteração em pelo menos 10 caracteres.', 'T-H1-18: motivo obrigatório');
insert into tmp_v select 'regras', public.coordinator_set_report_rules('40000000-0000-0000-0000-000000000002',
  'WEEKLY', 2::smallint, null, true, 'Relatórios semanais a partir de agora, com imagem.');
select pg_temp.sair();

select is((select (valor ->> 'version_number')::int from tmp_v where nome = 'regras'), 2,
  'T-H1-19: a alteração vira a versão 2');
select is((select coordinator_changes_pending_at from public.work_plans where id = '40000000-0000-0000-0000-000000000002'),
  null, 'T-H1-20: nada mais pendente');
select is((select count(*) from public.periodic_reports where plan_id = '40000000-0000-0000-0000-000000000002'),
  1::bigint, 'T-H1-21: o relatório enviado continua lá');
select ok((select count(*) from public.report_slots rs
            where rs.plan_id = '40000000-0000-0000-0000-000000000002'
              and rs.due_date >= (now() at time zone 'America/Belem')::date)
          > 3 * (select (valor #>> '{}')::int from tmp_v where nome = 'futuros_antes'),
  'T-H1-22: os prazos futuros seguem a regra nova (semanal: bem mais que os mensais)');
select ok(not exists (select 1 from public.report_slots a join public.report_slots b
            on a.plan_id = b.plan_id and a.id <> b.id
           and a.period_start <= b.period_end and b.period_start <= a.period_end
          where a.plan_id = '40000000-0000-0000-0000-000000000002'),
  'T-H1-23: nenhum prazo novo se sobrepõe a outro (os mensais futuros sem relatório saíram)');
select ok(exists (select 1 from public.plan_acknowledgements a
  where a.plan_id = '40000000-0000-0000-0000-000000000002' and a.version_number = 2
    and a.user_id = '00000000-0000-0000-0000-000000000005' and a.acknowledged_at is null),
  'T-H1-24: o bolsista recebe o pedido de ciência');
select ok(exists (select 1 from public.notifications n
  where n.user_id = '00000000-0000-0000-0000-000000000005' and n.kind = 'PLANO_ALTERADO_PELA_COORDENACAO'),
  'T-H1-25: e o aviso');
select ok(exists (select 1 from public.audit_log where action = 'PLANO_ALTERADO_PELA_COORDENACAO'
  and record_id = '40000000-0000-0000-0000-000000000002' and new_data ->> 'motivo' like 'Relatórios semanais%'),
  'T-H1-26: auditoria com o motivo');

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is((select count(*) from public.my_pending_plan_acknowledgements()), 1::bigint,
  'T-H1-27: a ciência aparece para o bolsista');
select is(public.acknowledge_plan_change('40000000-0000-0000-0000-000000000002', 2), true,
  'T-H1-28: o bolsista dá ciência');
select is(public.acknowledge_plan_change('40000000-0000-0000-0000-000000000002', 2), false,
  'T-H1-29: dar ciência de novo não muda nada');
select pg_temp.sair();

-- ============================================================================
-- Status pela coordenação
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_plan_status('40000000-0000-0000-0000-000000000002', 'COMPLETED', 'Bolsista defendeu antes do prazo.') $$,
  'T-H1-30: a coordenação conclui');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.set_plan_status('40000000-0000-0000-0000-000000000002', 'APPROVED', 'Revisor tentando reabrir.') $$,
  'P0001', null, 'T-H1-32: o revisor mantém só as transições de antes (não reabre concluído)');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.set_plan_status('40000000-0000-0000-0000-000000000002', 'APPROVED', 'Conclusão registrada por engano.') $$,
  'T-H1-31: a coordenação reabre um plano concluído');
select pg_temp.sair();

-- ============================================================================
-- H1.1: plano criado pela coordenação para um membro e para quem não tem conta
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.coordinator_create_plan('20000000-0000-0000-0000-000000000001', 'Plano meu', '00000000-0000-0000-0000-000000000001') $$,
  'P0001', null, 'T-H1-33: a coordenação não cria plano em que ela seria a responsável');
select throws_ok($$ select public.coordinator_create_plan('20000000-0000-0000-0000-000000000001', 'Plano do revisor', '00000000-0000-0000-0000-000000000003') $$,
  'P0001', 'A pessoa precisa ser pesquisadora ativa deste projeto.', 'T-H1-34: só para pesquisador ativo');
insert into tmp_v select 'membro', public.coordinator_create_plan('20000000-0000-0000-0000-000000000001',
  'Plano escrito pela coordenação', '00000000-0000-0000-0000-000000000004');
insert into tmp_v select 'convite', public.coordinator_create_plan('20000000-0000-0000-0000-000000000001',
  'Plano para quem ainda não tem conta', null, 'Nova.Pessoa@lab.local', 15);
select pg_temp.sair();

select is((select researcher_id from public.work_plans where id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'membro')),
  '00000000-0000-0000-0000-000000000004'::uuid, 'T-H1-35: plano do membro nasce com o responsável');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'PLANO_ATRIBUIDO'), 'T-H1-36: o membro é avisado');
select ok((select researcher_id is null and pending_invite_id is not null from public.work_plans
  where id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'convite')),
  'T-H1-37: plano do convite aguarda o bolsista');
select ok((select max_uses = 1 and plan_id is not null and invited_email = 'nova.pessoa@lab.local'
  from public.invites where code = (select valor ->> 'invite_code' from tmp_v where nome = 'convite')),
  'T-H1-38: convite pessoal de uso único, com o e-mail');
select throws_ok($$ insert into public.work_plans (project_id, title) values ('20000000-0000-0000-0000-000000000001', 'Sem dono') $$,
  '23514', null, 'T-H1-39: plano sem responsável só com convite pendente');

-- Homologar antes de o bolsista aceitar: sem prazos até lá
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
update public.work_plans
   set title = 'Plano para quem ainda não tem conta', start_date = '2026-09-01', end_date = '2027-08-31',
       summary = 'Resumo do plano criado pela coordenação.',
       introduction = 'Introdução do plano.', justification = 'Justificativa do plano.',
       general_objective = 'Objetivo geral do plano.'
 where id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'convite');
select pg_temp.sair();
select is((select status::text from public.work_plans where id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'convite')),
  'DRAFT', 'prep: plano do convite em rascunho');

-- Aceite do convite pelo novo bolsista (usuário 06)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000006', 'authenticated',
   'authenticated', 'nova.pessoa@lab.local', '', now(), '{}', '{"full_name":"Nova Pessoa"}', now(), now(), '', '', '', '');

select pg_temp.entrar('00000000-0000-0000-0000-000000000006');
insert into tmp_v select 'aceite', public.accept_invite((select valor ->> 'invite_code' from tmp_v where nome = 'convite'));
select pg_temp.sair();
select is((select valor ->> 'status' from tmp_v where nome = 'aceite'), 'ACTIVE',
  'T-H1-40: quem aceita o convite do plano já entra ativo');
select ok((select researcher_id = '00000000-0000-0000-0000-000000000006' and pending_invite_id is null
  from public.work_plans where id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'convite')),
  'T-H1-41: e vira responsável pelo plano');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000001'
  and kind = 'CONVITE_DE_PLANO_ACEITO'), 'T-H1-42: a coordenação é avisada');

-- O convite não serve duas vezes
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000007', 'authenticated',
   'authenticated', 'outra.pessoa@lab.local', '', now(), '{}', '{"full_name":"Outra Pessoa"}', now(), now(), '', '', '', '');
select pg_temp.entrar('00000000-0000-0000-0000-000000000007');
select throws_ok(format($$ select public.accept_invite(%L) $$, (select valor ->> 'invite_code' from tmp_v where nome = 'convite')),
  'P0001', 'Convite inválido ou expirado.', 'T-H1-43: convite do plano é de uso único');
select pg_temp.sair();

-- Quem já tem plano ativo no projeto não aceita sozinho
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v select 'convite2', public.coordinator_create_plan('20000000-0000-0000-0000-000000000001', 'Segundo plano para 04');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(format($$ select public.accept_invite(%L) $$, (select valor ->> 'invite_code' from tmp_v where nome = 'convite2')),
  'P0001', null, 'T-H1-44: com plano ativo no projeto, o convite pede a confirmação da coordenação');
select pg_temp.sair();

-- A coordenação confirma passando o plano (transferência)
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(format($$ select public.transfer_plan(%L, '00000000-0000-0000-0000-000000000001', 'A coordenação assumindo.') $$,
    (select valor ->> 'plan_id' from tmp_v where nome = 'convite2')),
  'P0001', null, 'T-H1-45: a coordenação não vira responsável');
select lives_ok(format($$ select public.transfer_plan(%L, '00000000-0000-0000-0000-000000000004', 'Confirmado com a coordenação: segundo plano.') $$,
    (select valor ->> 'plan_id' from tmp_v where nome = 'convite2')),
  'T-H1-46: a coordenação passa o plano para quem já tem outro');
select pg_temp.sair();
select ok((select researcher_id = '00000000-0000-0000-0000-000000000004' and pending_invite_id is null
  from public.work_plans where id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'convite2')),
  'T-H1-47: plano transferido');
select ok((select expires_at <= now() from public.invites
  where code = (select valor ->> 'invite_code' from tmp_v where nome = 'convite2')),
  'T-H1-48: e o convite pendente deixa de valer');
select ok(exists (select 1 from public.audit_log where action = 'PLANO_TRANSFERIDO'), 'T-H1-49: transferência auditada');

-- "Enviar já homologado": a coordenação homologa o plano que ela escreveu
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(format($$ select public.approve_plan(%L, 'MONTHLY', null, 15::smallint, false) $$,
    (select valor ->> 'plan_id' from tmp_v where nome = 'convite')),
  'P0001', null, 'T-H1-49b: plano incompleto não é homologado nem pela coordenação');
insert into public.plan_objectives (id, plan_id, type, description, position)
select '91b00000-0000-0000-0000-000000000001', (valor ->> 'plan_id')::uuid, 'SPECIFIC_OBJECTIVE', 'Revisar a literatura', 1
  from tmp_v where nome = 'convite';
insert into public.plan_objectives (id, plan_id, type, description, position)
select '91b00000-0000-0000-0000-000000000002', (valor ->> 'plan_id')::uuid, 'EXPECTED_RESULT', 'Protótipo funcional', 2
  from tmp_v where nome = 'convite';
insert into public.methodology_steps (id, plan_id, objective_id, title, position)
select '92b00000-0000-0000-0000-000000000001', (valor ->> 'plan_id')::uuid,
       '91b00000-0000-0000-0000-000000000001', 'Levantamento bibliográfico', 1
  from tmp_v where nome = 'convite';
insert into public.schedule_activities (id, plan_id, step_id, title, category, start_month, end_month, position)
select '93b00000-0000-0000-0000-000000000001', (valor ->> 'plan_id')::uuid,
       '92b00000-0000-0000-0000-000000000001', 'Leitura dirigida', 'METHODOLOGY', 1, 3, 1
  from tmp_v where nome = 'convite';
select lives_ok(format($$ select public.approve_plan(%L, 'MONTHLY', null, 15::smallint, false) $$,
    (select valor ->> 'plan_id' from tmp_v where nome = 'convite')),
  'T-H1-50: a coordenação homologa direto do rascunho');
select pg_temp.sair();
select ok((select count(*) > 0 from public.report_slots
  where plan_id = (select (valor ->> 'plan_id')::uuid from tmp_v where nome = 'convite')),
  'T-H1-51: com responsável, os prazos nascem na homologação');
select ok(exists (select 1 from public.audit_log where action = 'HOMOLOGADO_PELA_COORDENACAO'),
  'T-H1-52: homologação pela coordenação fica registrada');

-- O bolsista continua sem homologar e sem enviar já homologado
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'MONTHLY', null, 10::smallint, false) $$,
  '42501', null, 'T-H1-53: ninguém aprova o próprio plano (bolsista)');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'MONTHLY', null, 10::smallint, false) $$,
  'P0001', 'Só é possível homologar um plano enviado para homologação.',
  'T-H1-54: o revisor não homologa rascunho (só a coordenação)');
select pg_temp.sair();

-- A coordenação, quando é responsável por um plano, é tratada como bolsista nele
update public.work_plans set researcher_id = '00000000-0000-0000-0000-000000000001'
 where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select ok(not public.coordinates_plan('40000000-0000-0000-0000-000000000001'),
  'T-H1-55: no próprio plano, a coordenação não tem o poder da coordenação');
select throws_ok($$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'MONTHLY', null, 10::smallint, false) $$,
  '42501', null, 'T-H1-56: e não homologa o próprio plano');
select pg_temp.sair();

select * from finish();
rollback;
