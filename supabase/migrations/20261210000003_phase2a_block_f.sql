-- Fase 2A — Bloco F: banco de egressos.
--  F1. memberships ganha left_at, left_reason, left_notes e left_mentor_names (as orientações
--      são encerradas na saída; os nomes ficam guardados para a ficha do egresso).
--  F2. remove_member exige data e motivo; leave_project registra a saída pelo próprio perfil;
--      reactivate_member guarda a saída anterior em membership_history antes de reativar.
--  F3. Vínculos já REMOVED que chegaram a ficar ativos (conforme audit_log) recebem
--      left_at = data de updated_at no fuso do laboratório. Pedidos recusados (PENDING →
--      REMOVED) não viram egressos.
--  F4. Consentimento: profile_private.alumni_contact_consent ("manter meu contato no banco de
--      egressos"), desligado por padrão. Sem ele, o e-mail não aparece.
--  F5. lab_alumni(p_lab) para a tela "Egressos" e export_lab_alumni(p_lab), que registra a
--      exportação CSV em audit_log. Só coordenação e vice (com aal2).

-- ============================================================================
-- F1. Saída no vínculo e histórico
-- ============================================================================
create type public.left_reason as enum ('CONCLUSAO', 'DESLIGAMENTO', 'TRANSFERENCIA', 'OUTRO');

alter table public.memberships
  add column left_at date,
  add column left_reason public.left_reason,
  add column left_notes text,
  add column left_mentor_names text[],
  add constraint memberships_left_notes_chk check (left_notes is null or char_length(left_notes) <= 500);

create index idx_memberships_left on public.memberships (project_id, left_at)
  where status = 'REMOVED' and left_at is not null;

create table public.membership_history (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships(id) on delete cascade,
  project_id uuid not null references public.umbrella_projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz,
  left_at date not null,
  left_reason public.left_reason,
  left_notes text,
  left_mentor_names text[],
  reactivated_at timestamptz not null default now(),
  reactivated_by uuid references public.profiles(id) on delete set null
);

create index idx_membership_history_membership on public.membership_history (membership_id, left_at);

alter table public.membership_history enable row level security;
revoke all on public.membership_history from public, anon, authenticated;
grant select on public.membership_history to authenticated;

create policy membership_history_select on public.membership_history
  for select to authenticated
  using (public.is_project_coordinator(project_id));

-- ============================================================================
-- F3. Vínculos antigos
-- ============================================================================
-- Idempotente: só preenche quem ainda não tem data de saída.
create or replace function public._preencher_saidas_antigas()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  update public.memberships m
     set left_at = (m.updated_at at time zone l.timezone)::date
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
   where up.id = m.project_id
     and m.status = 'REMOVED'::public.membership_status
     and m.left_at is null
     and exists (
       select 1 from public.audit_log a
       where a.table_name = 'memberships'
         and a.record_id = m.id
         and a.new_data ->> 'status' = 'ACTIVE'
     );
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public._preencher_saidas_antigas() from public, anon, authenticated;

-- O "atualizado em" fica como estava: é dele que sai a data de saída.
alter table public.memberships disable trigger trg_memberships_updated_at;
select public._preencher_saidas_antigas();
alter table public.memberships enable trigger trg_memberships_updated_at;

-- ============================================================================
-- F2. Saída, saída pelo próprio perfil e reativação
-- ============================================================================
-- Orientadores da pessoa no projeto, antes de as orientações serem encerradas.
create or replace function public._orientadores_no_projeto(p_project uuid, p_user uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.full_name order by p.full_name), array[]::text[])
  from public.mentorships ms
  join public.profiles p on p.id = ms.mentor_id
  where ms.project_id = p_project and ms.mentee_id = p_user;
$$;

revoke all on function public._orientadores_no_projeto(uuid, uuid) from public, anon, authenticated;

drop function public.remove_member(uuid);

create function public.remove_member(
  p_membership uuid,
  p_left_at date,
  p_reason public.left_reason,
  p_notes text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
  v_active_plans jsonb;
  v_hoje date;
  v_entrada date;
  v_notas text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode remover membros.' using errcode = '42501';
  end if;

  if v_m.status = 'REMOVED'::public.membership_status then
    raise exception 'Esta pessoa já saiu do projeto.';
  end if;

  if p_left_at is null or p_reason is null then
    raise exception 'Informe a data e o motivo da saída.';
  end if;

  select (pg_catalog.now() at time zone l.timezone)::date,
         (v_m.created_at at time zone l.timezone)::date
    into v_hoje, v_entrada
  from public.umbrella_projects up
  join public.laboratories l on l.id = up.lab_id
  where up.id = v_m.project_id;

  if p_left_at > v_hoje then
    raise exception 'A data de saída não pode ser no futuro.';
  end if;
  if p_left_at < v_entrada then
    raise exception 'A data de saída não pode ser anterior à entrada no projeto.';
  end if;
  if v_notas is not null and char_length(v_notas) > 500 then
    raise exception 'A observação sobre a saída pode ter no máximo 500 caracteres.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('id', wp.id, 'title', wp.title, 'status', wp.status)
      order by wp.created_at
    ),
    '[]'::jsonb
  )
  into v_active_plans
  from public.work_plans wp
  where wp.project_id = v_m.project_id
    and wp.researcher_id = v_m.user_id
    and wp.status in ('APPROVED'::public.plan_status, 'SUBMITTED'::public.plan_status);

  if jsonb_array_length(v_active_plans) > 0 then
    return jsonb_build_object('ok', false, 'planos_ativos', v_active_plans);
  end if;

  update public.memberships
     set status = 'REMOVED'::public.membership_status,
         left_at = p_left_at,
         left_reason = p_reason,
         left_notes = v_notas,
         left_mentor_names = public._orientadores_no_projeto(v_m.project_id, v_m.user_id)
   where id = p_membership;

  delete from public.mentorships
   where project_id = v_m.project_id
     and (mentor_id = v_m.user_id or mentee_id = v_m.user_id);

  return jsonb_build_object('ok', true, 'planos_ativos', '[]'::jsonb);
end;
$$;

revoke all on function public.remove_member(uuid, date, public.left_reason, text) from public, anon;
grant execute on function public.remove_member(uuid, date, public.left_reason, text) to authenticated;

-- Mesma regra de 20261204000001 (A5), registrando a saída.
create or replace function public.leave_project(p_project uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_m public.memberships;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para sair do projeto.' using errcode = '42501';
  end if;

  select * into v_m
  from public.memberships
  where project_id = p_project
    and user_id = v_user
    and status <> 'REMOVED'::public.membership_status
  for update;

  if not found then
    raise exception 'Você não possui participação ativa neste projeto.';
  end if;

  if exists (
    select 1
    from public.work_plans wp
    where wp.project_id = p_project
      and wp.researcher_id = v_user
      and wp.status in ('APPROVED'::public.plan_status, 'SUBMITTED'::public.plan_status)
  ) then
    raise exception 'Peça à coordenação para encerrar seu plano antes de sair.';
  end if;

  -- Quem saía antes de ser aprovado não chegou a ser membro: não vira egresso.
  update public.memberships m
     set status = 'REMOVED'::public.membership_status,
         left_at = case when v_m.status = 'ACTIVE'::public.membership_status
                        then (pg_catalog.now() at time zone l.timezone)::date end,
         left_reason = case when v_m.status = 'ACTIVE'::public.membership_status
                            then 'OUTRO'::public.left_reason end,
         left_notes = case when v_m.status = 'ACTIVE'::public.membership_status
                           then 'Saiu pelo próprio perfil.' end,
         left_mentor_names = case when v_m.status = 'ACTIVE'::public.membership_status
                                  then public._orientadores_no_projeto(p_project, v_user) end
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
   where m.id = v_m.id
     and up.id = m.project_id;

  delete from public.mentorships
   where project_id = p_project
     and (mentor_id = v_user or mentee_id = v_user);
end;
$$;

create or replace function public.reactivate_member(p_membership uuid)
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
    raise exception 'Somente a coordenação do projeto pode reativar membros.' using errcode = '42501';
  end if;
  if v_m.status <> 'REMOVED'::public.membership_status then
    raise exception 'Este membro já está ativo ou pendente.';
  end if;

  -- A saída anterior não se perde: vai para o histórico antes de o vínculo voltar a ativo.
  if v_m.left_at is not null then
    insert into public.membership_history (
      membership_id, project_id, user_id, joined_at, left_at, left_reason, left_notes,
      left_mentor_names, reactivated_by
    ) values (
      v_m.id, v_m.project_id, v_m.user_id, v_m.created_at, v_m.left_at, v_m.left_reason,
      v_m.left_notes, v_m.left_mentor_names, (select auth.uid())
    );
  end if;

  update public.memberships
     set status = 'ACTIVE'::public.membership_status,
         left_at = null,
         left_reason = null,
         left_notes = null,
         left_mentor_names = null
   where id = p_membership;
end;
$$;

-- ============================================================================
-- F4. Consentimento para manter o contato
-- ============================================================================
alter table public.profile_private
  add column alumni_contact_consent boolean not null default false;

-- ============================================================================
-- F5. Egressos do laboratório e exportação
-- ============================================================================
create or replace function public.lab_alumni(p_lab uuid)
returns table (
  membership_id uuid,
  profile_id uuid,
  full_name text,
  academic_level public.academic_level,
  avatar_updated_at timestamptz,
  project_id uuid,
  project_code text,
  project_title text,
  role public.member_role,
  joined_at timestamptz,
  left_at date,
  left_reason public.left_reason,
  left_notes text,
  mentor_names text[],
  plan_titles text[],
  plans_completed int,
  validated_reports int,
  last_validated_at timestamptz,
  previous_exits int,
  contact_email text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_lab_coordinator(p_lab) then
    raise exception 'Somente a coordenação do laboratório vê o banco de egressos.' using errcode = '42501';
  end if;

  return query
  select
    m.id,
    m.user_id,
    p.full_name,
    p.academic_level,
    p.avatar_updated_at,
    up.id,
    up.code,
    up.title,
    m.role,
    m.created_at,
    m.left_at,
    m.left_reason,
    m.left_notes,
    coalesce(m.left_mentor_names, array[]::text[]),
    coalesce((
      select array_agg(wp.title order by wp.created_at)
      from public.work_plans wp
      where wp.project_id = up.id and wp.researcher_id = m.user_id
    ), array[]::text[]),
    (
      select count(*)::int from public.work_plans wp
      where wp.project_id = up.id and wp.researcher_id = m.user_id
        and wp.status = 'COMPLETED'::public.plan_status
    ),
    (
      select count(*)::int
      from public.periodic_reports pr
      join public.work_plans wp on wp.id = pr.plan_id
      where wp.project_id = up.id and pr.researcher_id = m.user_id
        and pr.status = 'VALIDATED'::public.report_status
    ),
    (
      select max(rr.created_at)
      from public.report_reviews rr
      join public.periodic_reports pr on pr.id = rr.report_id
      join public.work_plans wp on wp.id = pr.plan_id
      where wp.project_id = up.id and pr.researcher_id = m.user_id
        and rr.action = 'VALIDATE'::public.review_action
    ),
    (
      select count(*)::int from public.membership_history h where h.membership_id = m.id
    ),
    case when coalesce(pp.alumni_contact_consent, false) then u.email::text end
  from public.memberships m
  join public.umbrella_projects up on up.id = m.project_id
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  left join public.profile_private pp on pp.profile_id = m.user_id
  where up.lab_id = p_lab
    and m.status = 'REMOVED'::public.membership_status
    and m.left_at is not null
  order by m.left_at desc, p.full_name;
end;
$$;

revoke all on function public.lab_alumni(uuid) from public, anon;
grant execute on function public.lab_alumni(uuid) to authenticated;

-- Mesmos dados, com o registro da exportação em audit_log (quem, quando e quantas linhas).
create or replace function public.export_lab_alumni(p_lab uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_linhas jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) into v_linhas
  from public.lab_alumni(p_lab) a;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('memberships', p_lab, 'EGRESSOS_EXPORTADOS', (select auth.uid()),
          jsonb_build_object('linhas', jsonb_array_length(v_linhas)));

  return v_linhas;
end;
$$;

revoke all on function public.export_lab_alumni(uuid) from public, anon;
grant execute on function public.export_lab_alumni(uuid) to authenticated;
