-- Fase 1A: máquina de estados do plano, convites, comentários por campo, homologação e duplicação
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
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

-- ----------------------------------------------------------------------------
-- Preparação (postgres): plano de A1 completo; dois usuários novos (U7, U8)
-- ----------------------------------------------------------------------------
update public.work_plans
   set summary = 'Resumo do plano de A1.',
       general_objective = 'Desenvolver um analisador de grafos.'
 where id = '40000000-0000-0000-0000-000000000001';

insert into public.plan_objectives (id, plan_id, type, description, position) values
  ('91000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'SPECIFIC_OBJECTIVE', 'Revisar a literatura', 1),
  ('91000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'EXPECTED_RESULT', 'Protótipo funcional', 2);

insert into public.methodology_steps (id, plan_id, objective_id, title, position) values
  ('92000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '91000000-0000-0000-0000-000000000001', 'Levantamento bibliográfico', 1);

insert into public.schedule_activities (id, plan_id, step_id, title, category, start_month, end_month, position) values
  ('93000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '92000000-0000-0000-0000-000000000001', 'Leitura dirigida', 'METHODOLOGY', 1, 3, 1);

insert into public.plan_references (plan_id, citation, position) values
  ('40000000-0000-0000-0000-000000000001', 'AUTOR, A. Grafos. 2020.', 1);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000007', 'authenticated',
   'authenticated', 'novo.u7@lab.local', '', now(), '{}', '{"full_name":"Usuária Sete"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000008', 'authenticated',
   'authenticated', 'novo.u8@lab.local', '', now(), '{}', '{"full_name":"Usuário Oito"}', now(), now(), '', '', '', '');

-- Prazos semanais válidos de 2026-09-01 a 2027-08-31, corte na sexta (mesma regra do engine)
create temp table slots_ok as
select jsonb_agg(jsonb_build_object(
  'period_start', greatest(mon, date '2026-09-01'),
  'period_end', least(mon + 6, date '2027-08-31'),
  'due_date', case
    when mon + 4 between greatest(mon, date '2026-09-01') and least(mon + 6, date '2027-08-31') then mon + 4
    else least(mon + 6, date '2027-08-31') end
) order by mon) as s
from (select d::date as mon from generate_series(date '2026-08-31', date '2027-08-31', interval '7 day') d) w;
grant select on slots_ok to authenticated;

-- ============================================================================
-- T-DB-1A-01: troca direta de status falha
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select throws_ok(
  $$ update public.work_plans set status = 'SUBMITTED' where id = '40000000-0000-0000-0000-000000000001' $$,
  'P0001',
  'O status do plano só muda pelas ações do sistema (enviar, pedir ajustes, aprovar).',
  'T-DB-1A-01a: dono não muda o status do plano diretamente'
);

select throws_ok(
  $$ update public.work_plans set report_frequency = 'WEEKLY' where id = '40000000-0000-0000-0000-000000000001' $$,
  'P0001',
  'A frequência dos relatórios e o dia de corte são definidos pelo coordenador na homologação.',
  'T-DB-1A-01b: dono não define a frequência dos relatórios'
);

select lives_ok(
  $$ update public.work_plans set introduction = 'Introdução escrita.' where id = '40000000-0000-0000-0000-000000000001' $$,
  'T-DB-1A-01c: dono continua editando o conteúdo do rascunho'
);

-- ============================================================================
-- T-DB-1A-06: submit_plan valida no servidor
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');

select is(
  (public.submit_plan('40000000-0000-0000-0000-000000000002'))->>'ok',
  'false',
  'T-DB-1A-06a: plano incompleto de A2 não é enviado'
);

select ok(
  (public.submit_plan('40000000-0000-0000-0000-000000000002'))->'erros' @> '[{"aba": 2, "campo": "summary"}]'::jsonb,
  'T-DB-1A-06b: a resposta lista o resumo faltando (aba 2)'
);

select is(
  (select status::text from public.work_plans where id = '40000000-0000-0000-0000-000000000002'),
  'DRAFT',
  'T-DB-1A-06c: plano com erros continua em DRAFT'
);

-- ============================================================================
-- T-DB-1A-03: só as pessoas certas executam cada RPC
-- ============================================================================
select throws_ok(
  $$ select public.submit_plan('40000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'T-DB-1A-03a: A2 não envia o plano de A1'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select is(
  (public.submit_plan('40000000-0000-0000-0000-000000000001'))->>'ok',
  'true',
  'T-DB-1A-06d: plano completo de A1 é enviado'
);

select is(
  (select status::text from public.work_plans where id = '40000000-0000-0000-0000-000000000001'),
  'SUBMITTED',
  'T-DB-1A-02a: DRAFT → SUBMITTED por submit_plan'
);

select throws_ok(
  $$ select public.request_plan_revision('40000000-0000-0000-0000-000000000001', 'Autoajuste') $$,
  '42501', null,
  'T-DB-1A-03b: pesquisador não pede ajustes'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select s from slots_ok)) $$,
  '42501', null,
  'T-DB-1A-03c: colega pesquisador (sem orientação designada) não homologa'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');

-- ============================================================================
-- T-DB-1A-09: comentários por campo
-- ============================================================================
select lives_ok(
  $$ insert into public.field_comments (plan_id, tab, field, author_id, body)
     values ('40000000-0000-0000-0000-000000000001', 2, 'summary', '00000000-0000-0000-0000-000000000003',
             'Detalhe melhor o resumo.') $$,
  'T-DB-1A-09a: revisor comenta em plano SUBMITTED'
);

select throws_ok(
  $$ insert into public.field_comments (plan_id, tab, field, author_id, body)
     values ('40000000-0000-0000-0000-000000000002', 2, 'summary', '00000000-0000-0000-0000-000000000003',
             'Comentário em rascunho') $$,
  '42501', null,
  'T-DB-1A-09b: revisor não comenta em plano DRAFT'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select s from slots_ok)) $$,
  '42501', null,
  'T-DB-1A-03d: coordenador de outro laboratório não homologa'
);

-- ============================================================================
-- T-DB-1A-02: pedir ajustes e reenviar
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.request_plan_revision('40000000-0000-0000-0000-000000000001', 'Ajuste o cronograma.') $$,
  'T-DB-1A-02b: coordenador pede ajustes'
);

select is(
  (select status::text from public.work_plans where id = '40000000-0000-0000-0000-000000000001'),
  'NEEDS_REVISION',
  'T-DB-1A-02c: SUBMITTED → NEEDS_REVISION'
);

select is(
  (select count(*)::int from public.field_comments where plan_id = '40000000-0000-0000-0000-000000000001' and field is null),
  1,
  'T-DB-1A-02d: o pedido de ajustes vira um comentário geral'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

update public.field_comments set resolved = true
 where plan_id = '40000000-0000-0000-0000-000000000001' and field = 'summary';

select is(
  (select resolved_by from public.field_comments
    where plan_id = '40000000-0000-0000-0000-000000000001' and field = 'summary'),
  '00000000-0000-0000-0000-000000000004'::uuid,
  'T-DB-1A-09c: dono marca o comentário como resolvido'
);

select throws_ok(
  $$ update public.field_comments set body = 'Texto trocado'
      where plan_id = '40000000-0000-0000-0000-000000000001' and field = 'summary' $$,
  'P0001', 'Só é possível marcar o comentário como resolvido ou reaberto.',
  'T-DB-1A-09d: dono não altera o texto do comentário'
);

select is(
  (public.submit_plan('40000000-0000-0000-0000-000000000001'))->>'ok',
  'true',
  'T-DB-1A-02e: NEEDS_REVISION → SUBMITTED no reenvio'
);

-- ============================================================================
-- T-DB-1A-07 e 08: homologação valida os prazos e é atômica
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select s - 1 from slots_ok)) $$,
  'P0001', null, 'T-DB-1A-07a: prazos com buraco são recusados'
);

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select jsonb_set(s, '{1,period_start}', '"2026-09-05"') from slots_ok)) $$,
  'P0001', null, 'T-DB-1A-07b: prazos sobrepostos são recusados'
);

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select jsonb_set(s, '{0,period_start}', '"2026-08-31"') from slots_ok)) $$,
  'P0001', 'O primeiro prazo deve começar na data de início do plano.',
  'T-DB-1A-07c: prazos fora da vigência são recusados'
);

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select jsonb_set(s, '{0,due_date}', '"2026-09-20"') from slots_ok)) $$,
  'P0001', 'Prazo 1 vence fora do próprio período.',
  'T-DB-1A-07d: prazo vencendo fora do período é recusado'
);

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'MONTHLY', 4::smallint, null, false,
                                (select s from slots_ok)) $$,
  'P0001', 'Para relatórios mensais, informe apenas o dia do mês (1 a 28).',
  'T-DB-1A-07e: dia de corte incoerente com a frequência é recusado'
);

-- Atomicidade: um prazo já existente com o mesmo início faz a inserção falhar no fim
select pg_temp.sair();
insert into public.report_slots (plan_id, period_start, period_end, due_date)
values ('40000000-0000-0000-0000-000000000001', '2026-09-01', '2026-09-06', '2026-09-04');
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, false,
                                (select s from slots_ok)) $$,
  '23505', null, 'T-DB-1A-08a: falha na gravação dos prazos aborta a homologação'
);

select pg_temp.sair();
select is(
  (select status::text || '/' || (select count(*) from public.plan_versions
                                   where plan_id = '40000000-0000-0000-0000-000000000001')::text
   from public.work_plans where id = '40000000-0000-0000-0000-000000000001'),
  'SUBMITTED/0',
  'T-DB-1A-08b: nada foi gravado (status SUBMITTED, nenhuma versão)'
);
delete from public.report_slots where plan_id = '40000000-0000-0000-0000-000000000001';

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select is(
  (public.approve_plan('40000000-0000-0000-0000-000000000001', 'WEEKLY', 4::smallint, null, true,
                       (select s from slots_ok)))->>'version_number',
  '1',
  'T-DB-1A-07f: homologação válida cria a versão 1'
);

select is(
  (select count(*)::int from public.report_slots where plan_id = '40000000-0000-0000-0000-000000000001'),
  (select jsonb_array_length(s) from slots_ok),
  'T-DB-1A-07g: todos os prazos foram gravados'
);

select is(
  (select status::text || '/' || report_frequency::text || '/' || due_weekday::text || '/' || require_image::text
   from public.work_plans where id = '40000000-0000-0000-0000-000000000001'),
  'APPROVED/WEEKLY/4/true',
  'T-DB-1A-07h: plano aprovado com frequência, corte e exigência de imagem'
);

select is(
  (select snapshot->>'title' from public.plan_versions where plan_id = '40000000-0000-0000-0000-000000000001'),
  'Plano de Trabalho IC — Análise de Grafos',
  'T-DB-1A-07i: a versão guarda o snapshot do plano'
);

-- ============================================================================
-- T-DB-1A-02: transições depois da aprovação
-- ============================================================================
select throws_ok(
  $$ select public.set_plan_status('40000000-0000-0000-0000-000000000001', 'NEEDS_REVISION', 'Voltar') $$,
  'P0001', null, 'T-DB-1A-02f: APPROVED → NEEDS_REVISION é recusado'
);

select throws_ok(
  $$ select public.set_plan_status('40000000-0000-0000-0000-000000000001', 'SUSPENDED', '  ') $$,
  'P0001', 'Informe o motivo da mudança de status.', 'T-DB-1A-02g: mudança sem motivo é recusada'
);

select lives_ok(
  $$ select public.set_plan_status('40000000-0000-0000-0000-000000000001', 'SUSPENDED', 'Licença médica') $$,
  'T-DB-1A-02h: APPROVED → SUSPENDED com motivo'
);

select lives_ok(
  $$ select public.set_plan_status('40000000-0000-0000-0000-000000000001', 'APPROVED', 'Retorno') $$,
  'T-DB-1A-02i: SUSPENDED → APPROVED'
);

select throws_ok(
  $$ select public.approve_plan('40000000-0000-0000-0000-000000000002', 'MONTHLY', null, 10::smallint, false,
                                (select s from slots_ok)) $$,
  'P0001', 'Só é possível homologar um plano enviado para homologação.',
  'T-DB-1A-02j: DRAFT → APPROVED é recusado'
);

-- ============================================================================
-- T-DB-1A-11 e 04: convites
-- ============================================================================
create temp table convite as select null::text as code;
grant select, update on convite to authenticated;

update convite set code = (public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 2)).code;

select ok(
  (select code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{12}$' from convite),
  'T-DB-1A-11a: código de 12 caracteres do alfabeto sem ambiguidade'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 2) $$,
  '42501', null, 'T-DB-1A-11b: pesquisador não gera convite'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000007');

select is(
  (public.accept_invite((select code from convite)))->>'status',
  'PENDING',
  'T-DB-1A-04a: convite válido cria vínculo PENDING'
);

select is(
  (public.accept_invite((select code from convite)))->>'status',
  'PENDING',
  'T-DB-1A-04b: aceitar de novo devolve o mesmo status'
);

select pg_temp.sair();
select is(
  (select uses from public.invites where code = (select code from convite)),
  1,
  'T-DB-1A-04c: a segunda aceitação não gasta outro uso'
);

insert into public.invites (project_id, code, role, expires_at, max_uses, uses, created_by) values
  ('20000000-0000-0000-0000-000000000001', 'ExpiradoAbc234', 'RESEARCHER', now() - interval '1 day', 5, 0,
   '00000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000001', 'EsgotadoAbc234', 'RESEARCHER', now() + interval '5 day', 1, 1,
   '00000000-0000-0000-0000-000000000001');

select pg_temp.entrar('00000000-0000-0000-0000-000000000008');

select throws_ok($$ select public.accept_invite('ExpiradoAbc234') $$, 'P0001', 'Convite inválido ou expirado.',
  'T-DB-1A-04d: convite expirado');
select throws_ok($$ select public.accept_invite('EsgotadoAbc234') $$, 'P0001', 'Convite inválido ou expirado.',
  'T-DB-1A-04e: convite esgotado');
select throws_ok($$ select public.accept_invite('NaoExiste2345') $$, 'P0001', 'Convite inválido ou expirado.',
  'T-DB-1A-04f: convite inexistente (mesma mensagem)');

-- ============================================================================
-- T-DB-1A-05: vínculo PENDING não cria plano; ACTIVE cria
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000007');

select is(
  (select status::text || '/' || project_title from public.my_memberships()),
  'PENDING/Projeto Guarda-Chuva Alfa',
  'T-DB-1A-05a: my_memberships mostra o pedido pendente com o nome do projeto'
);

select throws_ok(
  $$ insert into public.work_plans (project_id, researcher_id, title)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', 'Plano antes da aprovação') $$,
  '42501', null, 'T-DB-1A-05b: pendente não cria plano'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
update public.memberships set status = 'ACTIVE'
 where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-000000000007';

select pg_temp.entrar('00000000-0000-0000-0000-000000000007');
select lives_ok(
  $$ insert into public.work_plans (project_id, researcher_id, title)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', 'Plano depois da aprovação') $$,
  'T-DB-1A-05c: depois de aprovado, cria plano'
);

select throws_ok(
  $$ insert into public.work_plans (project_id, researcher_id, title, report_frequency)
     values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000007', 'Plano com frequência', 'WEEKLY') $$,
  '42501', null, 'T-DB-1A-05d: pesquisador não cria plano já com frequência definida'
);

-- ============================================================================
-- T-DB-1A-10: duplicar plano
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ select public.duplicate_plan('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'T-DB-1A-10a: ninguém copia o plano de outra pessoa'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
create temp table copia as
select public.duplicate_plan('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001') as id;

select is(
  (select status::text || '/' || coalesce(start_date::text, 'sem-data') || '/' || coalesce(report_frequency::text, 'sem-freq')
   from public.work_plans where id = (select id from copia)),
  'DRAFT/sem-data/sem-freq',
  'T-DB-1A-10b: a cópia nasce em DRAFT, sem datas e sem frequência'
);

select is(
  (select array[
     (select count(*) from public.plan_objectives where plan_id = (select id from copia)),
     (select count(*) from public.methodology_steps where plan_id = (select id from copia)),
     (select count(*) from public.schedule_activities where plan_id = (select id from copia)),
     (select count(*) from public.plan_references where plan_id = (select id from copia))
   ]::int[]),
  array[2, 1, 1, 1],
  'T-DB-1A-10c: a cópia tem os mesmos filhos'
);

select ok(
  (select bool_and(
     s.objective_id in (select o.id from public.plan_objectives o where o.plan_id = (select id from copia))
     and exists (select 1 from public.schedule_activities a where a.step_id = s.id and a.plan_id = (select id from copia))
   ) from public.methodology_steps s where s.plan_id = (select id from copia)),
  'T-DB-1A-10d: vínculos internos apontam para os novos objetivos e etapas'
);

select pg_temp.sair();

select * from finish(true);
rollback;
