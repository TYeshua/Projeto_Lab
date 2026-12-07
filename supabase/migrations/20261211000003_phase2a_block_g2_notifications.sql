-- Fase 2A — Bloco G2: notificações automáticas no app (e-mail continua desligado).
--
--  - notifications: uma linha por pessoa e aviso; sem grants: leitura por my_notifications(),
--    marcação por mark_notification_read / mark_all_notifications_read.
--  - Tipos: relatório vencendo (2 dias) e atrasado; revisão pendente há mais de 72 h; bolsa a
--    90, 60 e 30 dias do fim; plano devolvido para ajuste; tarefa atribuída; @menção em
--    comentário de tarefa (menções em task_comment_mentions, não no texto).
--  - generate_notifications(): idempotente (chave de deduplicação), sem grant para usuários;
--    chamada todo dia pelo workflow robo-diario via psql (decisão registrada no relatório:
--    o robô já conecta como dono do banco, e assim não depende de pg_cron).
--  - Os eventos (plano devolvido, tarefa atribuída, menção) geram na hora, por gatilho/RPC.
--  - Bolsa: o aviso só vai a quem já vê a bolsa (can_view_scholarship do Bloco E: bolsista,
--    orientador ativo e coordenação). Nunca há valor em reais no título ou no corpo.

create type public.notification_kind as enum (
  'RELATORIO_VENCENDO',
  'RELATORIO_ATRASADO',
  'REVISAO_PENDENTE',
  'BOLSA_VENCENDO',
  'PLANO_DEVOLVIDO',
  'TAREFA_ATRIBUIDA',
  'MENCAO'
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lab_id uuid references public.laboratories(id) on delete cascade,
  kind public.notification_kind not null,
  ref_table text not null,
  ref_id uuid not null,
  title text not null,
  body text,
  -- Deduplicação: o mesmo aviso não volta para a mesma pessoa (ex.: kind:ref:faixa).
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_title_chk check (char_length(title) between 1 and 200),
  constraint notifications_body_chk check (body is null or char_length(body) <= 500),
  constraint notifications_dedupe_unique unique (user_id, dedupe_key)
);
create index idx_notifications_user_unread on public.notifications (user_id, created_at desc)
  where read_at is null;
create index idx_notifications_user_created on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;

-- Grava uma notificação (uso interno: gatilhos, RPCs e o gerador diário).
create or replace function public._notify(
  p_user uuid,
  p_lab uuid,
  p_kind public.notification_kind,
  p_ref_table text,
  p_ref_id uuid,
  p_title text,
  p_body text,
  p_dedupe text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_novo boolean;
begin
  if p_user is null then
    return false;
  end if;
  insert into public.notifications (user_id, lab_id, kind, ref_table, ref_id, title, body, dedupe_key)
  values (p_user, p_lab, p_kind, p_ref_table, p_ref_id,
          left(btrim(p_title), 200), left(nullif(btrim(coalesce(p_body, '')), ''), 500), p_dedupe)
  on conflict (user_id, dedupe_key) do nothing
  returning true into v_novo;
  return coalesce(v_novo, false);
end;
$$;

revoke all on function public._notify(uuid, uuid, public.notification_kind, text, uuid, text, text, text)
  from public, anon, authenticated;

-- ============================================================================
-- Leitura pela pessoa
-- ============================================================================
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
            else '/lab/' || up.lab_id || '/projetos/' || t.project_id || '/tarefas?tarefa=' || t.id
          end
          from public.tasks t join public.umbrella_projects up on up.id = t.project_id
          where t.id = n.ref_id)
        else null
      end as link
    from public.notifications n
    where n.user_id = (select auth.uid())
    order by n.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) x;
$$;

-- Contador da navegação: notificações não lidas + avisos do mural ainda sem ciência (um só
-- lugar para ler, dois tipos de item).
create or replace function public.my_unread_notifications_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*) from public.notifications n
    where n.user_id = (select auth.uid()) and n.read_at is null
  )::int + (
    select count(*) from public.lab_announcements a
    where a.created_by <> (select auth.uid())
      and public.can_view_announcement(a.id)
      and not exists (
        select 1 from public.lab_announcement_reads r
        where r.announcement_id = a.id and r.user_id = (select auth.uid())
      )
  )::int;
$$;

create or replace function public.mark_notification_read(p_notification uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  update public.notifications
     set read_at = coalesce(read_at, now())
   where id = p_notification and user_id = (select auth.uid());
  if not found then
    raise exception 'Notificação não encontrada.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  update public.notifications
     set read_at = now()
   where user_id = (select auth.uid()) and read_at is null;
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

revoke all on function public.my_notifications(integer) from public, anon;
revoke all on function public.my_unread_notifications_count() from public, anon;
revoke all on function public.mark_notification_read(uuid) from public, anon;
revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.my_notifications(integer) to authenticated;
grant execute on function public.my_unread_notifications_count() to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- ============================================================================
-- Quem recebe
-- ============================================================================

-- Encarregados do plano: o pesquisador dono e os co-encarregados (PR #5).
create or replace function public._plan_assignees(p_plan uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select wp.researcher_id from public.work_plans wp where wp.id = p_plan
  union
  select wpm.user_id from public.work_plan_members wpm where wpm.plan_id = p_plan;
$$;

-- Quem supervisiona o plano (as mesmas pessoas de supervised_plan_ids, vistas pelo plano):
-- coordenação e vice, revisores ativos do projeto e orientadores ativos de um encarregado.
-- Encarregado nunca supervisiona o próprio plano.
create or replace function public._plan_supervisors(p_plan uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with plano as (
    select wp.id, wp.project_id, up.lab_id
    from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
    where wp.id = p_plan
  ),
  candidatos as (
    select l.coordinator_id as uid from plano p join public.laboratories l on l.id = p.lab_id
    union
    select l.vice_coordinator_id from plano p join public.laboratories l on l.id = p.lab_id
    union
    select m.user_id from plano p join public.memberships m on m.project_id = p.project_id
    where m.status = 'ACTIVE'::public.membership_status and m.role = 'REVIEWER'::public.member_role
    union
    select ms.mentor_id
    from plano p
    join public.mentorships ms on ms.project_id = p.project_id
    join public.memberships mm on mm.project_id = p.project_id and mm.user_id = ms.mentor_id
     and mm.status = 'ACTIVE'::public.membership_status
    where ms.mentee_id in (select public._plan_assignees(p.id))
  )
  select uid from candidatos
  where uid is not null and uid not in (select public._plan_assignees(p_plan));
$$;

-- Quem vê a bolsa (mesma regra de can_view_scholarship, vista pela bolsa).
create or replace function public._scholarship_viewers(p_scholarship uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with b as (
    select s.profile_id, wp.project_id, up.lab_id
    from public.scholarships s
    join public.work_plans wp on wp.id = s.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    where s.id = p_scholarship
  )
  select b.profile_id from b
  union
  select l.coordinator_id from b join public.laboratories l on l.id = b.lab_id
  union
  select l.vice_coordinator_id from b join public.laboratories l on l.id = b.lab_id
         where l.vice_coordinator_id is not null
  union
  select ms.mentor_id
  from b
  join public.mentorships ms on ms.project_id = b.project_id and ms.mentee_id = b.profile_id
  join public.memberships m on m.project_id = b.project_id and m.user_id = ms.mentor_id
   and m.status = 'ACTIVE'::public.membership_status;
$$;

revoke all on function public._plan_assignees(uuid) from public, anon, authenticated;
revoke all on function public._plan_supervisors(uuid) from public, anon, authenticated;
revoke all on function public._scholarship_viewers(uuid) from public, anon, authenticated;

-- ============================================================================
-- Gerador diário (idempotente)
-- ============================================================================
create or replace function public.generate_notifications(p_agora timestamptz default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_agora timestamptz := coalesce(p_agora, pg_catalog.now());
  v_total integer := 0;
  r record;
  u uuid;
begin
  -- Relatório da vez vencendo em até 2 dias, ainda sem envio.
  for r in
    select rs.id as slot_id, rs.plan_id, rs.due_date, up.lab_id, wp.title,
           (v_agora at time zone l.timezone)::date as hoje
    from public.report_slots rs
    join public.work_plans wp on wp.id = rs.plan_id and wp.status = 'APPROVED'::public.plan_status
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    where rs.due_date between (v_agora at time zone l.timezone)::date
                          and (v_agora at time zone l.timezone)::date + 2
      and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)
  loop
    for u in select public._plan_assignees(r.plan_id) loop
      if public._notify(u, r.lab_id, 'RELATORIO_VENCENDO', 'report_slots', r.slot_id,
          case when r.due_date = r.hoje then 'O relatório vence hoje'
               else 'O relatório vence em ' || (r.due_date - r.hoje) || ' dia(s)' end,
          'Plano: ' || coalesce(nullif(btrim(r.title), ''), 'sem título') || '. Prazo: '
            || to_char(r.due_date, 'DD/MM/YYYY') || '.',
          'RELATORIO_VENCENDO:' || r.slot_id) then
        v_total := v_total + 1;
      end if;
    end loop;
  end loop;

  -- Relatório atrasado (prazo passou e não houve envio). Uma vez por prazo.
  for r in
    select rs.id as slot_id, rs.plan_id, rs.due_date, up.lab_id, wp.title
    from public.report_slots rs
    join public.work_plans wp on wp.id = rs.plan_id and wp.status = 'APPROVED'::public.plan_status
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    where rs.due_date < (v_agora at time zone l.timezone)::date
      and rs.due_date >= (v_agora at time zone l.timezone)::date - 30
      and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)
  loop
    for u in select public._plan_assignees(r.plan_id) loop
      if public._notify(u, r.lab_id, 'RELATORIO_ATRASADO', 'report_slots', r.slot_id,
          'Relatório atrasado',
          'Plano: ' || coalesce(nullif(btrim(r.title), ''), 'sem título') || '. O prazo era '
            || to_char(r.due_date, 'DD/MM/YYYY') || '.',
          'RELATORIO_ATRASADO:' || r.slot_id) then
        v_total := v_total + 1;
      end if;
    end loop;
  end loop;

  -- Revisão pendente há mais de 72 h. Uma vez por envio (o reenvio conta de novo).
  for r in
    select pr.id as report_id, pr.plan_id, up.lab_id, p.full_name,
           coalesce(pr.resubmitted_at, pr.submitted_at) as enviado
    from public.periodic_reports pr
    join public.work_plans wp on wp.id = pr.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.profiles p on p.id = pr.researcher_id
    where pr.status = 'SUBMITTED'::public.report_status
      and coalesce(pr.resubmitted_at, pr.submitted_at) < v_agora - interval '72 hours'
  loop
    for u in select public._plan_supervisors(r.plan_id) loop
      if public._notify(u, r.lab_id, 'REVISAO_PENDENTE', 'periodic_reports', r.report_id,
          'Relatório aguardando revisão há mais de 3 dias',
          'Relatório de ' || r.full_name || '.',
          'REVISAO_PENDENTE:' || r.report_id || ':' || extract(epoch from r.enviado)::bigint) then
        v_total := v_total + 1;
      end if;
    end loop;
  end loop;

  -- Bolsa ativa a 90, 60 e 30 dias do fim. Uma vez por faixa. Sem valor em reais.
  for r in
    select s.id as scholarship_id, s.end_date, up.lab_id, p.full_name,
           (s.end_date - (v_agora at time zone l.timezone)::date) as dias,
           case
             when s.end_date - (v_agora at time zone l.timezone)::date <= 30 then 30
             when s.end_date - (v_agora at time zone l.timezone)::date <= 60 then 60
             else 90
           end as faixa
    from public.scholarships s
    join public.work_plans wp on wp.id = s.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles p on p.id = s.profile_id
    where s.status = 'ATIVA'
      and s.end_date - (v_agora at time zone l.timezone)::date between 0 and 90
  loop
    for u in select public._scholarship_viewers(r.scholarship_id) loop
      if public._notify(u, r.lab_id, 'BOLSA_VENCENDO', 'scholarships', r.scholarship_id,
          'Bolsa termina em ' || r.dias || ' dia(s)',
          'Bolsa de ' || r.full_name || ', até ' || to_char(r.end_date, 'DD/MM/YYYY') || '.',
          'BOLSA_VENCENDO:' || r.scholarship_id || ':' || r.faixa) then
        v_total := v_total + 1;
      end if;
    end loop;
  end loop;

  return v_total;
end;
$$;

revoke all on function public.generate_notifications(timestamptz) from public, anon, authenticated;

-- ============================================================================
-- Eventos imediatos
-- ============================================================================

-- Plano devolvido para ajuste: avisa os encarregados.
create or replace function public.trg_notify_plan_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid;
  v_lab uuid;
begin
  if new.status = 'NEEDS_REVISION'::public.plan_status
     and old.status is distinct from new.status then
    select up.lab_id into v_lab from public.umbrella_projects up where up.id = new.project_id;
    for u in select public._plan_assignees(new.id) loop
      if u is distinct from (select auth.uid()) then
        perform public._notify(u, v_lab, 'PLANO_DEVOLVIDO', 'work_plans', new.id,
          'Plano devolvido para ajuste',
          'Plano: ' || coalesce(nullif(btrim(new.title), ''), 'sem título') || '. Veja os comentários.',
          'PLANO_DEVOLVIDO:' || new.id || ':' || extract(epoch from pg_catalog.now())::bigint);
      end if;
    end loop;
  end if;
  return new;
end;
$$;

revoke all on function public.trg_notify_plan_revision() from public, anon, authenticated;

create trigger trg_notify_plan_revision
  after update of status on public.work_plans
  for each row execute function public.trg_notify_plan_revision();

-- Tarefa atribuída: avisa a pessoa (não quando ela mesma se atribui).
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
  select t.title, up.lab_id into v_titulo, v_lab
  from public.tasks t join public.umbrella_projects up on up.id = t.project_id
  where t.id = new.task_id;
  select p.full_name into v_quem from public.profiles p where p.id = (select auth.uid());
  perform public._notify(new.profile_id, v_lab, 'TAREFA_ATRIBUIDA', 'tasks', new.task_id,
    'Nova tarefa para você',
    '"' || v_titulo || '"' || coalesce(', atribuída por ' || v_quem, '') || '.',
    'TAREFA_ATRIBUIDA:' || new.task_id);
  return new;
end;
$$;

revoke all on function public.trg_notify_task_assignee() from public, anon, authenticated;

create trigger trg_notify_task_assignee
  after insert on public.task_assignees
  for each row execute function public.trg_notify_task_assignee();

-- ============================================================================
-- @menções em comentários de tarefa
-- ============================================================================
create table public.task_comment_mentions (
  comment_id uuid not null references public.task_comments(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary key (comment_id, profile_id)
);
create index idx_task_comment_mentions_profile on public.task_comment_mentions (profile_id);

alter table public.task_comment_mentions enable row level security;
revoke all on public.task_comment_mentions from public, anon, authenticated;
grant select on public.task_comment_mentions to authenticated;

create policy task_comment_mentions_select on public.task_comment_mentions
  for select to authenticated
  using (
    exists (
      select 1 from public.task_comments c
      where c.id = comment_id and public.can_view_task(c.task_id)
    )
  );

-- Uma pessoa pode acompanhar a tarefa? (a mesma regra de can_view_task, para outra pessoa)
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
    join public.umbrella_projects up on up.id = t.project_id
    join public.laboratories l on l.id = up.lab_id
    where t.id = p_task
      and (
        -- quem é responsável pela tarefa, ativo no projeto
        (exists (select 1 from public.task_assignees ta where ta.task_id = t.id and ta.profile_id = p_user)
          and exists (select 1 from public.memberships m where m.project_id = t.project_id
                       and m.user_id = p_user and m.status = 'ACTIVE'::public.membership_status))
        or (t.plan_id is not null and (
              p_user in (select public._plan_assignees(t.plan_id))
              or p_user in (select public._plan_supervisors(t.plan_id))))
        or (t.plan_id is null and (
              p_user in (l.coordinator_id, l.vice_coordinator_id)
              or exists (select 1 from public.memberships m where m.project_id = t.project_id
                          and m.user_id = p_user and m.status = 'ACTIVE'::public.membership_status)))
      )
  );
$$;

revoke all on function public._user_can_view_task(uuid, uuid) from public, anon, authenticated;

-- Comentar com menções: grava o comentário, as menções e avisa quem foi mencionado.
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

  select t.title, up.lab_id into v_titulo, v_lab
  from public.tasks t join public.umbrella_projects up on up.id = t.project_id where t.id = p_task;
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

revoke all on function public.comment_task(uuid, text, uuid[]) from public, anon;
grant execute on function public.comment_task(uuid, text, uuid[]) to authenticated;
