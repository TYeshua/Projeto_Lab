-- Fase 2B — H2: colaborador participa de tarefas, demandas, agenda, avisos (e, no H4,
-- mensagens), mas não tem plano nem relatório periódico e fica fora do semáforo e das métricas
-- do piloto (que contam planos e pesquisadores).
--
-- Demandas, agenda e avisos já valem para qualquer membro ativo (is_project_member), então o
-- colaborador entra sem mudança. Aqui:
--  - tarefas: o colaborador cria tarefa no quadro do projeto e comenta, como o pesquisador;
--  - list_lab_people: rótulo "Colaborador(a)";
--  - set_member_role: não vira colaborador quem ainda é responsável por plano ativo no projeto;
--  - criar plano e ser co-responsável continuam só para RESEARCHER (sem mudança).

-- Quem cria tarefas no quadro do projeto (sem plano) ou do plano.
create or replace function public.can_create_task(p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_plan is not null then public.can_manage_task_board(p_project, p_plan)
    else public.is_project_coordinator(p_project)
      or public.has_project_role(p_project,
           array['RESEARCHER'::public.member_role, 'COLLABORATOR'::public.member_role])
      or (
        public.is_project_member(p_project)
        and exists (
          select 1 from public.mentorships ms
          where ms.project_id = p_project and ms.mentor_id = (select auth.uid())
        )
      )
  end;
$$;

create or replace function public.can_comment_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_edit_task(p_task)
    or exists (
      select 1 from public.tasks t
      where t.id = p_task
        and public.can_view_task_scope(t.project_id, t.plan_id)
        and (
          public.is_project_coordinator(t.project_id)
          or public.has_project_role(t.project_id,
               array['RESEARCHER'::public.member_role, 'COLLABORATOR'::public.member_role])
          or exists (
            select 1 from public.mentorships ms
            where ms.project_id = t.project_id and ms.mentor_id = (select auth.uid())
          )
        )
    );
$$;

create or replace function public.my_task_board_permissions(p_project uuid, p_plan uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ver', public.can_view_task_scope(p_project, p_plan),
    'criar', public.can_create_task(p_project, p_plan),
    'organizar', public.can_manage_task_board(p_project, p_plan),
    'comentar', public.is_project_coordinator(p_project)
      or public.has_project_role(p_project,
           array['RESEARCHER'::public.member_role, 'COLLABORATOR'::public.member_role])
      or exists (
        select 1 from public.mentorships ms
        where ms.project_id = p_project and ms.mentor_id = (select auth.uid())
      ),
    'rotulos', public.is_lab_coordinator(
      (select up.lab_id from public.umbrella_projects up where up.id = p_project)
    )
  );
$$;

-- Pessoas do laboratório (para atribuir demandas, tarefas e convidar para reuniões).
create or replace function public.list_lab_people(
  p_lab uuid,
  p_project uuid default null
)
returns table (
  user_id uuid,
  full_name text,
  academic_level public.academic_level,
  role_label text
)
language sql
stable
security definer
set search_path = ''
as $$
  with allowed as (
    select public.can_create_lab_activity(p_lab, p_project) as ok
  ),
  raw_people as (
    select
      p.id as user_id,
      p.full_name,
      p.academic_level,
      case
        when p.id = l.coordinator_id then 'Coordenação'
        when p.id = l.vice_coordinator_id then 'Vice-coordenação'
        else 'Coordenação'
      end as role_label,
      1 as ordem
    from public.laboratories l
    join public.profiles p on p.id in (l.coordinator_id, l.vice_coordinator_id)
    cross join allowed
    where allowed.ok and l.id = p_lab
    union all
    select
      p.id as user_id,
      p.full_name,
      p.academic_level,
      case m.role
        when 'REVIEWER'::public.member_role then 'Revisor(a)'
        when 'COLLABORATOR'::public.member_role then 'Colaborador(a)'
        else 'Pesquisador(a)'
      end as role_label,
      case m.role
        when 'REVIEWER'::public.member_role then 2
        when 'RESEARCHER'::public.member_role then 3
        else 4
      end as ordem
    from public.umbrella_projects up
    join public.memberships m on m.project_id = up.id
    join public.profiles p on p.id = m.user_id
    cross join allowed
    where allowed.ok
      and up.lab_id = p_lab
      and (p_project is null or up.id = p_project)
      and m.status = 'ACTIVE'::public.membership_status
  )
  select distinct on (rp.user_id)
    rp.user_id,
    rp.full_name,
    rp.academic_level,
    rp.role_label
  from raw_people rp
  order by rp.user_id, rp.ordem;
$$;

-- Papel do membro: colaborador não tem plano, então quem ainda responde por um plano ativo no
-- projeto não vira colaborador (transfira ou encerre o plano antes).
create or replace function public.set_member_role(p_membership uuid, p_role public.member_role)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode alterar o papel dos membros.' using errcode = '42501';
  end if;
  if p_role is null then
    raise exception 'Informe um papel válido (pesquisador, colaborador ou revisor).';
  end if;
  if v_m.status = 'REMOVED'::public.membership_status then
    raise exception 'Reative o membro antes de alterar o papel.';
  end if;
  if p_role = 'COLLABORATOR'::public.member_role and exists (
    select 1 from public.work_plans wp
    where wp.project_id = v_m.project_id and wp.researcher_id = v_m.user_id
      and wp.status not in ('COMPLETED'::public.plan_status, 'CANCELLED'::public.plan_status)
  ) then
    raise exception 'Esta pessoa ainda é responsável por um plano ativo neste projeto. Transfira ou encerre o plano antes de mudar para colaborador.';
  end if;

  update public.memberships
     set role = p_role
   where id = p_membership;
end;
$$;

-- Assistente de IA (quem_sou_eu): o colaborador aparece como "colaboracao", não "pesquisa".
create or replace function public.ai_whoami()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
    'nome', p.full_name,
    'nivel', p.academic_level,
    'laboratorios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id,
        'nome', l.name,
        'fuso', l.timezone,
        'assistente_permitido', l.allow_external_ai,
        'papeis', (
          select coalesce(jsonb_agg(distinct papel), '[]'::jsonb) from (
            select 'coordenacao' as papel where l.coordinator_id = p.id
            union select 'vice-coordenacao' where l.vice_coordinator_id = p.id
            union select case m.role when 'REVIEWER' then 'revisao' when 'COLLABORATOR' then 'colaboracao' else 'pesquisa' end
              from public.memberships m join public.umbrella_projects up on up.id = m.project_id
              where up.lab_id = l.id and m.user_id = p.id and m.status = 'ACTIVE'
            union select 'orientacao'
              from public.mentorships ms join public.umbrella_projects up on up.id = ms.project_id
              where up.lab_id = l.id and ms.mentor_id = p.id
          ) x
        )
      ) order by l.name)
      from public.laboratories l
      where p.id in (l.coordinator_id, l.vice_coordinator_id)
         or exists (
           select 1 from public.memberships m join public.umbrella_projects up on up.id = m.project_id
           where up.lab_id = l.id and m.user_id = p.id and m.status = 'ACTIVE'
         )
    ), '[]'::jsonb)
  ) into v
  from public.profiles p where p.id = (select auth.uid());
  perform public._ai_registrar('quem_sou_eu', 1);
  return v;
end;
$$;

