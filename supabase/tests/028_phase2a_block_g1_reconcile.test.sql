-- Fase 2A — Bloco G1: reconciliação entre a 2A e o PR #5 (supervised_plan_ids e afins).
-- Cada caso de supervisão, um por linha: a soma das regras da 2A (aal2 da coordenação) e do
-- PR #5 (co-encarregados e orientador de co-encarregado).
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
-- plano 40..01 de 04. Lab 10..02 (coordenação 02).
-- Aqui: 05 vira co-encarregado do plano de 04; 06 (pesquisador do projeto) orienta 05.
insert into auth.users (id, email, aud, role)
values ('28000000-0000-0000-0000-000000000006', 'orientador.g1@teste.local', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, academic_level)
values ('28000000-0000-0000-0000-000000000006', 'Orientador do co-encarregado', 'DOUTORADO')
on conflict (id) do update set full_name = excluded.full_name;
insert into public.memberships (project_id, user_id, role, status)
values ('20000000-0000-0000-0000-000000000001', '28000000-0000-0000-0000-000000000006', 'RESEARCHER', 'ACTIVE');
insert into public.work_plan_members (plan_id, user_id, added_by)
values ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005',
        '00000000-0000-0000-0000-000000000001');
insert into public.mentorships (project_id, mentor_id, mentee_id)
values ('20000000-0000-0000-0000-000000000001', '28000000-0000-0000-0000-000000000006',
        '00000000-0000-0000-0000-000000000005');

create temp table tmp_casos (caso text, usuario uuid, aal text, espera boolean);
insert into tmp_casos values
  ('coordenação com a segunda etapa', '00000000-0000-0000-0000-000000000001', 'aal2', true),
  ('coordenação sem a segunda etapa', '00000000-0000-0000-0000-000000000001', 'aal1', false),
  ('revisor ativo do projeto', '00000000-0000-0000-0000-000000000003', 'aal1', true),
  ('orientador do co-encarregado (PR #5)', '28000000-0000-0000-0000-000000000006', 'aal1', true),
  ('dono do plano', '00000000-0000-0000-0000-000000000004', 'aal2', false),
  ('co-encarregado do plano', '00000000-0000-0000-0000-000000000005', 'aal2', false),
  ('coordenação de outro laboratório', '00000000-0000-0000-0000-000000000002', 'aal2', false);
grant select on tmp_casos to authenticated;

create temp table tmp_resultado (caso text, supervisiona boolean);
grant insert, select on tmp_resultado to authenticated;

do $$
declare
  c record;
begin
  for c in select * from tmp_casos loop
    perform pg_temp.entrar(c.usuario, c.aal);
    insert into tmp_resultado
      select c.caso, '40000000-0000-0000-0000-000000000001'::uuid in (select public.supervised_plan_ids());
    perform pg_temp.sair();
  end loop;
end;
$$;

select is(
  (select array_agg(r.caso order by r.caso) from tmp_resultado r join tmp_casos c using (caso)
    where r.supervisiona is distinct from c.espera),
  null,
  'T-DB-2A-G1a: supervised_plan_ids = soma das regras (coordenação só com aal2, revisor, orientador do dono ou do co-encarregado; encarregados nunca)'
);
select is(
  (select count(*)::int from tmp_resultado),
  7,
  'T-DB-2A-G1b: os sete casos foram avaliados'
);

-- Orientador do dono continua (regra da 2A e da 1A).
insert into public.mentorships (project_id, mentor_id, mentee_id)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
        '00000000-0000-0000-0000-000000000004');
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select ok(
  public.can_supervise_plan('40000000-0000-0000-0000-000000000001'),
  'T-DB-2A-G1c: orientador do dono supervisiona'
);
select pg_temp.sair();

-- my_creatable_scopes: escopo de laboratório só com a segunda etapa.
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select is(
  (select count(*)::int from jsonb_array_elements(public.my_creatable_scopes() -> 'labs') l
    where (l ->> 'can_lab_wide')::boolean),
  0,
  'T-DB-2A-G1d: sem a segunda etapa, a coordenação não cria no laboratório inteiro'
);
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select ok(
  exists (
    select 1 from jsonb_array_elements(public.my_creatable_scopes() -> 'labs') l
    where l ->> 'id' = '10000000-0000-0000-0000-000000000001' and (l ->> 'can_lab_wide')::boolean
  ),
  'T-DB-2A-G1e: com a segunda etapa, cria no laboratório inteiro'
);
select pg_temp.sair();

-- Quadro de tarefas do plano: o co-encarregado organiza como o dono (Bloco C + PR #5).
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select ok(
  public.can_manage_task_board('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  'T-DB-2A-G1f: co-encarregado organiza o quadro de tarefas do plano'
);
select ok(
  public.can_view_plan('40000000-0000-0000-0000-000000000001'),
  'T-DB-2A-G1g: e vê o plano (regra do PR #5 preservada)'
);
select pg_temp.sair();

select * from finish();
rollback;
