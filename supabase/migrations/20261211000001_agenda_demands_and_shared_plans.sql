-- Fase 1E:
--  1. Planos compartilhados (equipes com 2 ou mais encarregados no mesmo trabalho)
--     e atribuição de responsáveis por atividade do cronograma.
--  2. Demandas, avisos/comunicados e compromissos (reuniões, apresentações, seminários)
--     armazenados automaticamente na Agenda unificada do app (com prazos de relatórios).

-- ============================================================================
-- 1. PLANOS COMPARTILHADOS E RESPONSÁVEIS POR ATIVIDADE
-- ============================================================================

create table public.work_plan_members (
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  added_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);

create index idx_work_plan_members_user_plan
  on public.work_plan_members (user_id, plan_id);

alter table public.work_plan_members enable row level security;
revoke all on public.work_plan_members from public, anon, authenticated;
grant select on public.work_plan_members to authenticated;

create table public.schedule_activity_assignees (
  activity_id uuid not null references public.schedule_activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);

create index idx_schedule_activity_assignees_user
  on public.schedule_activity_assignees (user_id, activity_id);

alter table public.schedule_activity_assignees enable row level security;
revoke all on public.schedule_activity_assignees from public, anon, authenticated;
grant select on public.schedule_activity_assignees to authenticated;

-- Helper: o usuário é responsável principal ou co-encarregado do plano?
create or replace function public.is_plan_assignee(
  p_plan uuid,
  p_user uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(p_user, (select auth.uid())) is not null
    and (
      exists (
        select 1
        from public.work_plans wp
        where wp.id = p_plan
          and wp.researcher_id = coalesce(p_user, (select auth.uid()))
      )
      or exists (
        select 1
        from public.work_plan_members wpm
        where wpm.plan_id = p_plan
          and wpm.user_id = coalesce(p_user, (select auth.uid()))
      )
    );
$$;

revoke all on function public.is_plan_assignee(uuid, uuid) from public, anon;
grant execute on function public.is_plan_assignee(uuid, uuid) to authenticated;

-- Auditoria: quem deixa de ser pesquisador ativo do projeto (removido, saiu ou virou revisor)
-- deixa de ser co-encarregado dos planos desse projeto e das atividades deles.
create or replace function public.cleanup_plan_members_on_membership_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'ACTIVE'::public.membership_status
     and old.role = 'RESEARCHER'::public.member_role
     and (new.status <> 'ACTIVE'::public.membership_status
          or new.role <> 'RESEARCHER'::public.member_role) then
    delete from public.schedule_activity_assignees saa
    using public.schedule_activities sa, public.work_plans wp
    where saa.activity_id = sa.id
      and sa.plan_id = wp.id
      and wp.project_id = new.project_id
      and saa.user_id = new.user_id
      and wp.researcher_id <> new.user_id;

    delete from public.work_plan_members wpm
    using public.work_plans wp
    where wpm.plan_id = wp.id
      and wp.project_id = new.project_id
      and wpm.user_id = new.user_id;
  end if;

  return new;
end;
$$;

revoke all on function public.cleanup_plan_members_on_membership_change() from public, anon, authenticated;

create trigger cleanup_plan_members_on_membership_change
  after update of status, role on public.memberships
  for each row execute function public.cleanup_plan_members_on_membership_change();

-- Atualiza supervisão, visualização e edição de planos para reconhecer co-encarregados
create or replace function public.can_supervise_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.work_plans wp
    where wp.id = p_plan
      and not public.is_plan_assignee(wp.id, (select auth.uid()))
      and (
        public.is_project_coordinator(wp.project_id)
        or public.has_project_role(wp.project_id, array['REVIEWER'::public.member_role])
        or (
          public.is_project_member(wp.project_id)
          and exists (
            select 1
            from public.mentorships ms
            where ms.project_id = wp.project_id
              and ms.mentor_id = (select auth.uid())
              and (
                ms.mentee_id = wp.researcher_id
                or exists (
                  select 1
                  from public.work_plan_members wpm
                  where wpm.plan_id = wp.id
                    and wpm.user_id = ms.mentee_id
                )
              )
          )
        )
      )
  );
$$;

create or replace function public.can_view_plan(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_plan_assignee(p_plan, (select auth.uid()))
      or public.can_supervise_plan(p_plan);
$$;

create or replace function public.can_edit_plan_content(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.work_plans wp
    where wp.id = p_plan
      and public.is_plan_assignee(wp.id, (select auth.uid()))
      and wp.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status)
  );
$$;

-- Versão set-based rápida de supervised_plan_ids (mantém orçamento <= 150 ms no job perf)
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

-- RLS de leitura em work_plan_members e schedule_activity_assignees
create policy work_plan_members_select on public.work_plan_members
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy schedule_activity_assignees_select on public.schedule_activity_assignees
  for select to authenticated
  using (
    exists (
      select 1
      from public.schedule_activities sa
      where sa.id = activity_id
        and public.can_view_plan(sa.plan_id)
    )
  );

-- Atualiza políticas de leitura/edição de planos, relatórios, comentários e storage para co-encarregados
drop policy work_plans_select on public.work_plans;
create policy work_plans_select on public.work_plans
  for select to authenticated
  using (
    researcher_id = (select auth.uid())
    or exists (
      select 1
      from public.work_plan_members wpm
      where wpm.plan_id = work_plans.id
        and wpm.user_id = (select auth.uid())
    )
    or id in (select public.supervised_plan_ids())
  );

drop policy work_plans_update on public.work_plans;
create policy work_plans_update on public.work_plans
  for update to authenticated
  using (public.can_edit_plan_content(id))
  with check (public.is_plan_assignee(id, (select auth.uid())));

create or replace function public.enforce_work_plan_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if new.id is distinct from old.id
     or new.project_id is distinct from old.project_id
     or new.researcher_id is distinct from old.researcher_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar identificadores de vínculo do plano de trabalho.';
  end if;

  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.status is distinct from old.status then
    raise exception 'O status do plano só muda pelas ações do sistema (enviar, pedir ajustes, aprovar).';
  end if;

  if public.is_plan_assignee(old.id, v_actor)
     and old.status in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status) then
    if new.report_frequency is distinct from old.report_frequency
       or new.due_weekday is distinct from old.due_weekday
       or new.due_day_of_month is distinct from old.due_day_of_month
       or new.require_image is distinct from old.require_image then
      raise exception 'A frequência dos relatórios e o dia de corte são definidos pelo coordenador na homologação.';
    end if;
    return new;
  end if;

  raise exception 'Sem permissão para alterar este plano de trabalho.';
end;
$$;

drop policy periodic_reports_select on public.periodic_reports;
create policy periodic_reports_select on public.periodic_reports
  for select to authenticated
  using (
    researcher_id = (select auth.uid())
    or exists (
      select 1
      from public.work_plans wp
      where wp.id = periodic_reports.plan_id
        and wp.researcher_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.work_plan_members wpm
      where wpm.plan_id = periodic_reports.plan_id
        and wpm.user_id = (select auth.uid())
    )
    or plan_id in (select public.supervised_plan_ids())
  );

drop policy field_comments_update on public.field_comments;
create policy field_comments_update on public.field_comments
  for update to authenticated
  using (
    author_id = (select auth.uid())
    or public.is_plan_assignee(plan_id, (select auth.uid()))
  )
  with check (
    author_id = (select auth.uid())
    or public.is_plan_assignee(plan_id, (select auth.uid()))
  );

drop policy report_reviews_insert on public.report_reviews;
create policy report_reviews_insert on public.report_reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1 from public.periodic_reports pr
      where pr.id = report_id
        and pr.status = 'SUBMITTED'::public.report_status
        and pr.researcher_id <> (select auth.uid())
        and not public.is_plan_assignee(pr.plan_id, (select auth.uid()))
        and public.can_supervise_plan(pr.plan_id)
    )
  );

-- Atualiza my_plan_permissions
create or replace function public.my_plan_permissions(p_plan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'can_view', public.can_view_plan(p_plan),
    'can_edit', public.can_edit_plan_content(p_plan),
    'can_supervise', public.can_supervise_plan(p_plan),
    'is_owner', public.is_plan_assignee(p_plan, (select auth.uid())),
    'is_primary_owner', exists (select 1 from public.work_plans wp where wp.id = p_plan and wp.researcher_id = (select auth.uid())),
    'is_lab_admin', exists (select 1 from public.work_plans wp where wp.id = p_plan and public.is_project_coordinator(wp.project_id))
  );
$$;

-- Atualiza submit_plan, submit_report, resubmit_report e helpers de evidência para co-encarregados
create or replace function public.submit_plan(p_plan uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_erros jsonb;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.is_plan_assignee(p_plan, (select auth.uid())) then
    raise exception 'Somente um pesquisador encarregado do plano pode enviá-lo.' using errcode = '42501';
  end if;
  if v_plan.status not in ('DRAFT'::public.plan_status, 'NEEDS_REVISION'::public.plan_status) then
    raise exception 'Este plano não pode ser enviado no status atual (%).', v_plan.status;
  end if;

  v_erros := public.validate_plan_snapshot(public.build_plan_snapshot(p_plan));
  if jsonb_array_length(v_erros) > 0 then
    return jsonb_build_object('ok', false, 'erros', v_erros);
  end if;

  update public.work_plans set status = 'SUBMITTED'::public.plan_status where id = p_plan;
  return jsonb_build_object('ok', true, 'erros', '[]'::jsonb);
end;
$$;

create or replace function public.submit_report(
  p_slot uuid,
  p_report_id uuid,
  p_did text,
  p_blocked text default null,
  p_next text default null,
  p_activities jsonb default '[]'::jsonb,
  p_evidences jsonb default '[]'::jsonb,
  p_compose_seconds integer default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_slot public.report_slots;
  v_plan public.work_plans;
  v_did text := btrim(coalesce(p_did, ''));
  v_blocked text := nullif(btrim(coalesce(p_blocked, '')), '');
  v_next text := nullif(btrim(coalesce(p_next, '')), '');
  v_compose integer := case
    when p_compose_seconds between 1 and 7200 then p_compose_seconds
    else null
  end;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para enviar relatórios.' using errcode = '42501';
  end if;

  select * into v_slot
  from public.report_slots
  where id = p_slot
  for update;

  if not found then
    raise exception 'Prazo de relatório não encontrado.';
  end if;

  select * into v_plan
  from public.work_plans
  where id = v_slot.plan_id;

  if not found or not public.is_plan_assignee(v_plan.id, v_user) then
    raise exception 'Somente um pesquisador encarregado do plano pode enviar este relatório.' using errcode = '42501';
  end if;

  if v_plan.status <> 'APPROVED'::public.plan_status then
    raise exception 'Só é possível enviar relatórios para um plano homologado.';
  end if;

  if v_slot.period_start > public.plan_today(v_plan.id) then
    raise exception 'Não é possível enviar relatório de um período que ainda não começou.';
  end if;

  if exists (select 1 from public.periodic_reports where slot_id = p_slot) then
    raise exception 'Já existe um relatório enviado para este prazo.';
  end if;

  if p_report_id is null or exists (select 1 from public.periodic_reports where id = p_report_id) then
    raise exception 'Identificador do relatório inválido ou já utilizado.';
  end if;

  if char_length(v_did) not between 1 and 4000 then
    raise exception 'Preencha "O que fiz" com 1 a 4.000 caracteres.';
  end if;

  if v_blocked is not null and char_length(v_blocked) > 2000 then
    raise exception 'O campo "O que travou" pode ter no máximo 2.000 caracteres.';
  end if;

  if v_next is not null and char_length(v_next) > 2000 then
    raise exception 'O campo "Próximo passo" pode ter no máximo 2.000 caracteres.';
  end if;

  insert into public.periodic_reports (
    id,
    slot_id,
    plan_id,
    researcher_id,
    did_text,
    blocked_text,
    next_text,
    status,
    compose_seconds
  ) values (
    p_report_id,
    v_slot.id,
    v_plan.id,
    v_user,
    v_did,
    v_blocked,
    v_next,
    'SUBMITTED'::public.report_status,
    v_compose
  );

  perform public._replace_report_children(
    p_report_id,
    v_plan.id,
    v_slot.id,
    v_plan.require_image,
    p_activities,
    p_evidences
  );

  return p_report_id;
end;
$$;

create or replace function public.resubmit_report(
  p_report uuid,
  p_did text,
  p_blocked text,
  p_next text,
  p_activities jsonb,
  p_evidences jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_report public.periodic_reports;
  v_plan public.work_plans;
  v_did text := btrim(coalesce(p_did, ''));
  v_blocked text := nullif(btrim(coalesce(p_blocked, '')), '');
  v_next text := nullif(btrim(coalesce(p_next, '')), '');
begin
  if v_user is null then
    raise exception 'Entre na sua conta para reenviar relatórios.' using errcode = '42501';
  end if;

  select * into v_report
  from public.periodic_reports
  where id = p_report
  for update;

  if not found or not public.is_plan_assignee(v_report.plan_id, v_user) then
    raise exception 'Somente um encarregado do plano pode reenviar este relatório.' using errcode = '42501';
  end if;

  if v_report.status <> 'NEEDS_ADJUSTMENT'::public.report_status then
    raise exception 'Só é possível reenviar um relatório que está com ajuste pedido.';
  end if;

  select * into v_plan
  from public.work_plans
  where id = v_report.plan_id;

  if v_plan.status <> 'APPROVED'::public.plan_status then
    raise exception 'Só é possível reenviar relatórios de um plano homologado.';
  end if;

  if char_length(v_did) not between 1 and 4000 then
    raise exception 'Preencha "O que fiz" com 1 a 4.000 caracteres.';
  end if;

  if v_blocked is not null and char_length(v_blocked) > 2000 then
    raise exception 'O campo "O que travou" pode ter no máximo 2.000 caracteres.';
  end if;

  if v_next is not null and char_length(v_next) > 2000 then
    raise exception 'O campo "Próximo passo" pode ter no máximo 2.000 caracteres.';
  end if;

  update public.periodic_reports
     set did_text = v_did,
         blocked_text = v_blocked,
         next_text = v_next,
         researcher_id = v_user,
         status = 'SUBMITTED'::public.report_status,
         resubmitted_at = pg_catalog.now()
   where id = p_report;

  perform public._replace_report_children(
    v_report.id,
    v_report.plan_id,
    v_report.slot_id,
    v_plan.require_image,
    p_activities,
    p_evidences
  );
end;
$$;

create or replace function public.can_insert_evidence_object(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan_id uuid := public.storage_evidence_plan_id(p_name);
  v_slot_id uuid := public.storage_evidence_slot_id(p_name);
begin
  if v_user is null or v_plan_id is null or v_slot_id is null then
    return false;
  end if;

  if not exists (
    select 1
    from public.work_plans wp
    join public.report_slots rs on rs.plan_id = wp.id
    where wp.id = v_plan_id
      and rs.id = v_slot_id
      and public.is_plan_assignee(wp.id, v_user)
      and wp.status = 'APPROVED'::public.plan_status
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.periodic_reports pr
    where pr.slot_id = v_slot_id
      and pr.status <> 'NEEDS_ADJUSTMENT'::public.report_status
  );
end;
$$;

create or replace function public.can_delete_evidence_object(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan_id uuid := public.storage_evidence_plan_id(p_name);
  v_slot_id uuid := public.storage_evidence_slot_id(p_name);
begin
  if v_user is null or v_plan_id is null or v_slot_id is null then
    return false;
  end if;

  if not exists (
    select 1
    from public.work_plans wp
    join public.report_slots rs on rs.plan_id = wp.id
    where wp.id = v_plan_id
      and rs.id = v_slot_id
      and public.is_plan_assignee(wp.id, v_user)
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.report_evidences re
    where re.storage_path = p_name
  );
end;
$$;

-- RPCs para gerenciar equipe de encarregados do plano e responsáveis por atividade
create or replace function public.add_plan_member(p_plan uuid, p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_plan public.work_plans;
begin
  if v_actor is null then
    raise exception 'Entre na sua conta para gerenciar a equipe do plano.' using errcode = '42501';
  end if;

  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found then
    raise exception 'Plano de trabalho não encontrado.';
  end if;

  if not (
    public.is_project_coordinator(v_plan.project_id)
    or public.can_edit_plan_content(v_plan.id)
  ) then
    raise exception 'Sem permissão para alterar os encarregados deste plano.' using errcode = '42501';
  end if;

  if p_user is null or p_user = v_plan.researcher_id then
    raise exception 'Esta pessoa já é o responsável principal do plano.';
  end if;

  if not exists (
    select 1
    from public.memberships m
    where m.project_id = v_plan.project_id
      and m.user_id = p_user
      and m.status = 'ACTIVE'::public.membership_status
      and m.role = 'RESEARCHER'::public.member_role
  ) then
    raise exception 'Só é possível adicionar pesquisadores ativos do mesmo projeto como co-encarregados.';
  end if;

  insert into public.work_plan_members (plan_id, user_id, added_by)
  values (p_plan, p_user, v_actor)
  on conflict (plan_id, user_id) do nothing;
end;
$$;

create or replace function public.remove_plan_member(p_plan uuid, p_user uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_plan public.work_plans;
begin
  if v_actor is null then
    raise exception 'Entre na sua conta para gerenciar a equipe do plano.' using errcode = '42501';
  end if;

  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found then
    raise exception 'Plano de trabalho não encontrado.';
  end if;

  if not (
    public.is_project_coordinator(v_plan.project_id)
    or public.can_edit_plan_content(v_plan.id)
  ) then
    raise exception 'Sem permissão para alterar os encarregados deste plano.' using errcode = '42501';
  end if;

  if p_user = v_plan.researcher_id then
    raise exception 'Não é possível remover o responsável principal do plano.';
  end if;

  delete from public.schedule_activity_assignees saa
  where saa.user_id = p_user
    and exists (
      select 1
      from public.schedule_activities sa
      where sa.id = saa.activity_id
        and sa.plan_id = p_plan
    );

  delete from public.work_plan_members
  where plan_id = p_plan
    and user_id = p_user;
end;
$$;

create or replace function public.set_activity_assignees(
  p_activity uuid,
  p_user_ids uuid[]
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_plan public.work_plans;
  v_uid uuid;
begin
  if v_actor is null then
    raise exception 'Entre na sua conta para atribuir tarefas.' using errcode = '42501';
  end if;

  select wp.* into v_plan
  from public.schedule_activities sa
  join public.work_plans wp on wp.id = sa.plan_id
  where sa.id = p_activity;

  if not found then
    raise exception 'Atividade do cronograma não encontrada.';
  end if;

  if not (
    public.is_project_coordinator(v_plan.project_id)
    or public.can_edit_plan_content(v_plan.id)
  ) then
    raise exception 'Sem permissão para atribuir responsáveis a esta atividade.' using errcode = '42501';
  end if;

  delete from public.schedule_activity_assignees
  where activity_id = p_activity;

  if p_user_ids is not null then
    foreach v_uid in array p_user_ids loop
      if v_uid is null then
        continue;
      end if;
      if not public.is_plan_assignee(v_plan.id, v_uid) then
        raise exception 'Cada responsável da atividade precisa fazer parte da equipe do plano.';
      end if;
      insert into public.schedule_activity_assignees (activity_id, user_id)
      values (p_activity, v_uid)
      on conflict (activity_id, user_id) do nothing;
    end loop;
  end if;
end;
$$;

create or replace function public.list_project_researchers(p_project uuid)
returns table (
  user_id uuid,
  full_name text,
  academic_level public.academic_level
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id as user_id,
    p.full_name,
    p.academic_level
  from public.memberships m
  join public.profiles p on p.id = m.user_id
  where m.project_id = p_project
    and m.status = 'ACTIVE'::public.membership_status
    and m.role = 'RESEARCHER'::public.member_role
    and (
      public.is_project_coordinator(p_project)
      or public.is_project_member(p_project)
    )
  order by p.full_name;
$$;

revoke all on function public.add_plan_member(uuid, uuid) from public, anon;
grant execute on function public.add_plan_member(uuid, uuid) to authenticated;

revoke all on function public.remove_plan_member(uuid, uuid) from public, anon;
grant execute on function public.remove_plan_member(uuid, uuid) to authenticated;

revoke all on function public.set_activity_assignees(uuid, uuid[]) from public, anon;
grant execute on function public.set_activity_assignees(uuid, uuid[]) to authenticated;

revoke all on function public.list_project_researchers(uuid) from public, anon;
grant execute on function public.list_project_researchers(uuid) to authenticated;

-- ============================================================================
-- 2. DEMANDAS, AVISOS E EVENTOS (REUNIÕES / APRESENTAÇÕES) -> AGENDA AUTOMÁTICA
-- ============================================================================

create type public.demand_status as enum (
  'OPEN',
  'IN_PROGRESS',
  'DONE',
  'CANCELLED'
);

create type public.demand_priority as enum (
  'NORMAL',
  'HIGH',
  'URGENT'
);

create type public.announcement_severity as enum (
  'INFO',
  'IMPORTANT',
  'URGENT'
);

create type public.agenda_event_kind as enum (
  'MEETING',
  'PRESENTATION',
  'DEADLINE',
  'SEMINAR',
  'OTHER'
);

-- Helper: o usuário participa do laboratório (coordenação/vice ou membro ativo de algum projeto)?
create or replace function public.is_lab_participant(p_lab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.is_lab_coordinator(p_lab)
    or exists (
      select 1
      from public.umbrella_projects up
      join public.memberships m on m.project_id = up.id
      where up.lab_id = p_lab
        and m.user_id = (select auth.uid())
        and m.status = 'ACTIVE'::public.membership_status
    );
$$;

-- Helper: o usuário pode criar demandas, avisos e compromissos neste laboratório/projeto?
-- Regra acordada: coordenação, vice-coordenação, revisores ativos ou orientadores do projeto.
create or replace function public.can_create_lab_activity(
  p_lab uuid,
  p_project uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when p_lab is null then false
      when p_project is null then public.is_lab_coordinator(p_lab)
      else exists (
        select 1
        from public.umbrella_projects up
        where up.id = p_project
          and up.lab_id = p_lab
          and (
            public.is_lab_coordinator(p_lab)
            or public.has_project_role(p_project, array['REVIEWER'::public.member_role])
            or (
              public.is_project_member(p_project)
              and exists (
                select 1
                from public.mentorships ms
                where ms.project_id = p_project
                  and ms.mentor_id = (select auth.uid())
              )
            )
          )
      )
    end;
$$;

revoke all on function public.is_lab_participant(uuid) from public, anon;
grant execute on function public.is_lab_participant(uuid) to authenticated;

revoke all on function public.can_create_lab_activity(uuid, uuid) from public, anon;
grant execute on function public.can_create_lab_activity(uuid, uuid) to authenticated;

-- 2.1 Demandas
create table public.lab_demands (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.laboratories(id) on delete cascade,
  project_id uuid references public.umbrella_projects(id) on delete cascade,
  plan_id uuid references public.work_plans(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text check (description is null or char_length(description) <= 4000),
  priority public.demand_priority not null default 'NORMAL',
  status public.demand_status not null default 'OPEN',
  due_date date not null,
  due_time time,
  completed_at timestamptz,
  completed_by uuid references public.profiles(id),
  completion_note text check (completion_note is null or char_length(completion_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_lab_demands_lab_due on public.lab_demands (lab_id, due_date);
create index idx_lab_demands_project_due on public.lab_demands (project_id, due_date) where project_id is not null;
create index idx_lab_demands_created_by on public.lab_demands (created_by);

create trigger trg_lab_demands_updated_at
  before update on public.lab_demands
  for each row execute function public.set_updated_at();

create table public.lab_demand_assignees (
  demand_id uuid not null references public.lab_demands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (demand_id, user_id)
);

create index idx_lab_demand_assignees_user on public.lab_demand_assignees (user_id, demand_id);

alter table public.lab_demands enable row level security;
revoke all on public.lab_demands from public, anon, authenticated;
grant select on public.lab_demands to authenticated;

alter table public.lab_demand_assignees enable row level security;
revoke all on public.lab_demand_assignees from public, anon, authenticated;
grant select on public.lab_demand_assignees to authenticated;

create or replace function public.can_view_demand(p_demand uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lab_demands d
    where d.id = p_demand
      and (
        d.created_by = (select auth.uid())
        or public.is_lab_coordinator(d.lab_id)
        or (d.project_id is not null and public.can_create_lab_activity(d.lab_id, d.project_id))
        or exists (
          select 1
          from public.lab_demand_assignees a
          where a.demand_id = d.id
            and a.user_id = (select auth.uid())
        )
        or (
          not exists (select 1 from public.lab_demand_assignees a where a.demand_id = d.id)
          and (
            (d.project_id is not null and public.is_project_member(d.project_id))
            or (d.project_id is null and public.is_lab_participant(d.lab_id))
          )
        )
      )
  );
$$;

revoke all on function public.can_view_demand(uuid) from public, anon;
grant execute on function public.can_view_demand(uuid) to authenticated;

create policy lab_demands_select on public.lab_demands
  for select to authenticated
  using (public.can_view_demand(id));

create policy lab_demand_assignees_select on public.lab_demand_assignees
  for select to authenticated
  using (public.can_view_demand(demand_id));

-- 2.2 Avisos / Comunicados
create table public.lab_announcements (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.laboratories(id) on delete cascade,
  project_id uuid references public.umbrella_projects(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  severity public.announcement_severity not null default 'INFO',
  reference_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_lab_announcements_lab_created on public.lab_announcements (lab_id, created_at desc);
create index idx_lab_announcements_ref_date on public.lab_announcements (lab_id, reference_date) where reference_date is not null;

create trigger trg_lab_announcements_updated_at
  before update on public.lab_announcements
  for each row execute function public.set_updated_at();

create table public.lab_announcement_targets (
  announcement_id uuid not null references public.lab_announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (announcement_id, user_id)
);

create index idx_lab_announcement_targets_user on public.lab_announcement_targets (user_id, announcement_id);

create table public.lab_announcement_reads (
  announcement_id uuid not null references public.lab_announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

create index idx_lab_announcement_reads_user on public.lab_announcement_reads (user_id, announcement_id);

alter table public.lab_announcements enable row level security;
revoke all on public.lab_announcements from public, anon, authenticated;
grant select on public.lab_announcements to authenticated;

alter table public.lab_announcement_targets enable row level security;
revoke all on public.lab_announcement_targets from public, anon, authenticated;
grant select on public.lab_announcement_targets to authenticated;

alter table public.lab_announcement_reads enable row level security;
revoke all on public.lab_announcement_reads from public, anon, authenticated;
grant select on public.lab_announcement_reads to authenticated;

create or replace function public.can_view_announcement(p_announcement uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lab_announcements a
    where a.id = p_announcement
      and (
        a.created_by = (select auth.uid())
        or public.is_lab_coordinator(a.lab_id)
        or (a.project_id is not null and public.can_create_lab_activity(a.lab_id, a.project_id))
        or exists (
          select 1
          from public.lab_announcement_targets t
          where t.announcement_id = a.id
            and t.user_id = (select auth.uid())
        )
        or (
          not exists (select 1 from public.lab_announcement_targets t where t.announcement_id = a.id)
          and (
            (a.project_id is not null and public.is_project_member(a.project_id))
            or (a.project_id is null and public.is_lab_participant(a.lab_id))
          )
        )
      )
  );
$$;

revoke all on function public.can_view_announcement(uuid) from public, anon;
grant execute on function public.can_view_announcement(uuid) to authenticated;

create policy lab_announcements_select on public.lab_announcements
  for select to authenticated
  using (public.can_view_announcement(id));

create policy lab_announcement_targets_select on public.lab_announcement_targets
  for select to authenticated
  using (public.can_view_announcement(announcement_id));

create policy lab_announcement_reads_select on public.lab_announcement_reads
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.lab_announcements a
      where a.id = announcement_id
        and (
          a.created_by = (select auth.uid())
          or public.is_lab_coordinator(a.lab_id)
        )
    )
  );

-- 2.3 Eventos da Agenda (reuniões, apresentações, seminários, entregas)
create table public.agenda_events (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.laboratories(id) on delete cascade,
  project_id uuid references public.umbrella_projects(id) on delete cascade,
  plan_id uuid references public.work_plans(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  kind public.agenda_event_kind not null default 'MEETING',
  title text not null check (char_length(btrim(title)) between 3 and 160),
  description text check (description is null or char_length(description) <= 4000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (location is null or char_length(location) <= 240),
  meeting_url text check (meeting_url is null or meeting_url ~ '^https://\S+'),
  cancelled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agenda_events_end_after_start_chk check (
    ends_at is null or ends_at >= starts_at
  )
);

create index idx_agenda_events_lab_starts on public.agenda_events (lab_id, starts_at) where not cancelled;
create index idx_agenda_events_project_starts on public.agenda_events (project_id, starts_at) where project_id is not null and not cancelled;

create trigger trg_agenda_events_updated_at
  before update on public.agenda_events
  for each row execute function public.set_updated_at();

create table public.agenda_event_participants (
  event_id uuid not null references public.agenda_events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (event_id, user_id)
);

create index idx_agenda_event_participants_user on public.agenda_event_participants (user_id, event_id);

alter table public.agenda_events enable row level security;
revoke all on public.agenda_events from public, anon, authenticated;
grant select on public.agenda_events to authenticated;

alter table public.agenda_event_participants enable row level security;
revoke all on public.agenda_event_participants from public, anon, authenticated;
grant select on public.agenda_event_participants to authenticated;

create or replace function public.can_view_agenda_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.agenda_events e
    where e.id = p_event
      and (
        e.created_by = (select auth.uid())
        or public.is_lab_coordinator(e.lab_id)
        or (e.project_id is not null and public.can_create_lab_activity(e.lab_id, e.project_id))
        or exists (
          select 1
          from public.agenda_event_participants p
          where p.event_id = e.id
            and p.user_id = (select auth.uid())
        )
        or (
          not exists (select 1 from public.agenda_event_participants p where p.event_id = e.id)
          and (
            (e.project_id is not null and public.is_project_member(e.project_id))
            or (e.project_id is null and public.is_lab_participant(e.lab_id))
          )
        )
      )
  );
$$;

revoke all on function public.can_view_agenda_event(uuid) from public, anon;
grant execute on function public.can_view_agenda_event(uuid) to authenticated;

create policy agenda_events_select on public.agenda_events
  for select to authenticated
  using (public.can_view_agenda_event(id));

create policy agenda_event_participants_select on public.agenda_event_participants
  for select to authenticated
  using (public.can_view_agenda_event(event_id));

-- ============================================================================
-- 3. RPCs DE ESCRITA E CONSULTA DA AGENDA, DEMANDAS E AVISOS
-- ============================================================================

-- Valida se um destinatário pertence ao laboratório ou ao projeto
create or replace function public._user_belongs_to_scope(
  p_user uuid,
  p_lab uuid,
  p_project uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_user is not null
    and (
      exists (
        select 1
        from public.laboratories l
        where l.id = p_lab
          and p_user in (l.coordinator_id, l.vice_coordinator_id)
      )
      or (
        p_project is not null
        and exists (
          select 1
          from public.memberships m
          where m.project_id = p_project
            and m.user_id = p_user
            and m.status = 'ACTIVE'::public.membership_status
        )
      )
      or (
        p_project is null
        and exists (
          select 1
          from public.umbrella_projects up
          join public.memberships m on m.project_id = up.id
          where up.lab_id = p_lab
            and m.user_id = p_user
            and m.status = 'ACTIVE'::public.membership_status
        )
      )
    );
$$;

revoke all on function public._user_belongs_to_scope(uuid, uuid, uuid) from public, anon, authenticated;

-- Lista pessoas disponíveis no laboratório/projeto para atribuição de demandas, avisos e eventos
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
        else 'Pesquisador(a)'
      end as role_label,
      case m.role
        when 'REVIEWER'::public.member_role then 2
        else 3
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

revoke all on function public.list_lab_people(uuid, uuid) from public, anon;
grant execute on function public.list_lab_people(uuid, uuid) to authenticated;

-- Escopos em que o usuário atual pode criar demandas, avisos e compromissos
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
      (uid.me in (l.coordinator_id, l.vice_coordinator_id)) as can_lab_wide
    from public.laboratories l
    cross join uid
    where uid.me in (l.coordinator_id, l.vice_coordinator_id)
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

-- Criar demanda
create or replace function public.create_lab_demand(
  p_lab uuid,
  p_project uuid default null,
  p_plan uuid default null,
  p_title text default '',
  p_description text default null,
  p_priority public.demand_priority default 'NORMAL',
  p_due_date date default null,
  p_due_time time default null,
  p_assignee_ids uuid[] default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_project uuid := p_project;
  v_id uuid;
  v_uid uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para criar demandas.' using errcode = '42501';
  end if;

  if p_plan is not null then
    select wp.project_id into v_project
    from public.work_plans wp
    join public.umbrella_projects up on up.id = wp.project_id
    where wp.id = p_plan and up.lab_id = p_lab;
    if not found then
      raise exception 'Plano de trabalho não pertence ao laboratório informado.';
    end if;
  end if;

  if not public.can_create_lab_activity(p_lab, v_project) then
    raise exception 'Sem permissão para criar demandas neste laboratório ou projeto.' using errcode = '42501';
  end if;

  if char_length(v_title) not between 3 and 160 then
    raise exception 'Informe um título entre 3 e 160 caracteres.';
  end if;

  if p_due_date is null then
    raise exception 'Informe a data limite da demanda.';
  end if;

  if v_desc is not null and char_length(v_desc) > 4000 then
    raise exception 'A descrição da demanda pode ter no máximo 4.000 caracteres.';
  end if;

  insert into public.lab_demands (
    lab_id, project_id, plan_id, created_by, title, description, priority, due_date, due_time
  ) values (
    p_lab, v_project, p_plan, v_user, v_title, v_desc, coalesce(p_priority, 'NORMAL'), p_due_date, p_due_time
  )
  returning id into v_id;

  if p_assignee_ids is not null then
    foreach v_uid in array p_assignee_ids loop
      if v_uid is null then
        continue;
      end if;
      if not public._user_belongs_to_scope(v_uid, p_lab, v_project) then
        raise exception 'Cada encarregado precisa fazer parte do laboratório ou projeto escolhido.';
      end if;
      insert into public.lab_demand_assignees (demand_id, user_id)
      values (v_id, v_uid)
      on conflict (demand_id, user_id) do nothing;
    end loop;
  end if;

  return v_id;
end;
$$;

create or replace function public.update_lab_demand_status(
  p_demand uuid,
  p_status public.demand_status,
  p_completion_note text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_demand public.lab_demands;
  v_is_manager boolean;
  v_is_assignee boolean;
  v_note text := nullif(btrim(coalesce(p_completion_note, '')), '');
begin
  if v_user is null then
    raise exception 'Entre na sua conta para atualizar demandas.' using errcode = '42501';
  end if;

  select * into v_demand from public.lab_demands where id = p_demand for update;
  if not found then
    raise exception 'Demanda não encontrada.';
  end if;

  v_is_manager :=
    v_demand.created_by = v_user
    or public.is_lab_coordinator(v_demand.lab_id)
    or (v_demand.project_id is not null and public.can_create_lab_activity(v_demand.lab_id, v_demand.project_id));

  v_is_assignee :=
    exists (
      select 1 from public.lab_demand_assignees a
      where a.demand_id = p_demand and a.user_id = v_user
    )
    or (
      not exists (select 1 from public.lab_demand_assignees a where a.demand_id = p_demand)
      and (
        (v_demand.project_id is not null and public.is_project_member(v_demand.project_id))
        or (v_demand.project_id is null and public.is_lab_participant(v_demand.lab_id))
      )
    );

  if not v_is_manager and not v_is_assignee then
    raise exception 'Sem permissão para atualizar esta demanda.' using errcode = '42501';
  end if;

  if p_status = 'CANCELLED'::public.demand_status and not v_is_manager then
    raise exception 'Somente quem criou ou a coordenação pode cancelar uma demanda.' using errcode = '42501';
  end if;

  if v_note is not null and char_length(v_note) > 2000 then
    raise exception 'A observação pode ter no máximo 2.000 caracteres.';
  end if;

  update public.lab_demands
     set status = p_status,
         completed_at = case when p_status = 'DONE'::public.demand_status then pg_catalog.now() else null end,
         completed_by = case when p_status = 'DONE'::public.demand_status then v_user else null end,
         completion_note = case when p_status = 'DONE'::public.demand_status then coalesce(v_note, completion_note) else null end
   where id = p_demand;
end;
$$;

create or replace function public.delete_lab_demand(p_demand uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_demand public.lab_demands;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  select * into v_demand from public.lab_demands where id = p_demand;
  if not found then
    return;
  end if;

  if v_demand.created_by <> v_user and not public.is_lab_coordinator(v_demand.lab_id) then
    raise exception 'Somente quem criou ou a coordenação pode excluir esta demanda.' using errcode = '42501';
  end if;

  delete from public.lab_demands where id = p_demand;
end;
$$;

-- Criar aviso e registrar ciência
create or replace function public.create_lab_announcement(
  p_lab uuid,
  p_project uuid default null,
  p_title text default '',
  p_body text default '',
  p_severity public.announcement_severity default 'INFO',
  p_reference_date date default null,
  p_target_user_ids uuid[] default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
  v_uid uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para enviar avisos.' using errcode = '42501';
  end if;

  if not public.can_create_lab_activity(p_lab, p_project) then
    raise exception 'Sem permissão para enviar avisos neste laboratório ou projeto.' using errcode = '42501';
  end if;

  if char_length(v_title) not between 3 and 160 then
    raise exception 'Informe um título entre 3 e 160 caracteres.';
  end if;

  if char_length(v_body) not between 1 and 4000 then
    raise exception 'Escreva o texto do aviso (até 4.000 caracteres).';
  end if;

  insert into public.lab_announcements (
    lab_id, project_id, created_by, title, body, severity, reference_date
  ) values (
    p_lab, p_project, v_user, v_title, v_body, coalesce(p_severity, 'INFO'), p_reference_date
  )
  returning id into v_id;

  if p_target_user_ids is not null then
    foreach v_uid in array p_target_user_ids loop
      if v_uid is null then
        continue;
      end if;
      if not public._user_belongs_to_scope(v_uid, p_lab, p_project) then
        raise exception 'Cada destinatário precisa fazer parte do laboratório ou projeto escolhido.';
      end if;
      insert into public.lab_announcement_targets (announcement_id, user_id)
      values (v_id, v_uid)
      on conflict (announcement_id, user_id) do nothing;
    end loop;
  end if;

  -- Quem enviou já fica marcado como ciente
  insert into public.lab_announcement_reads (announcement_id, user_id)
  values (v_id, v_user)
  on conflict (announcement_id, user_id) do nothing;

  return v_id;
end;
$$;

create or replace function public.mark_announcement_read(p_announcement uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  if not public.can_view_announcement(p_announcement) then
    raise exception 'Aviso não encontrado.' using errcode = '42501';
  end if;

  insert into public.lab_announcement_reads (announcement_id, user_id)
  values (p_announcement, v_user)
  on conflict (announcement_id, user_id) do nothing;
end;
$$;

create or replace function public.delete_lab_announcement(p_announcement uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ann public.lab_announcements;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  select * into v_ann from public.lab_announcements where id = p_announcement;
  if not found then
    return;
  end if;

  if v_ann.created_by <> v_user and not public.is_lab_coordinator(v_ann.lab_id) then
    raise exception 'Somente quem enviou ou a coordenação pode remover este aviso.' using errcode = '42501';
  end if;

  delete from public.lab_announcements where id = p_announcement;
end;
$$;

-- Criar e cancelar compromisso/reunião/apresentação
create or replace function public.create_agenda_event(
  p_lab uuid,
  p_project uuid default null,
  p_plan uuid default null,
  p_kind public.agenda_event_kind default 'MEETING',
  p_title text default '',
  p_description text default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_location text default null,
  p_meeting_url text default null,
  p_participant_ids uuid[] default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_loc text := nullif(btrim(coalesce(p_location, '')), '');
  v_url text := nullif(btrim(coalesce(p_meeting_url, '')), '');
  v_project uuid := p_project;
  v_id uuid;
  v_uid uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para agendar compromissos.' using errcode = '42501';
  end if;

  if p_plan is not null then
    select wp.project_id into v_project
    from public.work_plans wp
    join public.umbrella_projects up on up.id = wp.project_id
    where wp.id = p_plan and up.lab_id = p_lab;
    if not found then
      raise exception 'Plano de trabalho não pertence ao laboratório informado.';
    end if;
  end if;

  if not public.can_create_lab_activity(p_lab, v_project) then
    raise exception 'Sem permissão para marcar compromissos neste laboratório ou projeto.' using errcode = '42501';
  end if;

  if char_length(v_title) not between 3 and 160 then
    raise exception 'Informe um título entre 3 e 160 caracteres.';
  end if;

  if p_starts_at is null then
    raise exception 'Informe a data e o horário de início.';
  end if;

  if p_ends_at is not null and p_ends_at < p_starts_at then
    raise exception 'O horário de término precisa ser depois do início.';
  end if;

  if v_url is not null and v_url !~ '^https://\S+' then
    raise exception 'O link da reunião precisa começar com https://.';
  end if;

  insert into public.agenda_events (
    lab_id, project_id, plan_id, created_by, kind, title, description,
    starts_at, ends_at, location, meeting_url
  ) values (
    p_lab, v_project, p_plan, v_user, coalesce(p_kind, 'MEETING'), v_title, v_desc,
    p_starts_at, p_ends_at, v_loc, v_url
  )
  returning id into v_id;

  if p_participant_ids is not null then
    foreach v_uid in array p_participant_ids loop
      if v_uid is null then
        continue;
      end if;
      if not public._user_belongs_to_scope(v_uid, p_lab, v_project) then
        raise exception 'Cada participante precisa fazer parte do laboratório ou projeto escolhido.';
      end if;
      insert into public.agenda_event_participants (event_id, user_id)
      values (v_id, v_uid)
      on conflict (event_id, user_id) do nothing;
    end loop;
  end if;

  return v_id;
end;
$$;

create or replace function public.cancel_agenda_event(p_event uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_evt public.agenda_events;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  select * into v_evt from public.agenda_events where id = p_event for update;
  if not found then
    return;
  end if;

  if v_evt.created_by <> v_user and not public.is_lab_coordinator(v_evt.lab_id) then
    raise exception 'Somente quem marcou ou a coordenação pode cancelar este compromisso.' using errcode = '42501';
  end if;

  update public.agenda_events set cancelled = true where id = p_event;
end;
$$;

-- Listagem detalhada de demandas visíveis
create or replace function public.list_my_demands(p_lab uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'lab_id', d.lab_id,
        'lab_name', l.name,
        'lab_timezone', l.timezone,
        'project_id', d.project_id,
        'project_code', up.code,
        'project_title', up.title,
        'plan_id', d.plan_id,
        'created_by', d.created_by,
        'creator_name', creator.full_name,
        'title', d.title,
        'description', d.description,
        'priority', d.priority,
        'status', d.status,
        'due_date', d.due_date,
        'due_time', to_char(d.due_time, 'HH24:MI'),
        'completed_at', d.completed_at,
        'completed_by_name', completer.full_name,
        'completion_note', d.completion_note,
        'created_at', d.created_at,
        'can_manage', (
          d.created_by = (select auth.uid())
          or public.is_lab_coordinator(d.lab_id)
          or (d.project_id is not null and public.can_create_lab_activity(d.lab_id, d.project_id))
        ),
        'assignees', coalesce((
          select jsonb_agg(jsonb_build_object(
            'user_id', p.id,
            'full_name', p.full_name,
            'academic_level', p.academic_level
          ) order by p.full_name)
          from public.lab_demand_assignees a
          join public.profiles p on p.id = a.user_id
          where a.demand_id = d.id
        ), '[]'::jsonb)
      )
      order by
        case d.status
          when 'OPEN'::public.demand_status then 1
          when 'IN_PROGRESS'::public.demand_status then 2
          when 'DONE'::public.demand_status then 3
          else 4
        end,
        d.due_date asc,
        d.created_at desc
    )
    from public.lab_demands d
    join public.laboratories l on l.id = d.lab_id
    left join public.umbrella_projects up on up.id = d.project_id
    join public.profiles creator on creator.id = d.created_by
    left join public.profiles completer on completer.id = d.completed_by
    where (p_lab is null or d.lab_id = p_lab)
      and public.can_view_demand(d.id)
  ), '[]'::jsonb);
$$;

-- Listagem detalhada de avisos visíveis (com flag is_read e contagem de ciência)
create or replace function public.list_my_announcements(p_lab uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'lab_id', a.lab_id,
        'lab_name', l.name,
        'lab_timezone', l.timezone,
        'project_id', a.project_id,
        'project_code', up.code,
        'project_title', up.title,
        'created_by', a.created_by,
        'creator_name', creator.full_name,
        'title', a.title,
        'body', a.body,
        'severity', a.severity,
        'reference_date', a.reference_date,
        'created_at', a.created_at,
        'is_read', exists (
          select 1
          from public.lab_announcement_reads r
          where r.announcement_id = a.id
            and r.user_id = (select auth.uid())
        ),
        'read_count', (
          select count(*)::int
          from public.lab_announcement_reads r
          where r.announcement_id = a.id
        ),
        'can_manage', (
          a.created_by = (select auth.uid())
          or public.is_lab_coordinator(a.lab_id)
        ),
        'targets', coalesce((
          select jsonb_agg(jsonb_build_object(
            'user_id', p.id,
            'full_name', p.full_name
          ) order by p.full_name)
          from public.lab_announcement_targets t
          join public.profiles p on p.id = t.user_id
          where t.announcement_id = a.id
        ), '[]'::jsonb)
      )
      order by a.created_at desc
    )
    from public.lab_announcements a
    join public.laboratories l on l.id = a.lab_id
    left join public.umbrella_projects up on up.id = a.project_id
    join public.profiles creator on creator.id = a.created_by
    where (p_lab is null or a.lab_id = p_lab)
      and public.can_view_announcement(a.id)
  ), '[]'::jsonb);
$$;

-- Consulta unificada da Agenda: eventos + demandas + avisos com data + prazos de relatórios
create or replace function public.my_agenda_items(
  p_from date,
  p_to date,
  p_lab uuid default null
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
      null::text as link_to
    from public.agenda_events e
    join public.laboratories l on l.id = e.lab_id
    left join public.umbrella_projects up on up.id = e.project_id
    join public.profiles creator on creator.id = e.created_by
    where not e.cancelled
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
      null::text as link_to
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
      null::text as link_to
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
      '/planos/' || wp.id::text || '/relatorios/' || rs.id::text as link_to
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
        'link_to', i.link_to
      )
      order by i.agenda_date asc, i.starts_at asc nulls last, i.title asc
    )
    from items i
  ), '[]'::jsonb);
$$;

revoke all on function public.create_lab_demand(uuid, uuid, uuid, text, text, public.demand_priority, date, time, uuid[]) from public, anon;
grant execute on function public.create_lab_demand(uuid, uuid, uuid, text, text, public.demand_priority, date, time, uuid[]) to authenticated;

revoke all on function public.update_lab_demand_status(uuid, public.demand_status, text) from public, anon;
grant execute on function public.update_lab_demand_status(uuid, public.demand_status, text) to authenticated;

revoke all on function public.delete_lab_demand(uuid) from public, anon;
grant execute on function public.delete_lab_demand(uuid) to authenticated;

revoke all on function public.create_lab_announcement(uuid, uuid, text, text, public.announcement_severity, date, uuid[]) from public, anon;
grant execute on function public.create_lab_announcement(uuid, uuid, text, text, public.announcement_severity, date, uuid[]) to authenticated;

revoke all on function public.mark_announcement_read(uuid) from public, anon;
grant execute on function public.mark_announcement_read(uuid) to authenticated;

revoke all on function public.delete_lab_announcement(uuid) from public, anon;
grant execute on function public.delete_lab_announcement(uuid) to authenticated;

revoke all on function public.create_agenda_event(uuid, uuid, uuid, public.agenda_event_kind, text, text, timestamptz, timestamptz, text, text, uuid[]) from public, anon;
grant execute on function public.create_agenda_event(uuid, uuid, uuid, public.agenda_event_kind, text, text, timestamptz, timestamptz, text, text, uuid[]) to authenticated;

revoke all on function public.cancel_agenda_event(uuid) from public, anon;
grant execute on function public.cancel_agenda_event(uuid) to authenticated;

revoke all on function public.list_my_demands(uuid) from public, anon;
grant execute on function public.list_my_demands(uuid) to authenticated;

revoke all on function public.list_my_announcements(uuid) from public, anon;
grant execute on function public.list_my_announcements(uuid) to authenticated;

revoke all on function public.my_agenda_items(date, date, uuid) from public, anon;
grant execute on function public.my_agenda_items(date, date, uuid) to authenticated;
