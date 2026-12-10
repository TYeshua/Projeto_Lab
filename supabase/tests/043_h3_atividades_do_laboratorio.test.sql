-- Fase 2B — H3: atividades do laboratório (tarefa sem projeto). Quem vê, cria, atribui e edita;
-- responsável pode ser colaborador ou quem não tem plano; nada vaza para outro laboratório.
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

-- Seed: lab A (10..01, coord 01, projeto 20..01: 03 revisor, 04 e 05 pesquisadores);
-- lab B (10..02, coord 02). Aqui: 06 colaboradora (sem plano) no projeto A; 05 orienta 04.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000006', 'authenticated',
   'authenticated', 'colab.h3@lab.local', '', now(), '{}', '{"full_name":"Colaboradora H3"}', now(), now(), '', '', '', '');
insert into public.memberships (project_id, user_id, role, status) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000006', 'COLLABORATOR', 'ACTIVE');
insert into public.mentorships (project_id, mentor_id, mentee_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004');
update public.laboratories set allow_external_ai = true where id = '10000000-0000-0000-0000-000000000001';
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('43000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        'Leitura dirigida', 'METHODOLOGY', 1, 2, 1);

create temp table tmp_v (nome text, valor uuid);
grant select, insert on tmp_v to authenticated;

select ok((select is_nullable = 'NO' from information_schema.columns
  where table_schema = 'public' and table_name = 'tasks' and column_name = 'lab_id'),
  'T-H3-01: toda tarefa tem laboratório');

-- Coordenação: quadro do laboratório e atividade para a colaboradora
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is((select count(*) from public.ensure_lab_task_board('10000000-0000-0000-0000-000000000001')),
  3::bigint, 'T-H3-02: o quadro do laboratório nasce com três colunas');
insert into tmp_v select 'coluna', id from public.task_buckets
  where lab_id = '10000000-0000-0000-0000-000000000001' and project_id is null order by position limit 1;
with x as (
  insert into public.tasks (lab_id, project_id, plan_id, bucket_id, title, due_date)
  values ('10000000-0000-0000-0000-000000000001', null, null,
          (select valor from tmp_v where nome = 'coluna'), 'Organizar o almoxarifado', current_date + 3)
  returning id
)
insert into tmp_v select 'tarefa', id from x;
select lives_ok($$ insert into public.task_assignees (task_id, profile_id)
  select valor, '00000000-0000-0000-0000-000000000006' from tmp_v where nome = 'tarefa' $$,
  'T-H3-03: a coordenação atribui a atividade à colaboradora (sem plano)');
select throws_ok($$ insert into public.task_assignees (task_id, profile_id)
  select valor, '00000000-0000-0000-0000-000000000002' from tmp_v where nome = 'tarefa' $$,
  'P0001', 'O responsável precisa ser membro ativo do laboratório.',
  'T-H3-04: ninguém de fora do laboratório é responsável');
select throws_ok($$ insert into public.tasks (lab_id, project_id, plan_id, bucket_id, title)
  values ('10000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000001',
          (select valor from tmp_v where nome = 'coluna'), 'Plano sem projeto') $$,
  'P0001', 'O plano não pertence a este projeto.', 'T-H3-05: plano exige projeto');
select is((public.my_lab_task_board_permissions('10000000-0000-0000-0000-000000000001') ->> 'organizar')::boolean,
  true, 'T-H3-06: a coordenação organiza as colunas');
select pg_temp.sair();

select ok(exists (select 1 from public.notifications n
  where n.user_id = '00000000-0000-0000-0000-000000000006' and n.kind = 'TAREFA_ATRIBUIDA'
    and n.lab_id = '10000000-0000-0000-0000-000000000001'),
  'T-H3-07: a colaboradora é avisada, com o laboratório certo');

-- Colaboradora: vê, edita a situação (é responsável), não exclui nem cria
select pg_temp.entrar('00000000-0000-0000-0000-000000000006');
select ok(public.can_view_task((select valor from tmp_v where nome = 'tarefa')), 'T-H3-08: a colaboradora vê a atividade');
select lives_ok($$ update public.tasks set status = 'CONCLUIDA' where id = (select valor from tmp_v where nome = 'tarefa') $$,
  'T-H3-09: e conclui a atividade');
select ok(not public.can_manage_task((select valor from tmp_v where nome = 'tarefa')), 'T-H3-10: mas não exclui');
select throws_ok($$ insert into public.tasks (lab_id, bucket_id, title)
  values ('10000000-0000-0000-0000-000000000001', (select valor from tmp_v where nome = 'coluna'), 'Da colaboradora') $$,
  '42501', null, 'T-H3-11: e não cria atividade do laboratório');
select ok((select bool_or(n ->> 'link' like '/lab/10000000-0000-0000-0000-000000000001/atividades?tarefa=%')
  from jsonb_array_elements(to_jsonb(public.my_notifications(10))) n),
  'T-H3-12: o aviso leva ao quadro do laboratório');
select pg_temp.sair();

-- Revisor: vê o quadro do laboratório, não cria
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select ok(public.can_view_board('10000000-0000-0000-0000-000000000001', null, null), 'T-H3-13: o revisor vê o quadro do laboratório');
select ok(not public.can_create_task_in('10000000-0000-0000-0000-000000000001', null, null), 'T-H3-14: e não cria');
select pg_temp.sair();

-- Orientador: cria e atribui só aos orientandos
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select ok(public.can_create_task_in('10000000-0000-0000-0000-000000000001', null, null), 'T-H3-15: o orientador cria atividade');
with x as (
  insert into public.tasks (lab_id, bucket_id, title, due_date)
  values ('10000000-0000-0000-0000-000000000001', (select valor from tmp_v where nome = 'coluna'),
          'Ler o artigo do grupo', current_date + 5)
  returning id
)
insert into tmp_v select 'do-orientador', id from x;
select lives_ok($$ insert into public.task_assignees (task_id, profile_id)
  select valor, '00000000-0000-0000-0000-000000000004' from tmp_v where nome = 'do-orientador' $$,
  'T-H3-16: atribui ao orientando');
select throws_ok($$ insert into public.task_assignees (task_id, profile_id)
  select valor, '00000000-0000-0000-0000-000000000006' from tmp_v where nome = 'do-orientador' $$,
  '42501', 'O orientador atribui atividades só aos próprios orientandos.',
  'T-H3-17: não atribui a quem não orienta');
select is((select count(*) from public.lab_assignable_people('10000000-0000-0000-0000-000000000001')),
  2::bigint, 'T-H3-18: a lista de quem ele pode escolher tem só ele e o orientando');
select pg_temp.sair();

-- Outro laboratório: nada
select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select ok(not public.can_view_task((select valor from tmp_v where nome = 'tarefa')), 'T-H3-19: a coordenação de outro lab não vê');
select is((select count(*) from public.tasks where lab_id = '10000000-0000-0000-0000-000000000001'),
  0::bigint, 'T-H3-20: nem pela tabela');
select throws_ok($$ select public.ensure_lab_task_board('10000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'T-H3-21: nem abre o quadro');
select pg_temp.sair();

-- Agenda, feed ICS e assistente: a atividade com prazo aparece para o responsável
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select ok((select bool_or(i::text like '%Ler o artigo do grupo%' and i::text like '%/atividades?tarefa=%')
  from jsonb_array_elements(public.my_agenda_items(current_date, current_date + 30, null, true)) i),
  'T-H3-22: a agenda mostra a atividade do laboratório');
select ok((select bool_or(i::text like '%Ler o artigo do grupo%')
  from jsonb_array_elements(public.ai_my_pending('abertas', null) -> 'itens') i),
  'T-H3-23: o assistente lista a atividade nas pendências');
select pg_temp.sair();

-- Tarefa de projeto continua igual e ganha o laboratório do projeto
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.ensure_task_board('20000000-0000-0000-0000-000000000001', null) $$,
  'T-H3-24: o quadro do projeto continua abrindo');
with x as (
  insert into public.tasks (project_id, bucket_id, title)
  values ('20000000-0000-0000-0000-000000000001',
          (select id from public.task_buckets where project_id = '20000000-0000-0000-0000-000000000001'
             and plan_id is null order by position limit 1), 'Tarefa do projeto')
  returning id
)
insert into tmp_v select 'do-projeto', id from x;
select pg_temp.sair();
select is((select lab_id from public.tasks where id = (select valor from tmp_v where nome = 'do-projeto')),
  '10000000-0000-0000-0000-000000000001'::uuid, 'T-H3-25: a tarefa do projeto herda o laboratório');

-- Concluir não é entrega: atividade do laboratório não se liga ao cronograma
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into public.tasks (lab_id, bucket_id, title, activity_id)
  select '10000000-0000-0000-0000-000000000001', (select valor from tmp_v where nome = 'coluna'),
         'Ligada ao cronograma', '43000000-0000-0000-0000-0000000000a1'::uuid $$,
  null, null, 'T-H3-26: atividade do laboratório não se liga a atividade de plano');
select pg_temp.sair();

select * from finish();
rollback;
