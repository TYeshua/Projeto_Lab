-- Fase 2A — Bloco G1: reconciliação entre a Fase 2A e o PR #5 (agenda e planos compartilhados).
--
-- A migração do PR #5 foi renumerada para 20261211000001 e roda depois das da 2A. Ela foi escrita
-- antes da 2A e redefine funções que a 2A também mudou; a mais nova venceria e apagaria regras.
-- Verificação feita com `comm` entre os nomes de `create or replace function` das duas pontas
-- (registro em docs/relatorios/FASE-2A.md):
--   - redefinida pelas duas: supervised_plan_ids (Bloco A exigiu aal2 da coordenação; o PR #5
--     acrescentou co-encarregados). Aqui fica a SOMA das regras.
-- Ajustes de coerência (não são sobreposição de nome, mas a 2A passou a exigir aal2 da
-- coordenação em todas as regras de gestão):
--   - my_creatable_scopes: a coordenação só ganha escopo de laboratório com a segunda etapa;
--   - can_manage_task_board (Bloco C): os co-encarregados do plano organizam o quadro de tarefas
--     do plano, como o pesquisador dono.

-- Planos que o usuário supervisiona:
--   coordenação e vice do laboratório (com aal2), revisor ativo do projeto, orientador designado e
--   ativo do dono OU de um co-encarregado; nunca um plano de que a pessoa seja encarregada.
create or replace function public.supervised_plan_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with my_assigned as (
    select wp.id
    from public.work_plans wp
    where wp.researcher_id = (select auth.uid())
    union
    select wpm.plan_id as id
    from public.work_plan_members wpm
    where wpm.user_id = (select auth.uid())
  )
  select wp.id
  from public.work_plans wp
  join public.umbrella_projects up on up.id = wp.project_id
  join public.laboratories l on l.id = up.lab_id
  where (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
    and public.session_aal() = 'aal2'
    and wp.id not in (select id from my_assigned)
  union
  select wp.id
  from public.work_plans wp
  join public.memberships m
    on m.project_id = wp.project_id
   and m.user_id = (select auth.uid())
   and m.status = 'ACTIVE'::public.membership_status
   and m.role = 'REVIEWER'::public.member_role
  where wp.id not in (select id from my_assigned)
  union
  select wp.id
  from public.work_plans wp
  join public.mentorships ms
    on ms.project_id = wp.project_id
   and ms.mentee_id = wp.researcher_id
   and ms.mentor_id = (select auth.uid())
  join public.memberships m_mentor
    on m_mentor.project_id = wp.project_id
   and m_mentor.user_id = (select auth.uid())
   and m_mentor.status = 'ACTIVE'::public.membership_status
  where wp.id not in (select id from my_assigned)
  union
  select wpm.plan_id
  from public.work_plan_members wpm
  join public.work_plans wp on wp.id = wpm.plan_id
  join public.mentorships ms
    on ms.project_id = wp.project_id
   and ms.mentee_id = wpm.user_id
   and ms.mentor_id = (select auth.uid())
  join public.memberships m_mentor
    on m_mentor.project_id = wp.project_id
   and m_mentor.user_id = (select auth.uid())
   and m_mentor.status = 'ACTIVE'::public.membership_status
  where wpm.plan_id not in (select id from my_assigned);
$$;

revoke all on function public.supervised_plan_ids() from public, anon;
grant execute on function public.supervised_plan_ids() to authenticated;

-- Escopos de criação de demandas, avisos e compromissos: escopo de laboratório só com aal2.
create or replace function public.my_creatable_scopes()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with uid as (select (select auth.uid()) as me),
  labs as (
    select
      l.id,
      l.name,
      l.timezone,
      public.is_lab_coordinator(l.id) as can_lab_wide
    from public.laboratories l
    cross join uid
    where public.is_lab_coordinator(l.id)
       or exists (
         select 1
         from public.umbrella_projects up
         where up.lab_id = l.id
           and public.can_create_lab_activity(l.id, up.id)
       )
  ),
  projects as (
    select
      up.id,
      up.lab_id,
      up.code,
      up.title
    from public.umbrella_projects up
    where up.active
      and public.can_create_lab_activity(up.lab_id, up.id)
    order by up.code
  )
  select jsonb_build_object(
    'labs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id,
        'name', l.name,
        'timezone', l.timezone,
        'can_lab_wide', l.can_lab_wide
      ) order by l.name)
      from labs l
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'lab_id', p.lab_id,
        'code', p.code,
        'title', p.title
      ) order by p.code)
      from projects p
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.my_creatable_scopes() from public, anon;
grant execute on function public.my_creatable_scopes() to authenticated;

-- Quadro de tarefas do plano: co-encarregados organizam como o dono.
create or replace function public.can_manage_task_board(p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_project_coordinator(p_project)
    or (
      p_plan is not null
      and (public.mentors_plan_owner(p_plan) or public.is_plan_assignee(p_plan))
    );
$$;

revoke all on function public.can_manage_task_board(uuid, uuid) from public, anon;
grant execute on function public.can_manage_task_board(uuid, uuid) to authenticated;
