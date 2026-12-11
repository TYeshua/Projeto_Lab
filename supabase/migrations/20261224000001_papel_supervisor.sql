-- O papel REVIEWER passa a se chamar Supervisor(a) no app (pedido do responsável, 11/12/2026).
-- Só os textos mudam: o valor do papel no banco continua REVIEWER. As funções abaixo são as
-- mesmas das migrações anteriores, com o rótulo e as mensagens trocados (os grants continuam).

create or replace function public.enforce_invite_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = 'REVIEWER'::public.member_role and new.auto_approve then
    raise exception 'Convite de supervisor não pode ter aprovação automática: aprove cada supervisor.';
  end if;

  if new.role = 'REVIEWER'::public.member_role and new.max_uses > 10 then
    raise exception 'Convite de supervisor pode ter no máximo 10 usos.';
  end if;

  return new;
end;
$$;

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
        when 'REVIEWER'::public.member_role then 'Supervisor(a)'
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
    raise exception 'Informe um papel válido (pesquisador, colaborador ou supervisor).';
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

create or replace function public.lab_assignable_people(p_lab uuid)
returns table (user_id uuid, full_name text, role_label text)
language sql
stable
security definer
set search_path = ''
as $$
  with pessoas as (
    select l.coordinator_id as uid, 'Coordenação'::text as rotulo, 1 as ordem
      from public.laboratories l where l.id = p_lab
    union all
    select l.vice_coordinator_id, 'Vice-coordenação', 1
      from public.laboratories l where l.id = p_lab and l.vice_coordinator_id is not null
    union all
    select m.user_id,
           case m.role
             when 'COLLABORATOR'::public.member_role then 'Colaborador(a)'
             when 'REVIEWER'::public.member_role then 'Supervisor(a)'
             else 'Pesquisador(a)'
           end,
           case m.role when 'RESEARCHER'::public.member_role then 2 else 3 end
      from public.memberships m
      join public.umbrella_projects up on up.id = m.project_id
     where up.lab_id = p_lab and m.status = 'ACTIVE'::public.membership_status
  )
  select distinct on (x.uid) x.uid, p.full_name, x.rotulo
    from pessoas x
    join public.profiles p on p.id = x.uid
   where public.participates_in_lab(p_lab)
     and (
       public.is_lab_coordinator(p_lab)
       or x.uid = (select auth.uid())
       or public.mentors_in_lab(p_lab, x.uid)
     )
   order by x.uid, x.ordem;
$$;
