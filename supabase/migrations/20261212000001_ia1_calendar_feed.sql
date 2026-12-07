-- Fase 2A — IA-1: feed de calendário (ICS) por assinatura e tarefas na agenda.
--
--  - my_agenda_items ganha as TAREFAS com prazo atribuídas à pessoa (Bloco C), o campo
--    updated_at (para o SEQUENCE do ICS) e, só para o feed, os compromissos cancelados (para os
--    calendários assinados apagarem o evento: STATUS:CANCELLED).
--  - calendar_feed_tokens: só o hash SHA-256 do token; sem grants. O token aparece uma única vez,
--    na resposta de rotate_my_calendar_feed().
--  - _agenda_items_for(p_user, ...) e _calendar_feed_resolve(p_hash): só o service role
--    (Edge Function agenda-ics). _agenda_items_for executa a MESMA my_agenda_items como a pessoa,
--    com sessão aal1: a agenda assinada nunca mostra mais do que o app mostraria a ela.

-- ============================================================================
-- 1. Agenda unificada com tarefas, updated_at e cancelados (para o feed)
-- ============================================================================
drop function if exists public.my_agenda_items(date, date, uuid);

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
      up.lab_id,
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
        else '/lab/' || up.lab_id || '/projetos/' || t.project_id || '/tarefas?tarefa=' || t.id
      end as link_to,
      t.updated_at,
      false as cancelled
    from public.tasks t
    join public.task_assignees ta on ta.task_id = t.id and ta.profile_id = (select auth.uid())
    join public.umbrella_projects up on up.id = t.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles creator on creator.id = t.created_by
    where t.due_date is not null
      and t.status <> 'CONCLUIDA'::public.task_status
      and (p_lab is null or up.lab_id = p_lab)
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

revoke all on function public.my_agenda_items(date, date, uuid, boolean) from public, anon;
grant execute on function public.my_agenda_items(date, date, uuid, boolean) to authenticated;

-- ============================================================================
-- 2. Tokens do feed (só o hash)
-- ============================================================================
create table public.calendar_feed_tokens (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  constraint calendar_feed_tokens_hash_chk check (token_hash ~ '^[0-9a-f]{64}$')
);

alter table public.calendar_feed_tokens enable row level security;
revoke all on public.calendar_feed_tokens from public, anon, authenticated;

-- Gera um token novo (32 bytes aleatórios), grava só o hash e devolve o token UMA vez.
-- Trocar o link invalida o anterior.
create or replace function public.rotate_my_calendar_feed()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_token text;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.calendar_feed_tokens (user_id, token_hash, created_at, last_used_at)
  values (v_user, encode(extensions.digest(v_token, 'sha256'), 'hex'), now(), null)
  on conflict (user_id) do update
    set token_hash = excluded.token_hash, created_at = excluded.created_at, last_used_at = null;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('calendar_feed_tokens', v_user, 'FEED_ICS_GERADO', v_user, '{}'::jsonb);
  return v_token;
end;
$$;

create or replace function public.revoke_my_calendar_feed()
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
  delete from public.calendar_feed_tokens where user_id = v_user;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('calendar_feed_tokens', v_user, 'FEED_ICS_REVOGADO', v_user, '{}'::jsonb);
end;
$$;

-- Estado do link (sem o token): para a tela mostrar "link ativo desde…".
create or replace function public.my_calendar_feed()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ativo', exists (select 1 from public.calendar_feed_tokens f where f.user_id = (select auth.uid())),
    'criado_em', (select f.created_at from public.calendar_feed_tokens f where f.user_id = (select auth.uid())),
    'usado_em', (select f.last_used_at from public.calendar_feed_tokens f where f.user_id = (select auth.uid()))
  );
$$;

revoke all on function public.rotate_my_calendar_feed() from public, anon;
revoke all on function public.revoke_my_calendar_feed() from public, anon;
revoke all on function public.my_calendar_feed() from public, anon;
grant execute on function public.rotate_my_calendar_feed() to authenticated;
grant execute on function public.revoke_my_calendar_feed() to authenticated;
grant execute on function public.my_calendar_feed() to authenticated;

-- ============================================================================
-- 3. Só para o service role (Edge Function agenda-ics)
-- ============================================================================

-- Resolve o hash do token: pessoa e nome. Atualiza last_used_at no máximo uma vez por hora.
create or replace function public._calendar_feed_resolve(p_hash text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_usado timestamptz;
begin
  select f.user_id, f.last_used_at into v_user, v_usado
  from public.calendar_feed_tokens f where f.token_hash = p_hash;
  if v_user is null then
    return null;
  end if;
  if v_usado is null or v_usado < now() - interval '1 hour' then
    update public.calendar_feed_tokens set last_used_at = now() where user_id = v_user;
  end if;
  return jsonb_build_object(
    'user_id', v_user,
    'full_name', (select p.full_name from public.profiles p where p.id = v_user)
  );
end;
$$;

-- A agenda de uma pessoa, com as MESMAS regras de my_agenda_items: a função assume a identidade
-- dela (sessão aal1) dentro da transação, chama my_agenda_items e restaura a sessão anterior.
create or replace function public._agenda_items_for(p_user uuid, p_from date, p_to date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub text := current_setting('request.jwt.claim.sub', true);
  v_resultado jsonb;
begin
  if p_user is null or p_to < p_from or p_to - p_from > 200 then
    raise exception 'Janela inválida para a agenda.';
  end if;
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  v_resultado := public.my_agenda_items(p_from, p_to, null, true);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
  return v_resultado;
end;
$$;

revoke all on function public._calendar_feed_resolve(text) from public, anon, authenticated;
revoke all on function public._agenda_items_for(uuid, date, date) from public, anon, authenticated;
grant execute on function public._calendar_feed_resolve(text) to service_role;
grant execute on function public._agenda_items_for(uuid, date, date) to service_role;
