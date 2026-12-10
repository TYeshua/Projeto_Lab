-- Fase 2B — H2: uma pessoa em três laboratórios, com papéis diferentes (bolsista com plano no A,
-- colaboradora sem plano no B, coordenadora no C). As permissões de um não vazam para o outro,
-- nem pela IA (ai_*) nem pelo feed ICS.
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

-- Seed: lab A (10..01, coord 01, projeto 20..01), lab B (10..02, coord 02, projeto 20..02).
-- Pessoa 08: bolsista no A (com plano), colaboradora no B, coordenadora do lab C (novo).
-- Lab D (novo, coord 02): a pessoa 08 não participa.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000008', 'authenticated',
   'authenticated', 'tres.labs.pgtap@lab.local', '', now(), '{}', '{"full_name":"Pessoa em Três Labs"}', now(), now(), '', '', '', '');

insert into public.laboratories (id, name, institution, coordinator_id) values
  ('10000000-0000-0000-0000-000000000003', 'Laboratório C', 'UFPA', '00000000-0000-0000-0000-000000000008'),
  ('10000000-0000-0000-0000-000000000004', 'Laboratório D', 'UFPA', '00000000-0000-0000-0000-000000000002');
insert into public.umbrella_projects (id, lab_id, code, title, active) values
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'PROJ-C', 'Projeto C', true),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 'PROJ-D', 'Projeto D', true);
insert into public.memberships (project_id, user_id, role, status) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000008', 'RESEARCHER', 'ACTIVE'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000008', 'COLLABORATOR', 'ACTIVE');
insert into public.work_plans (id, project_id, researcher_id, title) values
  ('42000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000008', 'Plano da pessoa em três labs');
insert into public.work_plans (id, project_id, researcher_id, title) values
  ('42000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003',
   '00000000-0000-0000-0000-000000000005', 'Plano de outra pessoa no lab C');

insert into public.agenda_events (id, lab_id, project_id, created_by, title, starts_at, ends_at) values
  ('42000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-000000000002',
   '20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002',
   'Reunião do projeto B', '2026-10-15 14:00-03', '2026-10-15 15:00-03'),
  ('42000000-0000-0000-0000-0000000000e4', '10000000-0000-0000-0000-000000000004',
   '20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000002',
   'Reunião do projeto D', '2026-10-16 14:00-03', '2026-10-16 15:00-03');

create temp table tmp_v (nome text, valor jsonb);
grant select, insert on tmp_v to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000008');

-- Lab A: bolsista
select ok(public.can_view_plan('42000000-0000-0000-0000-000000000001'), 'T-H2-01: no A, vê o próprio plano');
select ok(not public.can_view_plan('40000000-0000-0000-0000-000000000001'), 'T-H2-02: no A, não vê o plano de outra bolsista');
select ok(not public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'), 'T-H2-03: no A, não é coordenação');

-- Lab B: colaboradora
select ok(public.can_create_task('20000000-0000-0000-0000-000000000002', null), 'T-H2-04: no B, cria tarefa no quadro do projeto');
select ok((public.my_task_board_permissions('20000000-0000-0000-0000-000000000002') ->> 'comentar')::boolean,
  'T-H2-05: no B, comenta tarefas');
select throws_ok($$ insert into public.work_plans (project_id, researcher_id, title)
  values ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000008', 'Plano da colaboradora') $$,
  '42501', null, 'T-H2-06: no B, colaboradora não cria plano');
select ok(not public.is_lab_coordinator('10000000-0000-0000-0000-000000000002'), 'T-H2-07: no B, não é coordenação');

-- Lab C: coordenadora
select ok(public.is_lab_coordinator('10000000-0000-0000-0000-000000000003'), 'T-H2-08: no C, é coordenação');
select ok(public.coordinates_plan('42000000-0000-0000-0000-000000000003'), 'T-H2-09: no C, tem o poder da coordenação');
select ok(not public.coordinates_plan('40000000-0000-0000-0000-000000000001'),
  'T-H2-10: o poder do C não vale para planos do A');
select ok(not public.can_edit_plan_content('40000000-0000-0000-0000-000000000001'),
  'T-H2-11: nem edita plano do A');
select ok(not public.coordinates_plan('42000000-0000-0000-0000-000000000001'),
  'T-H2-12: no próprio plano (A), continua bolsista');

-- Lab D: nada
select ok(not public.is_project_member('20000000-0000-0000-0000-000000000004'), 'T-H2-13: no D, não é membro');
select is((select count(*) from public.agenda_events where id = '42000000-0000-0000-0000-0000000000e4'),
  0::bigint, 'T-H2-14: não vê a reunião do D');

-- IA: quem_sou_eu traz os três papéis; nada de supervisão fora do C
insert into tmp_v select 'eu', public.ai_whoami();
select throws_ok($$ select public.ai_researcher_progress('00000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'T-H2-15: pela IA, não vê o andamento de bolsista do A');
select pg_temp.sair();

select is((select l ->> 'papeis' from tmp_v, jsonb_array_elements(valor -> 'laboratorios') l
            where l ->> 'nome' = 'Laboratório de Sistemas Computacionais A'),
  '["pesquisa"]', 'T-H2-16: IA: no A, pesquisa');
select is((select l ->> 'papeis' from tmp_v, jsonb_array_elements(valor -> 'laboratorios') l
            where l ->> 'nome' = 'Laboratório de Bioinformática Aplicada B'),
  '["colaboracao"]', 'T-H2-17: IA: no B, colaboração');
select is((select l ->> 'papeis' from tmp_v, jsonb_array_elements(valor -> 'laboratorios') l
            where l ->> 'nome' = 'Laboratório C'),
  '["coordenacao"]', 'T-H2-18: IA: no C, coordenação');
select ok(not exists (select 1 from tmp_v, jsonb_array_elements(valor -> 'laboratorios') l
            where l ->> 'nome' = 'Laboratório D'), 'T-H2-19: IA: o D não aparece');

-- Feed ICS: entra a reunião do B, não a do D
set local role service_role;
create temp table tmp_feed as
  select public._agenda_items_for('00000000-0000-0000-0000-000000000008', '2026-10-01', '2026-10-31') as dados;
reset role;
select ok((select dados::text like '%Reunião do projeto B%' from tmp_feed), 'T-H2-20: ICS: a reunião do B entra');
select ok((select dados::text not like '%Reunião do projeto D%' from tmp_feed), 'T-H2-21: ICS: a reunião do D não entra');

-- Papel: colaborador não pode ser quem ainda responde por plano ativo
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(format($$ select public.set_member_role(%L, 'COLLABORATOR') $$,
    (select id from public.memberships where project_id = '20000000-0000-0000-0000-000000000001'
      and user_id = '00000000-0000-0000-0000-000000000008')),
  'P0001', null, 'T-H2-22: quem tem plano ativo não vira colaborador');
select lives_ok($$ select public.set_member_role('30000000-0000-0000-0000-000000000001', 'COLLABORATOR') $$,
  'T-H2-23: o revisor (sem plano) vira colaborador');
select is((select role_label from public.list_lab_people('10000000-0000-0000-0000-000000000001')
            where user_id = '00000000-0000-0000-0000-000000000003'),
  'Colaborador(a)', 'T-H2-24: a lista de pessoas mostra "Colaborador(a)"');
select pg_temp.sair();

-- Colaborador fora do semáforo: não tem plano nem prazo
select is((select count(*) from public.work_plans wp join public.memberships m
  on m.project_id = wp.project_id and m.user_id = wp.researcher_id
  where m.role = 'COLLABORATOR'), 0::bigint, 'T-H2-25: nenhum plano de colaborador');

select * from finish();
rollback;
