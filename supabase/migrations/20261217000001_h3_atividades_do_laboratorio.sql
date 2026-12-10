-- Fase 2B — H3: atividades fora do plano.
--
-- Tarefa (e coluna de quadro) no nível do LABORATÓRIO, sem projeto: "Atividades do laboratório".
--  - tasks.project_id e task_buckets.project_id aceitam nulo; lab_id passa a ser obrigatório
--    (preenchido pelos dados atuais; nas linhas com projeto, o gatilho mantém o lab do projeto).
--    Plano exige projeto (check).
--  - Quadro do laboratório: vê quem participa do laboratório (coordenação, vice e membros ativos
--    de qualquer projeto dele, inclusive colaborador); organiza as colunas a coordenação e a
--    vice; cria e atribui a coordenação, a vice e o orientador (este só aos orientandos dele).
--    Responsável: qualquer membro ativo do laboratório, inclusive colaborador e quem não tem plano.
--  - Concluir tarefa continua NÃO sendo entrega: o avanço do plano só vem de relatório validado.
--  - Funções que juntavam tarefa e projeto para achar o laboratório (avisos, agenda, feed ICS,
--    assistente de IA) passam a usar tasks.lab_id; o link da tarefa do laboratório é
--    /lab/<lab>/atividades?tarefa=<id>.

-- ============================================================================
-- 1. Colunas
-- ============================================================================
alter table public.task_buckets disable trigger user;
alter table public.task_buckets add column lab_id uuid references public.laboratories(id) on delete cascade;
update public.task_buckets b set lab_id = up.lab_id
  from public.umbrella_projects up where up.id = b.project_id;
alter table public.task_buckets
  alter column lab_id set not null,
  alter column project_id drop not null,
  add constraint task_buckets_scope_chk check (plan_id is null or project_id is not null);
create index idx_task_buckets_lab on public.task_buckets (lab_id, position) where project_id is null;
alter table public.task_buckets enable trigger user;

alter table public.tasks disable trigger user;
alter table public.tasks add column lab_id uuid references public.laboratories(id) on delete cascade;
update public.tasks t set lab_id = up.lab_id
  from public.umbrella_projects up where up.id = t.project_id;
alter table public.tasks
  alter column lab_id set not null,
  alter column project_id drop not null,
  add constraint tasks_scope_chk check (plan_id is null or project_id is not null);
create index idx_tasks_lab on public.tasks (lab_id) where project_id is null;
alter table public.tasks enable trigger user;

comment on column public.tasks.lab_id is
  'Fase 2B (H3): laboratório da tarefa. Sem projeto, é uma atividade do laboratório.';

-- ============================================================================
-- 2. Quem participa do laboratório e quem orienta nele
-- ============================================================================
create or replace function public.participates_in_lab(p_lab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_view_lab_labels(p_lab);
$$;

-- Orientador (de alguém, ou de p_user) em algum projeto do laboratório.
create or replace function public.mentors_in_lab(p_lab uuid, p_user uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.mentorships ms
    join public.umbrella_projects up on up.id = ms.project_id
    join public.memberships m on m.project_id = ms.project_id and m.user_id = ms.mentor_id
    where up.lab_id = p_lab
      and ms.mentor_id = (select auth.uid())
      and m.status = 'ACTIVE'::public.membership_status
      and (p_user is null or ms.mentee_id = p_user)
  );
$$;

-- Membro ativo do laboratório (qualquer papel em algum projeto) ou coordenação/vice.
create or replace function public._is_lab_person(p_lab uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.laboratories l
    where l.id = p_lab and p_user in (l.coordinator_id, l.vice_coordinator_id)
  ) or exists (
    select 1 from public.memberships m
    join public.umbrella_projects up on up.id = m.project_id
    where up.lab_id = p_lab and m.user_id = p_user
      and m.status = 'ACTIVE'::public.membership_status
  );
$$;
revoke all on function public._is_lab_person(uuid, uuid) from public, anon, authenticated;

-- Quadro (laboratório, projeto, plano): ver, organizar as colunas, criar tarefas.
create or replace function public.can_view_board(p_lab uuid, p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_project is null then public.participates_in_lab(p_lab)
    else public.can_view_task_scope(p_project, p_plan)
  end;
$$;

create or replace function public.can_manage_board(p_lab uuid, p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_project is null then public.is_lab_coordinator(p_lab)
    else public.can_manage_task_board(p_project, p_plan)
  end;
$$;

create or replace function public.can_create_task_in(p_lab uuid, p_project uuid, p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_project is null then public.is_lab_coordinator(p_lab) or public.mentors_in_lab(p_lab)
    else public.can_create_task(p_project, p_plan)
  end;
$$;

revoke all on function public.participates_in_lab(uuid) from public, anon;
revoke all on function public.mentors_in_lab(uuid, uuid) from public, anon;
revoke all on function public.can_view_board(uuid, uuid, uuid) from public, anon;
revoke all on function public.can_manage_board(uuid, uuid, uuid) from public, anon;
revoke all on function public.can_create_task_in(uuid, uuid, uuid) from public, anon;
grant execute on function public.participates_in_lab(uuid) to authenticated;
grant execute on function public.mentors_in_lab(uuid, uuid) to authenticated;
grant execute on function public.can_view_board(uuid, uuid, uuid) to authenticated;
grant execute on function public.can_manage_board(uuid, uuid, uuid) to authenticated;
grant execute on function public.can_create_task_in(uuid, uuid, uuid) to authenticated;

-- ============================================================================
-- 3. Regras por tarefa (redefinidas uma vez; casos no teste 043)
-- ============================================================================
-- Gerenciar: do laboratório, a coordenação/vice e quem criou; do projeto/plano, como antes.
create or replace function public.can_manage_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task
      and public.can_view_board(t.lab_id, t.project_id, t.plan_id)
      and (
        case
          when t.project_id is null then
            public.is_lab_coordinator(t.lab_id) or t.created_by = (select auth.uid())
          else
            public.is_project_coordinator(t.project_id)
            or t.created_by = (select auth.uid())
            or (t.plan_id is not null and public.mentors_plan_owner(t.plan_id))
        end
      )
  );
$$;

-- Responsável pela tarefa (ativo no projeto, ou no laboratório se a tarefa é dele) ou
-- orientador de um responsável.
create or replace function public.is_task_assignee_or_mentor(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tasks t
    join public.task_assignees ta on ta.task_id = t.id
    where t.id = p_task
      and case
        when t.project_id is null then
          public.participates_in_lab(t.lab_id)
          and (ta.profile_id = (select auth.uid()) or public.mentors_in_lab(t.lab_id, ta.profile_id))
        else
          public.is_project_member(t.project_id)
          and (
            ta.profile_id = (select auth.uid())
            or exists (
              select 1 from public.mentorships ms
              where ms.project_id = t.project_id
                and ms.mentee_id = ta.profile_id
                and ms.mentor_id = (select auth.uid())
            )
          )
      end
  );
$$;

create or replace function public.can_view_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task and public.can_view_board(t.lab_id, t.project_id, t.plan_id)
  ) or public.is_task_assignee_or_mentor(p_task);
$$;

-- Comentar: quem edita; no projeto, a coordenação, pesquisadores, colaboradores e orientadores;
-- no laboratório, quem participa dele.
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
        and case
          when t.project_id is null then public.participates_in_lab(t.lab_id)
          else public.can_view_task_scope(t.project_id, t.plan_id)
            and (
              public.is_project_coordinator(t.project_id)
              or public.has_project_role(t.project_id,
                   array['RESEARCHER'::public.member_role, 'COLLABORATOR'::public.member_role])
              or exists (
                select 1 from public.mentorships ms
                where ms.project_id = t.project_id and ms.mentor_id = (select auth.uid())
              )
            )
        end
    );
$$;

-- ============================================================================
-- 4. Integridade (gatilhos)
-- ============================================================================
create or replace function public.enforce_task_bucket_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  if new.project_id is not null then
    select up.lab_id into new.lab_id from public.umbrella_projects up where up.id = new.project_id;
  end if;
  if tg_op = 'UPDATE'
     and (new.project_id is distinct from old.project_id or new.plan_id is distinct from old.plan_id
          or new.lab_id is distinct from old.lab_id) then
    raise exception 'Uma coluna não muda de quadro.';
  end if;
  if new.plan_id is not null and not exists (
    select 1 from public.work_plans wp where wp.id = new.plan_id and wp.project_id = new.project_id
  ) then
    raise exception 'O plano não pertence a este projeto.';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.task_buckets b
    where b.lab_id = new.lab_id
      and b.project_id is not distinct from new.project_id
      and b.plan_id is not distinct from new.plan_id
  ) >= 20 then
    raise exception 'O quadro pode ter no máximo 20 colunas.';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_task_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');
  if new.project_id is not null then
    select up.lab_id into new.lab_id from public.umbrella_projects up where up.id = new.project_id;
  end if;

  if tg_op = 'UPDATE' then
    if new.project_id is distinct from old.project_id or new.plan_id is distinct from old.plan_id
       or new.lab_id is distinct from old.lab_id then
      raise exception 'Uma tarefa não muda de projeto nem de plano.';
    end if;
    if new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'Autoria da tarefa não pode ser alterada.';
    end if;
  end if;

  if new.plan_id is not null and not exists (
    select 1 from public.work_plans wp where wp.id = new.plan_id and wp.project_id = new.project_id
  ) then
    raise exception 'O plano não pertence a este projeto.';
  end if;

  if not exists (
    select 1 from public.task_buckets b
    where b.id = new.bucket_id
      and b.lab_id = new.lab_id
      and b.project_id is not distinct from new.project_id
      and b.plan_id is not distinct from new.plan_id
  ) then
    raise exception 'A coluna escolhida é de outro quadro.';
  end if;

  if new.activity_id is not null and (
    new.plan_id is null or not exists (
      select 1 from public.schedule_activities a
      where a.id = new.activity_id and a.plan_id = new.plan_id
    )
  ) then
    raise exception 'A atividade ligada precisa ser do cronograma do mesmo plano.';
  end if;

  -- Situação: quem e quando concluiu ficam registrados; reabrir limpa.
  if new.status = 'CONCLUIDA' and (tg_op = 'INSERT' or old.status <> 'CONCLUIDA') then
    new.completed_at := now();
    new.completed_by := (select auth.uid());
  elsif new.status <> 'CONCLUIDA' then
    new.completed_at := null;
    new.completed_by := null;
  elsif tg_op = 'UPDATE' then
    new.completed_at := old.completed_at;
    new.completed_by := old.completed_by;
  end if;

  if tg_op = 'INSERT' and (
    select count(*) from public.tasks t
    where t.lab_id = new.lab_id
      and t.project_id is not distinct from new.project_id
      and t.plan_id is not distinct from new.plan_id
  ) >= 2000 then
    raise exception 'O quadro chegou ao limite de 2.000 tarefas.';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- Responsável: do projeto, membro ativo dele (ou coordenação/vice); do laboratório, qualquer
-- membro ativo do laboratório (inclusive colaborador e quem não tem plano). O orientador só
-- atribui tarefa do laboratório aos próprios orientandos (ou a si).
create or replace function public.enforce_task_assignee_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_lab uuid;
begin
  select t.project_id, t.lab_id into v_project, v_lab from public.tasks t where t.id = new.task_id;
  if v_project is null then
    if not public._is_lab_person(v_lab, new.profile_id) then
      raise exception 'O responsável precisa ser membro ativo do laboratório.';
    end if;
    -- Pela sessão (o gatilho roda como dono): só vale para quem chega pela API.
    if (select auth.uid()) is not null
       and not public.is_lab_coordinator(v_lab)
       and new.profile_id is distinct from (select auth.uid())
       and not public.mentors_in_lab(v_lab, new.profile_id) then
      raise exception 'O orientador atribui atividades só aos próprios orientandos.' using errcode = '42501';
    end if;
  elsif not exists (
    select 1 from public.memberships m
    where m.project_id = v_project and m.user_id = new.profile_id
      and m.status = 'ACTIVE'::public.membership_status
  ) and not exists (
    select 1 from public.umbrella_projects up join public.laboratories l on l.id = up.lab_id
    where up.id = v_project and new.profile_id in (l.coordinator_id, l.vice_coordinator_id)
  ) then
    raise exception 'O responsável precisa ser membro ativo do projeto.';
  end if;
  if (select count(*) from public.task_assignees ta where ta.task_id = new.task_id) >= 10 then
    raise exception 'Uma tarefa pode ter no máximo 10 responsáveis.';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_task_label_link_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.tasks t
    join public.lab_task_labels l on l.lab_id = t.lab_id
    where t.id = new.task_id and l.id = new.label_id
  ) then
    raise exception 'O rótulo é de outro laboratório.';
  end if;
  if (select count(*) from public.task_label_links x where x.task_id = new.task_id) >= 10 then
    raise exception 'Uma tarefa pode ter no máximo 10 rótulos.';
  end if;
  return new;
end;
$$;

-- ============================================================================
-- 5. Políticas do quadro (laboratório, projeto ou plano)
-- ============================================================================
drop policy task_buckets_select on public.task_buckets;
drop policy task_buckets_insert on public.task_buckets;
drop policy task_buckets_update on public.task_buckets;
drop policy task_buckets_delete on public.task_buckets;
create policy task_buckets_select on public.task_buckets for select to authenticated
  using (public.can_view_board(lab_id, project_id, plan_id));
create policy task_buckets_insert on public.task_buckets for insert to authenticated
  with check (public.can_manage_board(lab_id, project_id, plan_id));
create policy task_buckets_update on public.task_buckets for update to authenticated
  using (public.can_manage_board(lab_id, project_id, plan_id))
  with check (public.can_manage_board(lab_id, project_id, plan_id));
create policy task_buckets_delete on public.task_buckets for delete to authenticated
  using (public.can_manage_board(lab_id, project_id, plan_id));

drop policy tasks_select on public.tasks;
drop policy tasks_insert on public.tasks;
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_view_board(lab_id, project_id, plan_id) or public.is_task_assignee_or_mentor(id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_create_task_in(lab_id, project_id, plan_id));

-- ============================================================================
-- 6. Quadro do laboratório: colunas iniciais e permissões para a tela
-- ============================================================================
create or replace function public.ensure_lab_task_board(p_lab uuid)
returns setof public.task_buckets
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.participates_in_lab(p_lab) then
    raise exception 'Você não participa deste laboratório.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.task_buckets b where b.lab_id = p_lab and b.project_id is null
  ) and public.is_lab_coordinator(p_lab) then
    insert into public.task_buckets (lab_id, project_id, plan_id, name, position)
    values (p_lab, null, null, 'A fazer', 1),
           (p_lab, null, null, 'Fazendo', 2),
           (p_lab, null, null, 'Feito', 3);
  end if;
  return query
    select * from public.task_buckets b
    where b.lab_id = p_lab and b.project_id is null
    order by b.position, b.created_at;
end;
$$;

create or replace function public.my_lab_task_board_permissions(p_lab uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ver', public.participates_in_lab(p_lab),
    'criar', public.can_create_task_in(p_lab, null, null),
    'organizar', public.can_manage_board(p_lab, null, null),
    'comentar', public.participates_in_lab(p_lab),
    'rotulos', public.is_lab_coordinator(p_lab),
    -- o orientador atribui só aos orientandos; a coordenação, a qualquer membro ativo
    'atribuir_a_todos', public.is_lab_coordinator(p_lab)
  );
$$;

-- Pessoas a quem a pessoa atual pode atribuir uma atividade do laboratório.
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
             when 'REVIEWER'::public.member_role then 'Revisor(a)'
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

revoke all on function public.ensure_lab_task_board(uuid) from public, anon;
revoke all on function public.my_lab_task_board_permissions(uuid) from public, anon;
revoke all on function public.lab_assignable_people(uuid) from public, anon;
grant execute on function public.ensure_lab_task_board(uuid) to authenticated;
grant execute on function public.my_lab_task_board_permissions(uuid) to authenticated;
grant execute on function public.lab_assignable_people(uuid) to authenticated;

-- Quem vê uma tarefa (para validar menções): tarefa do laboratório vale para quem participa dele.
create or replace function public._user_can_view_task(p_task uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tasks t
    join public.laboratories l on l.id = t.lab_id
    where t.id = p_task
      and (
        (t.project_id is null and public._is_lab_person(t.lab_id, p_user))
        -- quem é responsável pela tarefa, ativo no projeto
        or (t.project_id is not null
          and exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.profile_id = p_user)
          and exists (select 1 from public.memberships m where m.project_id = t.project_id
                       and m.user_id = p_user and m.status = 'ACTIVE'::public.membership_status))
        or (t.plan_id is not null and (
              p_user in (select public._plan_assignees(t.plan_id))
              or p_user in (select public._plan_supervisors(t.plan_id))))
        or (t.project_id is not null and t.plan_id is null and (
              p_user in (l.coordinator_id, l.vice_coordinator_id)
              or exists (select 1 from public.memberships m where m.project_id = t.project_id
                          and m.user_id = p_user and m.status = 'ACTIVE'::public.membership_status)))
      )
  );
$$;

revoke all on function public._user_can_view_task(uuid, uuid) from public, anon, authenticated;


-- ============================================================================
-- 7. Funções que liam o laboratório da tarefa pelo projeto (copiadas da versão vigente;
--    só os trechos de tarefa mudam)
-- ============================================================================

create or replace function public.my_agenda_items(
  p_from date,
  p_to date,
  p_lab uuid default null,
  p_incluir_canceladas boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with items as (
    -- 1. Reuniões, apresentações, seminários e outros compromissos
    select
      e.id::text as item_id,
      'EVENT'::text as item_type,
      e.kind::text as subtype,
      (e.starts_at at time zone l.timezone)::date as agenda_date,
      e.starts_at,
      e.ends_at,
      e.title,
      e.description,
      e.lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      e.project_id,
      up.code as project_code,
      up.title as project_title,
      e.plan_id,
      null::text as status,
      null::text as priority,
      e.location,
      e.meeting_url,
      creator.full_name as creator_name,
      (e.created_by = (select auth.uid()) or public.is_lab_coordinator(e.lab_id)) as can_manage,
      coalesce((
        select jsonb_agg(jsonb_build_object('user_id', p.id, 'full_name', p.full_name) order by p.full_name)
        from public.agenda_event_participants ep
        join public.profiles p on p.id = ep.user_id
        where ep.event_id = e.id
      ), '[]'::jsonb) as people,
      null::text as link_to,
      e.updated_at,
      e.cancelled
    from public.agenda_events e
    join public.laboratories l on l.id = e.lab_id
    left join public.umbrella_projects up on up.id = e.project_id
    join public.profiles creator on creator.id = e.created_by
    where (not e.cancelled or p_incluir_canceladas)
      and (p_lab is null or e.lab_id = p_lab)
      and (e.starts_at at time zone l.timezone)::date between p_from and p_to
      and public.can_view_agenda_event(e.id)

    union all

    -- 2. Demandas com prazo
    select
      d.id::text as item_id,
      'DEMAND'::text as item_type,
      d.priority::text as subtype,
      d.due_date as agenda_date,
      case
        when d.due_time is not null then ((d.due_date::text || ' ' || to_char(d.due_time, 'HH24:MI'))::timestamp at time zone l.timezone)
        else null
      end as starts_at,
      null::timestamptz as ends_at,
      d.title,
      d.description,
      d.lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      d.project_id,
      up.code as project_code,
      up.title as project_title,
      d.plan_id,
      d.status::text as status,
      d.priority::text as priority,
      null::text as location,
      null::text as meeting_url,
      creator.full_name as creator_name,
      (
        d.created_by = (select auth.uid())
        or public.is_lab_coordinator(d.lab_id)
        or (d.project_id is not null and public.can_create_lab_activity(d.lab_id, d.project_id))
      ) as can_manage,
      coalesce((
        select jsonb_agg(jsonb_build_object('user_id', p.id, 'full_name', p.full_name) order by p.full_name)
        from public.lab_demand_assignees da
        join public.profiles p on p.id = da.user_id
        where da.demand_id = d.id
      ), '[]'::jsonb) as people,
      null::text as link_to,
      d.updated_at,
      false as cancelled
    from public.lab_demands d
    join public.laboratories l on l.id = d.lab_id
    left join public.umbrella_projects up on up.id = d.project_id
    join public.profiles creator on creator.id = d.created_by
    where d.status <> 'CANCELLED'::public.demand_status
      and (p_lab is null or d.lab_id = p_lab)
      and d.due_date between p_from and p_to
      and public.can_view_demand(d.id)

    union all

    -- 3. Avisos com data de referência
    select
      a.id::text as item_id,
      'ANNOUNCEMENT'::text as item_type,
      a.severity::text as subtype,
      a.reference_date as agenda_date,
      null::timestamptz as starts_at,
      null::timestamptz as ends_at,
      a.title,
      a.body as description,
      a.lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      a.project_id,
      up.code as project_code,
      up.title as project_title,
      null::uuid as plan_id,
      case
        when exists (
          select 1 from public.lab_announcement_reads r
          where r.announcement_id = a.id and r.user_id = (select auth.uid())
        ) then 'READ'
        else 'UNREAD'
      end as status,
      a.severity::text as priority,
      null::text as location,
      null::text as meeting_url,
      creator.full_name as creator_name,
      (a.created_by = (select auth.uid()) or public.is_lab_coordinator(a.lab_id)) as can_manage,
      coalesce((
        select jsonb_agg(jsonb_build_object('user_id', p.id, 'full_name', p.full_name) order by p.full_name)
        from public.lab_announcement_targets t
        join public.profiles p on p.id = t.user_id
        where t.announcement_id = a.id
      ), '[]'::jsonb) as people,
      null::text as link_to,
      a.updated_at,
      false as cancelled
    from public.lab_announcements a
    join public.laboratories l on l.id = a.lab_id
    left join public.umbrella_projects up on up.id = a.project_id
    join public.profiles creator on creator.id = a.created_by
    where a.reference_date is not null
      and (p_lab is null or a.lab_id = p_lab)
      and a.reference_date between p_from and p_to
      and public.can_view_announcement(a.id)

    union all

    -- 4. Prazos de relatórios periódicos dos planos visíveis ao usuário
    select
      rs.id::text as item_id,
      'REPORT_SLOT'::text as item_type,
      coalesce(pr.status::text, 'OPEN') as subtype,
      rs.due_date as agenda_date,
      null::timestamptz as starts_at,
      null::timestamptz as ends_at,
      'Relatório: ' || wp.title as title,
      'Período ' || to_char(rs.period_start, 'DD/MM/YYYY') || ' a ' || to_char(rs.period_end, 'DD/MM/YYYY') as description,
      l.id as lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      wp.project_id,
      up.code as project_code,
      up.title as project_title,
      wp.id as plan_id,
      coalesce(pr.status::text, 'OPEN') as status,
      null::text as priority,
      null::text as location,
      null::text as meeting_url,
      owner_p.full_name as creator_name,
      false as can_manage,
      coalesce((
        select jsonb_agg(jsonb_build_object('user_id', p.id, 'full_name', p.full_name) order by p.full_name)
        from (
          select wp.researcher_id as uid
          union
          select wpm.user_id as uid from public.work_plan_members wpm where wpm.plan_id = wp.id
        ) team
        join public.profiles p on p.id = team.uid
      ), '[]'::jsonb) as people,
      '/planos/' || wp.id::text || '/relatorios/' || rs.id::text as link_to,
      greatest(rs.updated_at, coalesce(pr.updated_at, rs.updated_at)) as updated_at,
      false as cancelled
    from public.report_slots rs
    join public.work_plans wp on wp.id = rs.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles owner_p on owner_p.id = wp.researcher_id
    left join public.periodic_reports pr on pr.slot_id = rs.id
    where wp.status = 'APPROVED'::public.plan_status
      and (p_lab is null or l.id = p_lab)
      and rs.due_date between p_from and p_to
      and (
        wp.researcher_id = (select auth.uid())
        or exists (
          select 1 from public.work_plan_members wpm
          where wpm.plan_id = wp.id and wpm.user_id = (select auth.uid())
        )
        or wp.id in (select public.supervised_plan_ids())
      )

    union all

    -- 5. Fase 2A (IA-1): tarefas com prazo atribuídas à pessoa, ainda não concluídas.
    select
      t.id::text as item_id,
      'TASK'::text as item_type,
      t.priority::text as subtype,
      t.due_date as agenda_date,
      null::timestamptz as starts_at,
      null::timestamptz as ends_at,
      t.title,
      null::text as description,
      t.lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      t.project_id,
      up.code as project_code,
      up.title as project_title,
      t.plan_id,
      t.status::text as status,
      t.priority::text as priority,
      null::text as location,
      null::text as meeting_url,
      creator.full_name as creator_name,
      false as can_manage,
      '[]'::jsonb as people,
      case
        when t.plan_id is not null then '/planos/' || t.plan_id || '/tarefas?tarefa=' || t.id
        when t.project_id is null then '/lab/' || t.lab_id || '/atividades?tarefa=' || t.id
        else '/lab/' || t.lab_id || '/projetos/' || t.project_id || '/tarefas?tarefa=' || t.id
      end as link_to,
      t.updated_at,
      false as cancelled
    from public.tasks t
    join public.task_assignees ta on ta.task_id = t.id and ta.profile_id = (select auth.uid())
    left join public.umbrella_projects up on up.id = t.project_id
    join public.laboratories l on l.id = t.lab_id
    join public.profiles creator on creator.id = t.created_by
    where t.due_date is not null
      and t.status <> 'CONCLUIDA'::public.task_status
      and (p_lab is null or t.lab_id = p_lab)
      and t.due_date between p_from and p_to
      and public.can_view_task(t.id)
  )
  select coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'item_id', i.item_id,
        'item_type', i.item_type,
        'subtype', i.subtype,
        'agenda_date', i.agenda_date,
        'starts_at', i.starts_at,
        'ends_at', i.ends_at,
        'title', i.title,
        'description', i.description,
        'lab_id', i.lab_id,
        'lab_name', i.lab_name,
        'lab_timezone', i.lab_timezone,
        'project_id', i.project_id,
        'project_code', i.project_code,
        'project_title', i.project_title,
        'plan_id', i.plan_id,
        'status', i.status,
        'priority', i.priority,
        'location', i.location,
        'meeting_url', i.meeting_url,
        'creator_name', i.creator_name,
        'can_manage', i.can_manage,
        'people', i.people,
        'link_to', i.link_to,
        'updated_at', i.updated_at,
        'cancelled', i.cancelled
      )
      order by i.agenda_date asc, i.starts_at asc nulls last, i.title asc
    )
    from items i
  ), '[]'::jsonb);
$$;

create or replace function public.ai_my_pending(p_periodo text default 'abertas', p_lab uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
  v_hoje date;
  v_fim date;
begin
  if p_periodo not in ('hoje', 'semana', 'abertas') then
    raise exception 'Período deve ser hoje, semana ou abertas.';
  end if;
  v_hoje := (pg_catalog.now() at time zone 'America/Belem')::date;
  v_fim := case p_periodo
    when 'hoje' then v_hoje
    when 'semana' then v_hoje + (7 - extract(isodow from v_hoje)::int)
    else null end;

  with itens as (
    select d.id, 'demanda' as tipo, d.title as titulo, d.due_date as prazo, d.priority::text as prioridade,
           d.status::text as situacao, l.name as laboratorio, l.timezone as fuso,
           creator.full_name as pedido_por, null::text as plano,
           public._ai_texto(d.description) as descricao
    from public.lab_demands d
    join public.lab_demand_assignees da on da.demand_id = d.id and da.user_id = (select auth.uid())
    join public.laboratories l on l.id = d.lab_id
    join public.profiles creator on creator.id = d.created_by
    where d.status in ('OPEN', 'IN_PROGRESS')
      and d.lab_id in (select public._ai_labs())
      and (p_lab is null or d.lab_id = p_lab)
      and (v_fim is null or d.due_date <= v_fim)
    union all
    select t.id, 'tarefa', t.title, t.due_date, t.priority::text, t.status::text, l.name, l.timezone,
           creator.full_name, wp.title, public._ai_texto(t.notes)
    from public.tasks t
    join public.task_assignees ta on ta.task_id = t.id and ta.profile_id = (select auth.uid())
    join public.laboratories l on l.id = t.lab_id
    join public.profiles creator on creator.id = t.created_by
    left join public.work_plans wp on wp.id = t.plan_id
    where t.status <> 'CONCLUIDA'
      and t.lab_id in (select public._ai_labs())
      and (p_lab is null or t.lab_id = p_lab)
      and (v_fim is null or (t.due_date is not null and t.due_date <= v_fim))
  )
  select coalesce(jsonb_agg(to_jsonb(i) order by i.prazo nulls last, i.titulo), '[]'::jsonb)
  into v_itens
  from (select * from itens order by prazo nulls last, titulo limit 50) i;

  perform public._ai_registrar('minhas_pendencias', jsonb_array_length(v_itens));
  return jsonb_build_object('periodo', p_periodo, 'itens', v_itens,
    'aviso', 'Concluir tarefa organiza o trabalho, mas não é entrega: só relatório validado conta no plano.');
end;
$$;

create or replace function public.ai_propose_task_status(p_tarefa uuid, p_situacao text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_t public.tasks;
  v_lab uuid;
  v_novo public.task_status := public._ai_situacao_tarefa(p_situacao);
begin
  if v_novo is null then
    raise exception 'A situação deve ser nao_iniciada, em_andamento ou concluida.';
  end if;
  select * into v_t from public.tasks where id = p_tarefa;
  if not found or not public.can_view_task(p_tarefa) then
    raise exception 'Tarefa não encontrada.';
  end if;
  v_lab := v_t.lab_id;
  perform public._ai_exigir_lab(v_lab);
  if not public.can_edit_task(p_tarefa) then
    raise exception 'Você não pode mudar a situação desta tarefa.' using errcode = '42501';
  end if;
  if v_t.status = v_novo then
    raise exception 'A tarefa já está nessa situação.';
  end if;

  perform public._ai_registrar('propor_status_tarefa', 1);
  return public._ai_proposta('STATUS_TAREFA',
    jsonb_build_object('tarefa', p_tarefa, 'situacao', v_novo),
    format('Mudar a tarefa "%s" para %s.%s', v_t.title, replace(lower(p_situacao), '_', ' '),
      case when v_novo = 'CONCLUIDA'
        then ' Concluir tarefa não é entrega: o plano só avança com relatório validado.' else '' end));
end;
$$;

create or replace function public.ai_confirm_action(p_acao uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_a public.ai_pending_actions;
  v_p jsonb;
  v_escritas integer;
  v_id uuid;
  v_evt public.agenda_events;
  v_lab uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  select * into v_a from public.ai_pending_actions
   where id = p_acao and user_id = v_user
   for update;
  if not found then
    raise exception 'Ação não encontrada.';
  end if;
  if v_a.status <> 'PENDENTE' then
    raise exception 'Esta ação já foi %.', case v_a.status
      when 'CONFIRMADA' then 'confirmada' when 'DESCARTADA' then 'descartada' else 'vencida' end;
  end if;
  if v_a.expires_at <= pg_catalog.now() then
    raise exception 'A ação venceu (10 minutos). Proponha de novo.';
  end if;

  insert into public.ai_usage (user_id, dia, escritas)
  values (v_user, (pg_catalog.now() at time zone 'America/Belem')::date, 1)
  on conflict (user_id, dia) do update set escritas = public.ai_usage.escritas + 1
  returning escritas into v_escritas;
  if v_escritas > 20 then
    raise exception 'Limite diário de ações do assistente atingido (20). Tente amanhã.';
  end if;

  v_p := v_a.payload;
  case v_a.kind
    when 'REUNIAO' then
      perform public._ai_exigir_lab((v_p ->> 'lab')::uuid);
      if (v_p ->> 'inicio')::timestamptz <= pg_catalog.now() then
        raise exception 'Esse horário já passou. Proponha a reunião de novo.';
      end if;
      v_id := public.create_agenda_event(
        (v_p ->> 'lab')::uuid, (v_p ->> 'projeto')::uuid, (v_p ->> 'plano')::uuid,
        'MEETING'::public.agenda_event_kind, v_p ->> 'titulo', null,
        (v_p ->> 'inicio')::timestamptz, (v_p ->> 'fim')::timestamptz, v_p ->> 'local', v_p ->> 'link',
        array(select jsonb_array_elements_text(v_p -> 'participantes')::uuid),
        coalesce(v_p ->> 'chamada', case when v_p ->> 'link' is null then 'NONE' else 'LINK' end),
        true);
      update public.agenda_events set created_via = 'ASSISTENTE' where id = v_id;
      perform public._notify(v_user, (v_p ->> 'lab')::uuid, 'REUNIAO_PELO_ASSISTENTE', 'agenda_events', v_id,
        'Reunião marcada pelo assistente: ' || (v_p ->> 'titulo'), v_a.resumo, 'assistente:' || v_id);

    when 'CANCELAR_REUNIAO' then
      select * into v_evt from public.agenda_events where id = (v_p ->> 'evento')::uuid;
      if not found then
        raise exception 'Reunião não encontrada.';
      end if;
      perform public._ai_exigir_lab(v_evt.lab_id);
      if v_evt.created_by <> v_user then
        raise exception 'Pelo assistente, só dá para cancelar reunião que você mesmo marcou.' using errcode = '42501';
      end if;
      perform public.cancel_agenda_event(v_evt.id);
      v_id := v_evt.id;

    when 'DEMANDA' then
      perform public._ai_exigir_lab((v_p ->> 'lab')::uuid);
      v_id := public.create_lab_demand(
        (v_p ->> 'lab')::uuid, (v_p ->> 'projeto')::uuid, (v_p ->> 'plano')::uuid,
        v_p ->> 'titulo', v_p ->> 'descricao', (v_p ->> 'prioridade')::public.demand_priority,
        (v_p ->> 'prazo')::date, null,
        array(select jsonb_array_elements_text(v_p -> 'responsaveis')::uuid));
      update public.lab_demands set created_via = 'ASSISTENTE' where id = v_id;

    when 'STATUS_DEMANDA' then
      select d.lab_id into v_lab from public.lab_demands d where d.id = (v_p ->> 'demanda')::uuid;
      perform public._ai_exigir_lab(v_lab);
      perform public.update_lab_demand_status((v_p ->> 'demanda')::uuid,
        (v_p ->> 'situacao')::public.demand_status, null);
      v_id := (v_p ->> 'demanda')::uuid;

    when 'STATUS_TAREFA' then
      v_id := (v_p ->> 'tarefa')::uuid;
      select t.lab_id into v_lab from public.tasks t where t.id = v_id;
      perform public._ai_exigir_lab(v_lab);
      if not public.can_edit_task(v_id) then
        raise exception 'Você não pode mudar a situação desta tarefa.' using errcode = '42501';
      end if;
      update public.tasks set status = (v_p ->> 'situacao')::public.task_status where id = v_id;
  end case;

  update public.ai_pending_actions
     set status = 'CONFIRMADA', decided_at = pg_catalog.now(), result_id = v_id
   where id = p_acao;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('mcp', p_acao, 'AI_ACTION_CONFIRMED', v_user, jsonb_build_object(
    'tipo', v_a.kind, 'client_id', (select auth.jwt() ->> 'client_id'), 'resultado', v_id));
  perform public._ai_registrar('confirmar_acao', 1);
  return jsonb_build_object('feito', true, 'resumo', v_a.resumo, 'id', v_id);
end;
$$;

create or replace function public.my_notifications(p_limit integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb)
  from (
    select
      n.id, n.kind, n.title, n.body, n.created_at, n.read_at, n.lab_id,
      case n.ref_table
        when 'report_slots' then (
          select '/planos/' || rs.plan_id || '/relatorios/' || rs.id
          from public.report_slots rs where rs.id = n.ref_id)
        when 'periodic_reports' then '/revisoes/' || n.ref_id
        when 'work_plans' then '/planos/' || n.ref_id
        when 'scholarships' then (
          select '/planos/' || s.plan_id from public.scholarships s where s.id = n.ref_id)
        when 'tasks' then (
          select case
            when t.plan_id is not null then '/planos/' || t.plan_id || '/tarefas?tarefa=' || t.id
            when t.project_id is null then '/lab/' || t.lab_id || '/atividades?tarefa=' || t.id
            else '/lab/' || t.lab_id || '/projetos/' || t.project_id || '/tarefas?tarefa=' || t.id
          end
          from public.tasks t
          where t.id = n.ref_id)
        when 'agenda_events' then (
          select '/agenda?dia=' || to_char(e.starts_at at time zone l.timezone, 'YYYY-MM-DD')
          from public.agenda_events e join public.laboratories l on l.id = e.lab_id
          where e.id = n.ref_id)
        else null
      end as link
    from public.notifications n
    where n.user_id = (select auth.uid())
    order by n.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) x;
$$;

create or replace function public.trg_notify_task_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titulo text;
  v_lab uuid;
  v_quem text;
begin
  if new.profile_id is not distinct from (select auth.uid()) then
    return new;
  end if;
  select t.title, t.lab_id into v_titulo, v_lab
  from public.tasks t
  where t.id = new.task_id;
  select p.full_name into v_quem from public.profiles p where p.id = (select auth.uid());
  perform public._notify(new.profile_id, v_lab, 'TAREFA_ATRIBUIDA', 'tasks', new.task_id,
    'Nova tarefa para você',
    '"' || v_titulo || '"' || coalesce(', atribuída por ' || v_quem, '') || '.',
    'TAREFA_ATRIBUIDA:' || new.task_id);
  return new;
end;
$$;

create or replace function public.comment_task(p_task uuid, p_body text, p_mentions uuid[] default '{}')
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_titulo text;
  v_lab uuid;
  v_autor text;
  m uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  if not public.can_comment_task(p_task) then
    raise exception 'Você não pode comentar nesta tarefa.' using errcode = '42501';
  end if;
  if coalesce(array_length(p_mentions, 1), 0) > 10 then
    raise exception 'Mencione no máximo 10 pessoas por comentário.';
  end if;

  foreach m in array coalesce(p_mentions, '{}') loop
    if m <> v_user and not public._user_can_view_task(p_task, m) then
      raise exception 'Uma das pessoas mencionadas não acompanha esta tarefa.';
    end if;
  end loop;

  insert into public.task_comments (task_id, author_id, body)
  values (p_task, v_user, p_body)
  returning id into v_id;

  select t.title, t.lab_id into v_titulo, v_lab
  from public.tasks t where t.id = p_task;
  select p.full_name into v_autor from public.profiles p where p.id = v_user;

  foreach m in array coalesce(p_mentions, '{}') loop
    if m <> v_user then
      insert into public.task_comment_mentions (comment_id, profile_id) values (v_id, m)
      on conflict do nothing;
      perform public._notify(m, v_lab, 'MENCAO', 'tasks', p_task,
        v_autor || ' mencionou você',
        'Na tarefa "' || v_titulo || '".',
        'MENCAO:' || v_id);
    end if;
  end loop;

  return v_id;
end;
$$;
