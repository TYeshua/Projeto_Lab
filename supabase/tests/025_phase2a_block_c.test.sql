-- Fase 2A — Bloco C: tarefas do projeto e do plano.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text,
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

-- Seed: lab 10..01 (coordenação 01), projeto 20..01 com 03 (revisor), 04 e 05 (pesquisadores);
-- plano 40..01 de 04. Lab 10..02 (coordenação 02), projeto 20..02.
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('2c000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        'Revisão da literatura', 'METHODOLOGY', 1, 2, 90);

create temp table tmp_colunas (id uuid, name text);
grant select, insert on tmp_colunas to authenticated;

-- ============================================================================
-- T-DB-2A-C1: o pesquisador organiza o quadro do próprio plano
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_colunas
  select id, name from public.ensure_task_board('20000000-0000-0000-0000-000000000001',
                                                '40000000-0000-0000-0000-000000000001');
select is(
  (select array_agg(name order by name) from tmp_colunas),
  array['A fazer', 'Fazendo', 'Feito'],
  'T-DB-2A-C1a: um quadro novo nasce com três colunas'
);
select lives_ok(
  $$ insert into public.tasks (id, project_id, plan_id, bucket_id, title, activity_id, due_date)
     values ('2c000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
             '40000000-0000-0000-0000-000000000001',
             (select id from tmp_colunas where name = 'A fazer'),
             'Pedir reagentes', '2c000000-0000-0000-0000-0000000000a1', '2026-10-10') $$,
  'T-DB-2A-C1b: cria tarefa no próprio plano, ligada a uma atividade do cronograma'
);
select lives_ok(
  $$ insert into public.task_assignees (task_id, profile_id) values
       ('2c000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004'),
       ('2c000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005') $$,
  'T-DB-2A-C1c: atribui a si e a um colega ativo do projeto'
);
select throws_ok(
  $$ insert into public.task_assignees (task_id, profile_id)
     values ('2c000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002') $$,
  'P0001',
  'O responsável precisa ser membro ativo do projeto.',
  'T-DB-2A-C1d: quem não é do projeto não pode ser responsável'
);
select lives_ok(
  $$ insert into public.tasks (project_id, plan_id, bucket_id, title)
     values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
             (select id from tmp_colunas where name = 'Feito'), 'Criada pela API')
     returning id $$,
  'T-DB-2A-C1f: criar com RETURNING (como a API faz) devolve a linha nova'
);
select throws_ok(
  $$ insert into public.tasks (project_id, plan_id, bucket_id, title)
     values ('20000000-0000-0000-0000-000000000001', null,
             (select id from tmp_colunas where name = 'A fazer'), 'Coluna errada') $$,
  'P0001',
  'A coluna escolhida é de outro quadro.',
  'T-DB-2A-C1e: a coluna precisa ser do mesmo quadro'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-C2: concluir registra quem e quando, e não é entrega
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
update public.tasks set status = 'CONCLUIDA' where id = '2c000000-0000-0000-0000-000000000001';
select pg_temp.sair();
select ok(
  (select completed_at is not null and completed_by = '00000000-0000-0000-0000-000000000004'
     from public.tasks where id = '2c000000-0000-0000-0000-000000000001'),
  'T-DB-2A-C2a: concluir grava quando e quem'
);
select is(
  (select percent_complete::int from public.schedule_activities
    where id = '2c000000-0000-0000-0000-0000000000a1'),
  0,
  'T-DB-2A-C2b: concluir tarefa não mexe no avanço da atividade (só relatório validado conta)'
);
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
update public.tasks set status = 'EM_ANDAMENTO' where id = '2c000000-0000-0000-0000-000000000001';
select pg_temp.sair();
select ok(
  (select completed_at is null and completed_by is null
     from public.tasks where id = '2c000000-0000-0000-0000-000000000001'),
  'T-DB-2A-C2c: reabrir limpa a conclusão'
);

-- ============================================================================
-- T-DB-2A-C3: quem não vê o plano não vê as tarefas; revisor só lê
-- ============================================================================
-- Outra tarefa do plano, sem o colega 05.
insert into public.tasks (id, project_id, plan_id, bucket_id, title, created_by)
values ('2c000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
        '40000000-0000-0000-0000-000000000001', (select id from tmp_colunas where name = 'Fazendo'),
        'Escrever a introdução', '00000000-0000-0000-0000-000000000004');

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(
  (select array_agg(title) from public.tasks where plan_id = '40000000-0000-0000-0000-000000000001'),
  array['Pedir reagentes'],
  'T-DB-2A-C3a: o colega atribuído vê só a tarefa dele no plano de outra pessoa'
);
select is(
  public.can_view_plan('40000000-0000-0000-0000-000000000001'),
  false,
  'T-DB-2A-C3a2: e continua sem ver o plano'
);
select lives_ok(
  $$ insert into public.task_comments (task_id, body)
     values ('2c000000-0000-0000-0000-000000000001', 'Já pedi a cotação.') $$,
  'T-DB-2A-C3a3: e comenta na tarefa atribuída'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from public.tasks where plan_id = '40000000-0000-0000-0000-000000000001'),
  3,
  'T-DB-2A-C3b: o revisor do projeto vê as tarefas do plano'
);
update public.tasks set title = 'Mudado pelo revisor' where id = '2c000000-0000-0000-0000-000000000001';
select throws_ok(
  $$ insert into public.task_comments (task_id, body)
     values ('2c000000-0000-0000-0000-000000000001', 'Comentário do revisor') $$,
  '42501',
  null,
  'T-DB-2A-C3c: o revisor sem orientação não comenta'
);
select pg_temp.sair();
select is(
  (select title from public.tasks where id = '2c000000-0000-0000-0000-000000000001'),
  'Pedir reagentes',
  'T-DB-2A-C3d: o revisor sem orientação não edita'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.tasks),
  0,
  'T-DB-2A-C3e: coordenação de outro laboratório não vê nada'
);
select throws_ok(
  $$ select * from public.ensure_task_board('20000000-0000-0000-0000-000000000001', null) $$,
  '42501',
  'Você não pode ver este quadro.',
  'T-DB-2A-C3f: nem abre o quadro do projeto'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-C4: orientador gerencia as tarefas do orientando; coordenação, tudo
-- ============================================================================
insert into public.mentorships (project_id, mentor_id, mentee_id)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
        '00000000-0000-0000-0000-000000000004');

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
update public.tasks set priority = 'URGENTE' where id = '2c000000-0000-0000-0000-000000000001';
select lives_ok(
  $$ insert into public.task_comments (task_id, body)
     values ('2c000000-0000-0000-0000-000000000001', 'Peça o de grau analítico.') $$,
  'T-DB-2A-C4a: o orientador comenta'
);
select pg_temp.sair();
select is(
  (select priority::text from public.tasks where id = '2c000000-0000-0000-0000-000000000001'),
  'URGENTE',
  'T-DB-2A-C4b: o orientador edita a tarefa do orientando'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_colunas
  select id, name || ' (projeto)' from public.ensure_task_board('20000000-0000-0000-0000-000000000001', null);
select lives_ok(
  $$ insert into public.tasks (id, project_id, bucket_id, title)
     values ('2c000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
             (select id from tmp_colunas where name = 'A fazer (projeto)'), 'Agendar o microscópio') $$,
  'T-DB-2A-C4c: a coordenação cria tarefa no quadro do projeto'
);
insert into public.task_assignees (task_id, profile_id)
values ('2c000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000005');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select is(
  public.can_manage_task('2c000000-0000-0000-0000-000000000002'),
  false,
  'T-DB-2A-C4d: sem a segunda etapa, a coordenação não gerencia'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-C5: responsável edita, mas não exclui nem troca responsáveis
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
update public.tasks set status = 'EM_ANDAMENTO' where id = '2c000000-0000-0000-0000-000000000002';
delete from public.tasks where id = '2c000000-0000-0000-0000-000000000002';
select throws_ok(
  $$ insert into public.task_assignees (task_id, profile_id)
     values ('2c000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000004') $$,
  '42501',
  null,
  'T-DB-2A-C5a: o responsável não troca os responsáveis'
);
select lives_ok(
  $$ insert into public.task_checklist_items (task_id, title)
     values ('2c000000-0000-0000-0000-000000000002', 'Reservar horário') $$,
  'T-DB-2A-C5b: o responsável mexe na lista de verificação'
);
select pg_temp.sair();
select ok(
  (select status = 'EM_ANDAMENTO' from public.tasks where id = '2c000000-0000-0000-0000-000000000002'),
  'T-DB-2A-C5c: o responsável muda a situação, e a tarefa continua lá (não exclui)'
);

-- ============================================================================
-- T-DB-2A-C6: rótulos do laboratório
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ insert into public.lab_task_labels (id, lab_id, name, color)
     values ('2c000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', 'Bancada', 'AZUL') $$,
  'T-DB-2A-C6a: a coordenação cria rótulo do laboratório'
);
select pg_temp.sair();
insert into public.lab_task_labels (id, lab_id, name)
values ('2c000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-000000000002', 'De outro lab');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(
  (select array_agg(name) from public.lab_task_labels),
  array['Bancada'],
  'T-DB-2A-C6b: o pesquisador vê só os rótulos do próprio laboratório'
);
select throws_ok(
  $$ insert into public.lab_task_labels (lab_id, name)
     values ('10000000-0000-0000-0000-000000000001', 'Meu rótulo') $$,
  '42501',
  null,
  'T-DB-2A-C6c: só a coordenação cria rótulos'
);
select lives_ok(
  $$ insert into public.task_label_links (task_id, label_id)
     values ('2c000000-0000-0000-0000-000000000001', '2c000000-0000-0000-0000-0000000000b1') $$,
  'T-DB-2A-C6d: quem edita a tarefa aplica o rótulo'
);
select pg_temp.sair();
select throws_ok(
  $$ insert into public.task_label_links (task_id, label_id)
     values ('2c000000-0000-0000-0000-000000000001', '2c000000-0000-0000-0000-0000000000b2') $$,
  'P0001',
  'O rótulo é de outro laboratório.',
  'T-DB-2A-C6e: rótulo de outro laboratório é recusado'
);

-- ============================================================================
-- T-DB-2A-C7: integridade
-- ============================================================================
insert into public.work_plans (id, project_id, researcher_id, title, status)
values ('2c000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000005', 'Outro plano', 'DRAFT');
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('2c000000-0000-0000-0000-0000000000a2', '2c000000-0000-0000-0000-0000000000d1',
        'Atividade de outro plano', 'METHODOLOGY', 1, 1, 1);
select throws_ok(
  $$ update public.tasks set activity_id = '2c000000-0000-0000-0000-0000000000a2'
      where id = '2c000000-0000-0000-0000-000000000001' $$,
  'P0001',
  'A atividade ligada precisa ser do cronograma do mesmo plano.',
  'T-DB-2A-C7a: só atividade do mesmo plano'
);
select throws_ok(
  $$ update public.tasks set plan_id = null where id = '2c000000-0000-0000-0000-000000000001' $$,
  'P0001',
  'Uma tarefa não muda de projeto nem de plano.',
  'T-DB-2A-C7b: a tarefa não muda de quadro'
);
select throws_ok(
  $$ delete from public.task_buckets where id = (select id from tmp_colunas where name = 'A fazer') $$,
  '23503',
  null,
  'T-DB-2A-C7c: coluna com tarefas não é excluída'
);
select throws_ok(
  $$ update public.tasks set start_date = '2026-11-01', due_date = '2026-10-01'
      where id = '2c000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'T-DB-2A-C7d: início depois do prazo é recusado'
);
select lives_ok(
  $$ delete from public.work_plans where id = '2c000000-0000-0000-0000-0000000000d1' $$,
  'T-DB-2A-C7e: excluir um plano leva junto o quadro dele (cascata)'
);

-- ============================================================================
-- T-DB-2A-C8: anexos no Storage e auditoria
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('tarefas', '2c000000-0000-0000-0000-000000000001/2c000000-0000-0000-0000-0000000000f1.pdf',
             '00000000-0000-0000-0000-000000000004') $$,
  'T-DB-2A-C8a: quem edita a tarefa envia o anexo'
);
select lives_ok(
  $$ insert into public.task_attachments (task_id, storage_path, file_name, mime_type, size_bytes)
     values ('2c000000-0000-0000-0000-000000000001',
             '2c000000-0000-0000-0000-000000000001/2c000000-0000-0000-0000-0000000000f1.pdf',
             'cotacao.pdf', 'application/pdf', 1200) $$,
  'T-DB-2A-C8b: e registra o anexo'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('tarefas', '2c000000-0000-0000-0000-000000000003/2c000000-0000-0000-0000-0000000000f2.pdf',
             '00000000-0000-0000-0000-000000000005') $$,
  '42501',
  null,
  'T-DB-2A-C8c: quem não vê a tarefa não envia anexo'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'tarefas'),
  1,
  'T-DB-2A-C8d: o responsável vê o anexo da tarefa atribuída'
);
select pg_temp.sair();

select is(
  (select count(*)::int from public.audit_log
    where action = 'RESPONSAVEL_ATRIBUIDO' and record_id = '2c000000-0000-0000-0000-000000000001'),
  2,
  'T-DB-2A-C8e: atribuições ficam em audit_log'
);

select * from finish();
rollback;
