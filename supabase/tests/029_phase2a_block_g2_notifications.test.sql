-- Fase 2A — Bloco G2: notificações automáticas.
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

create function pg_temp.avisos(p_user uuid, p_kind text) returns integer language sql as $$
  select count(*)::int from public.notifications where user_id = p_user and kind::text = p_kind;
$$;

-- Seed: lab 10..01 (coordenação 01, fuso padrão), projeto 20..01 com 03 (revisor), 04 e 05
-- (pesquisadores); plano 40..01 de 04. Lab 10..02 (coordenação 02).
-- Referência: 05/10/2026, 12:00 em Belém. 05 é co-encarregado do plano.
update public.work_plans
   set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31'
 where id = '40000000-0000-0000-0000-000000000001';
insert into public.work_plan_members (plan_id, user_id, added_by)
values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005',
        '00000000-0000-0000-0000-000000000001');
insert into public.report_slots (id, plan_id, period_start, period_end, due_date) values
  -- vence amanhã, sem envio
  ('29000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000001', '2026-09-28', '2026-10-04', '2026-10-06'),
  -- venceu há 3 dias, sem envio
  ('29000000-0000-0000-0000-000000000052', '40000000-0000-0000-0000-000000000001', '2026-09-21', '2026-09-27', '2026-10-02'),
  -- venceu, com envio aguardando revisão há 4 dias
  ('29000000-0000-0000-0000-000000000053', '40000000-0000-0000-0000-000000000001', '2026-09-14', '2026-09-20', '2026-09-26');
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status, submitted_at)
values ('29000000-0000-0000-0000-0000000000e1', '29000000-0000-0000-0000-000000000053',
        '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
        'Rodei os ensaios.', 'SUBMITTED', '2026-10-01 10:00-03');
-- Bolsa ativa que termina em 45 dias, com valor (o valor nunca aparece no aviso).
insert into public.scholarships (id, plan_id, profile_id, agency, modality, start_date, end_date)
values ('29000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000004', 'CNPQ', 'IC_PIBIC', '2025-11-20', '2026-11-19');
insert into public.scholarship_values (scholarship_id, monthly_amount_cents)
values ('29000000-0000-0000-0000-0000000000b1', 70000);

-- ============================================================================
-- T-DB-2A-G2a: o gerador é idempotente e manda cada aviso a quem deve
-- ============================================================================
select cmp_ok(
  public.generate_notifications('2026-10-05 12:00-03'),
  '>',
  0,
  'T-DB-2A-G2a: a primeira geração cria avisos'
);
select is(
  public.generate_notifications('2026-10-05 12:00-03'),
  0,
  'T-DB-2A-G2b: a segunda geração no mesmo dia não duplica nada'
);
select is(
  public.generate_notifications('2026-10-05 18:00-03'),
  0,
  'T-DB-2A-G2c: nem mais tarde no mesmo dia'
);

select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000004', 'RELATORIO_VENCENDO') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'RELATORIO_VENCENDO') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000001', 'RELATORIO_VENCENDO') = 0,
  'T-DB-2A-G2d: relatório vencendo vai ao dono e ao co-encarregado, não à coordenação'
);
select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000004', 'RELATORIO_ATRASADO') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'RELATORIO_ATRASADO') = 1,
  'T-DB-2A-G2e: relatório atrasado vai aos encarregados'
);
select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000001', 'REVISAO_PENDENTE') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000003', 'REVISAO_PENDENTE') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000004', 'REVISAO_PENDENTE') = 0
  and pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'REVISAO_PENDENTE') = 0,
  'T-DB-2A-G2f: revisão pendente há mais de 72 h vai a quem supervisiona, nunca aos encarregados'
);
select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000004', 'BOLSA_VENCENDO') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000001', 'BOLSA_VENCENDO') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000003', 'BOLSA_VENCENDO') = 0
  and pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'BOLSA_VENCENDO') = 0,
  'T-DB-2A-G2g: bolsa vencendo só para quem vê a bolsa (bolsista e coordenação; revisor e co-encarregado não)'
);
select is(
  (select count(*)::int from public.notifications
    where kind = 'BOLSA_VENCENDO' and (title || coalesce(body, '')) ~ '(R\$|700|70000|reais)'),
  0,
  'T-DB-2A-G2h: o aviso de bolsa não traz valor'
);
-- Quinze dias depois, a bolsa entra na faixa de 30 dias: um aviso novo por pessoa.
select public.generate_notifications('2026-10-25 12:00-03');
select is(
  pg_temp.avisos('00000000-0000-0000-0000-000000000004', 'BOLSA_VENCENDO'),
  2,
  'T-DB-2A-G2i: cada faixa (90, 60, 30 dias) avisa uma vez'
);

-- ============================================================================
-- T-DB-2A-G2j: só o servidor gera; cada pessoa lê e marca só as suas
-- ============================================================================
create temp table tmp_esperado as
  select count(*)::int as n from public.notifications
  where user_id = '00000000-0000-0000-0000-000000000004';
grant select on tmp_esperado to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.generate_notifications() $$,
  '42501',
  null,
  'T-DB-2A-G2j: usuário não chama o gerador'
);
select throws_ok(
  $$ select * from public.notifications $$,
  '42501',
  null,
  'T-DB-2A-G2k: a tabela não é lida diretamente'
);
select is(
  jsonb_array_length(public.my_notifications()),
  (select n from tmp_esperado),
  'T-DB-2A-G2l: my_notifications devolve só as da própria pessoa'
);
select ok(
  (select bool_and(n ->> 'link' like '/planos/%') from jsonb_array_elements(public.my_notifications()) n),
  'T-DB-2A-G2m: cada aviso traz o link para abrir'
);
select pg_temp.sair();

create temp table tmp_alheia as
  select id from public.notifications where user_id = '00000000-0000-0000-0000-000000000004' limit 1;
grant select on tmp_alheia to authenticated;
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  format($$ select public.mark_notification_read(%L) $$, (select id from tmp_alheia)),
  '42501',
  'Notificação não encontrada.',
  'T-DB-2A-G2n: ninguém marca a notificação de outra pessoa'
);
select cmp_ok(public.mark_all_notifications_read(), '>', 0, 'T-DB-2A-G2o: marcar todas como lidas');
select is(public.my_unread_notifications_count(), 0, 'T-DB-2A-G2p: e o contador zera');
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-G2q: eventos imediatos (plano devolvido, tarefa atribuída, menção)
-- ============================================================================
update public.work_plans set status = 'SUBMITTED' where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.request_plan_revision('40000000-0000-0000-0000-000000000001', 'Ajuste o cronograma.');
select pg_temp.sair();
select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000004', 'PLANO_DEVOLVIDO') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'PLANO_DEVOLVIDO') = 1,
  'T-DB-2A-G2q: plano devolvido avisa os encarregados'
);

create temp table tmp_col (id uuid);
grant select, insert on tmp_col to authenticated;
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_col select id from public.ensure_task_board('20000000-0000-0000-0000-000000000001', null) limit 1;
insert into public.tasks (id, project_id, bucket_id, title)
values ('29000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001',
        (select id from tmp_col limit 1), 'Agendar o microscópio');
insert into public.task_assignees (task_id, profile_id) values
  ('29000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000005'),
  ('29000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000001');
select pg_temp.sair();
select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'TAREFA_ATRIBUIDA') = 1
  and pg_temp.avisos('00000000-0000-0000-0000-000000000001', 'TAREFA_ATRIBUIDA') = 0,
  'T-DB-2A-G2r: tarefa atribuída avisa a pessoa, não quem se atribuiu'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ select public.comment_task('29000000-0000-0000-0000-0000000000a1', '@Pesquisador confira o horário.',
       array['00000000-0000-0000-0000-000000000005']::uuid[]) $$,
  'T-DB-2A-G2s: comentar mencionando quem acompanha a tarefa'
);
select throws_ok(
  $$ select public.comment_task('29000000-0000-0000-0000-0000000000a1', 'Oi.',
       array['00000000-0000-0000-0000-000000000002']::uuid[]) $$,
  'P0001',
  'Uma das pessoas mencionadas não acompanha esta tarefa.',
  'T-DB-2A-G2t: não menciona quem é de outro laboratório'
);
select pg_temp.sair();
select ok(
  pg_temp.avisos('00000000-0000-0000-0000-000000000005', 'MENCAO') = 1
  and (select count(*) from public.task_comment_mentions) = 1,
  'T-DB-2A-G2u: a menção fica numa tabela e avisa a pessoa'
);
select is(
  (select count(*)::int from public.task_comments where body like '%@Pesquisador%'),
  1,
  'T-DB-2A-G2v: o comentário guarda o texto como foi escrito'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select ok(
  (select bool_or(n ->> 'link' like '/lab/%/tarefas?tarefa=29000000-0000-0000-0000-0000000000a1')
     from jsonb_array_elements(public.my_notifications()) n),
  'T-DB-2A-G2w: aviso de tarefa leva ao quadro, com a tarefa aberta'
);
select pg_temp.sair();

-- O contador soma notificações e avisos do mural ainda sem ciência.
create temp table tmp_aviso (id uuid);
grant select, insert on tmp_aviso to authenticated;
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select public.mark_all_notifications_read();
select is(public.my_unread_notifications_count(), 0, 'T-DB-2A-G2x: tudo lido');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_aviso select public.create_lab_announcement(
  '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  'Seminário na sexta', 'Auditório 2.', 'IMPORTANT', null,
  array['00000000-0000-0000-0000-000000000005']::uuid[]);
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(public.my_unread_notifications_count(), 1, 'T-DB-2A-G2y: aviso do mural entra no contador');
select public.mark_announcement_read((select id from tmp_aviso));
select is(public.my_unread_notifications_count(), 0, 'T-DB-2A-G2z: e sai ao dar ciência');
select pg_temp.sair();

select * from finish();
rollback;
