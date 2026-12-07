-- Auditoria da agenda e dos planos compartilhados (migração 20261211000001, antes 20261206000001)
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(8);

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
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

-- Preparação: A2 (…0005) vira co-encarregada do plano de A1 (…0004) e responsável por uma atividade
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position) values
  ('80000000-0000-0000-0000-000000000901', '40000000-0000-0000-0000-000000000001', 'Atividade compartilhada', 'METHODOLOGY', 1, 2, 1);
insert into public.work_plan_members (plan_id, user_id, added_by) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004');
insert into public.schedule_activity_assignees (activity_id, user_id) values
  ('80000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000005');

-- E1: a função com valor padrão funciona sem o segundo argumento (a migração original nem aplicava)
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(public.is_plan_assignee('40000000-0000-0000-0000-000000000001'), true,
  'E1a: is_plan_assignee sem o segundo argumento usa o usuário logado');
select is(public.can_view_plan('40000000-0000-0000-0000-000000000001'), true,
  'E1b: a co-encarregada ativa vê o plano');

-- E3: removida do projeto, deixa de ser co-encarregada
select pg_temp.sair();
update public.memberships set status = 'REMOVED'
 where user_id = '00000000-0000-0000-0000-000000000005'
   and project_id = (select project_id from public.work_plans where id = '40000000-0000-0000-0000-000000000001');

select is((select count(*)::int from public.work_plan_members
            where plan_id = '40000000-0000-0000-0000-000000000001'
              and user_id = '00000000-0000-0000-0000-000000000005'), 0,
  'E3a: a remoção do projeto apaga a co-encarregatura');
select is((select count(*)::int from public.schedule_activity_assignees
            where activity_id = '80000000-0000-0000-0000-000000000901'), 0,
  'E3b: e a responsabilidade pelas atividades do plano');

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(public.can_view_plan('40000000-0000-0000-0000-000000000001'), false,
  'E3c: a pessoa removida não vê mais o plano');
select is(public.is_plan_assignee('40000000-0000-0000-0000-000000000001'), false,
  'E3d: nem conta como encarregada (envio de relatório e imagens fica bloqueado)');

-- E4: pesquisador que vira revisor também deixa de ser co-encarregado
select pg_temp.sair();
update public.memberships set status = 'ACTIVE'
 where user_id = '00000000-0000-0000-0000-000000000005'
   and project_id = (select project_id from public.work_plans where id = '40000000-0000-0000-0000-000000000001');
insert into public.work_plan_members (plan_id, user_id, added_by) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000004');
update public.memberships set role = 'REVIEWER'
 where user_id = '00000000-0000-0000-0000-000000000005'
   and project_id = (select project_id from public.work_plans where id = '40000000-0000-0000-0000-000000000001');

select is((select count(*)::int from public.work_plan_members
            where plan_id = '40000000-0000-0000-0000-000000000001'
              and user_id = '00000000-0000-0000-0000-000000000005'), 0,
  'E4a: virar revisor apaga a co-encarregatura (não revisa o próprio trabalho como "outro")');

-- E2: a revisão continua exigindo relatório em SUBMITTED já na política (antes só o trigger barrava)
select ok(
  (select pg_get_expr(polwithcheck, polrelid) from pg_policy
    where polname = 'report_reviews_insert' and polrelid = 'public.report_reviews'::regclass)
  like '%SUBMITTED%',
  'E2: a política report_reviews_insert voltou a exigir status SUBMITTED'
);

select * from finish();
rollback;
