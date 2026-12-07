-- Fase 2A — IA-1: feed de calendário (ICS) e tarefas na agenda.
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

-- Seed: lab 10..01 (coordenação 01), projeto 20..01 com 03 (revisor), 04 e 05; plano 40..01 de 04.
update public.work_plans
   set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31'
 where id = '40000000-0000-0000-0000-000000000001';
insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('30000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000001',
        '2026-10-05', '2026-10-11', '2026-10-10');

create temp table tmp_col (id uuid);
grant select, insert on tmp_col to authenticated;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_col select id from public.ensure_task_board('20000000-0000-0000-0000-000000000001',
                                                             '40000000-0000-0000-0000-000000000001') limit 1;
insert into public.tasks (id, project_id, plan_id, bucket_id, title, due_date) values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', (select id from tmp_col), 'Pedir reagentes', '2026-10-08'),
  ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001', (select id from tmp_col), 'Sem responsável', '2026-10-08');
insert into public.task_assignees (task_id, profile_id)
values ('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000004');
select pg_temp.sair();

-- ============================================================================
-- T-CX-A01..A03: tabelas e funções internas fechadas
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select * from public.calendar_feed_tokens $$,
  '42501', null,
  'T-CX-A01: authenticated não lê calendar_feed_tokens'
);
select throws_ok(
  $$ select public._agenda_items_for('00000000-0000-0000-0000-000000000004', '2026-10-01', '2026-10-31') $$,
  '42501', null,
  'T-CX-A03: _agenda_items_for não é executável por authenticated'
);
select throws_ok(
  $$ select public._calendar_feed_resolve('00') $$,
  '42501', null,
  'T-CX-A03b: _calendar_feed_resolve não é executável por authenticated'
);
select pg_temp.sair();

-- ============================================================================
-- Tarefas na agenda (com prazo, atribuídas à pessoa, não concluídas)
-- ============================================================================
create temp table tmp_agenda (dados jsonb);
grant select, insert on tmp_agenda to authenticated;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_agenda select public.my_agenda_items('2026-10-01', '2026-10-31');
select pg_temp.sair();
select is(
  (select array_agg(i ->> 'title' order by i ->> 'title') from tmp_agenda, jsonb_array_elements(dados) i
    where i ->> 'item_type' = 'TASK'),
  array['Pedir reagentes'],
  'T-CX-IA1a: a tarefa atribuída com prazo entra na agenda (a sem responsável, não)'
);
select ok(
  (select bool_and(i ? 'updated_at' and i ? 'cancelled') from tmp_agenda, jsonb_array_elements(dados) i),
  'T-CX-IA1b: cada item traz updated_at e cancelled (para o SEQUENCE e o STATUS do ICS)'
);
update public.tasks set status = 'CONCLUIDA' where id = '30000000-0000-0000-0000-0000000000a1';
delete from tmp_agenda;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_agenda select public.my_agenda_items('2026-10-01', '2026-10-31');
select pg_temp.sair();
select is(
  (select count(*)::int from tmp_agenda, jsonb_array_elements(dados) i where i ->> 'item_type' = 'TASK'),
  0,
  'T-CX-IA1c: tarefa concluída sai da agenda'
);

-- ============================================================================
-- T-CX-A04: trocar o link invalida o anterior; só o hash é guardado
-- ============================================================================
create temp table tmp_token (n int, token text);
grant select, insert on tmp_token to authenticated, service_role;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_token select 1, public.rotate_my_calendar_feed();
select ok((public.my_calendar_feed() ->> 'ativo')::boolean, 'T-CX-A04a: link ativo');
insert into tmp_token select 2, public.rotate_my_calendar_feed();
select pg_temp.sair();

select is(
  (select count(*)::int from public.calendar_feed_tokens
    where token_hash in (select encode(extensions.digest(token, 'sha256'), 'hex') from tmp_token)),
  1,
  'T-CX-A04b: só o hash do token atual fica guardado'
);
select ok(
  not exists (select 1 from public.calendar_feed_tokens f join tmp_token t on f.token_hash = t.token),
  'T-CX-A04c: o token em claro nunca é guardado'
);

set local role service_role;
select is(
  public._calendar_feed_resolve((select encode(extensions.digest(token, 'sha256'), 'hex') from tmp_token where n = 1)),
  null,
  'T-CX-A04d: o token anterior deixa de funcionar'
);
select is(
  public._calendar_feed_resolve((select encode(extensions.digest(token, 'sha256'), 'hex') from tmp_token where n = 2)) ->> 'user_id',
  '00000000-0000-0000-0000-000000000004',
  'T-CX-A04e: o token atual resolve a pessoa'
);

-- Paridade de regras: o feed é a mesma agenda que a pessoa vê no app (com os cancelados).
update public.tasks set status = 'EM_ANDAMENTO' where id = '30000000-0000-0000-0000-0000000000a1';
create temp table tmp_feed as
  select public._agenda_items_for('00000000-0000-0000-0000-000000000004', '2026-10-01', '2026-10-31') as dados;
reset role;
delete from tmp_agenda;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1');
insert into tmp_agenda select public.my_agenda_items('2026-10-01', '2026-10-31', null, true);
select pg_temp.sair();
select is(
  (select dados from tmp_feed),
  (select dados from tmp_agenda),
  'T-CX-IA1d: o feed devolve exatamente a agenda da pessoa (mesmas regras)'
);
select ok(
  (select count(*) > 0 from tmp_feed, jsonb_array_elements(dados) i where i ->> 'item_type' in ('TASK', 'REPORT_SLOT')),
  'T-CX-IA1e: com prazo de relatório e tarefa'
);
select is(
  current_setting('request.jwt.claims', true),
  '',
  'T-CX-IA1f: _agenda_items_for devolve a sessão como estava'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok($$ select public.revoke_my_calendar_feed() $$, 'T-CX-A04f: revogar o link');
select ok(not (public.my_calendar_feed() ->> 'ativo')::boolean, 'T-CX-A04g: e ele some');
select pg_temp.sair();

select * from finish();
rollback;
