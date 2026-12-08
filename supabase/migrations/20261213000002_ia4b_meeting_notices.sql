-- Fase 2A — IA-4b: avisos de reunião no próprio lab-manager (pedido do responsável, 07/12/2026).
--  1. Quem é convidado para uma reunião recebe a notificação "Fulano marcou uma reunião com você"
--     no sininho do app; se a reunião for cancelada, recebe "Reunião cancelada". Quem marcou não
--     recebe (já sabe). E-mail continua desligado (decisão da 2A); o convite por e-mail é o do
--     Google, quando a agenda está conectada.
--  2. A notificação leva para o dia da reunião na Agenda (/agenda?dia=AAAA-MM-DD).
--  3. my_events_sync_status: situação do envio ao Google de várias reuniões de uma vez, para o
--     selo "No seu Google Agenda" na tela (só de quem marcou).

alter type public.notification_kind add value if not exists 'REUNIAO_MARCADA';
alter type public.notification_kind add value if not exists 'REUNIAO_CANCELADA';

-- ============================================================================
-- 1. Avisos aos participantes
-- ============================================================================
create or replace function public._notify_meeting_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.agenda_events;
  v_tz text;
  v_quem text;
begin
  select * into v_e from public.agenda_events where id = new.event_id;
  if not found or v_e.cancelled or new.user_id = v_e.created_by then
    return null;
  end if;
  select l.timezone into v_tz from public.laboratories l where l.id = v_e.lab_id;
  select p.full_name into v_quem from public.profiles p where p.id = v_e.created_by;
  perform public._notify(
    new.user_id, v_e.lab_id, 'REUNIAO_MARCADA', 'agenda_events', v_e.id,
    format('%s marcou uma reunião com você: %s', coalesce(v_quem, 'Alguém'), v_e.title),
    format('%s às %s (%s)%s',
      to_char(v_e.starts_at at time zone v_tz, 'DD/MM/YYYY'),
      to_char(v_e.starts_at at time zone v_tz, 'HH24:MI'),
      v_tz,
      case when v_e.call_provider = 'GOOGLE_MEET' then ', pelo Google Meet'
           when v_e.meeting_url is not null then ', com link da chamada'
           else '' end),
    'reuniao:' || v_e.id
  );
  return null;
end;
$$;

create or replace function public._notify_meeting_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_uid uuid;
begin
  if not (new.cancelled and not old.cancelled) then
    return null;
  end if;
  select l.timezone into v_tz from public.laboratories l where l.id = new.lab_id;
  for v_uid in
    select ep.user_id from public.agenda_event_participants ep
    where ep.event_id = new.id and ep.user_id <> new.created_by
  loop
    perform public._notify(
      v_uid, new.lab_id, 'REUNIAO_CANCELADA', 'agenda_events', new.id,
      'Reunião cancelada: ' || new.title,
      format('Era em %s às %s (%s).',
        to_char(new.starts_at at time zone v_tz, 'DD/MM/YYYY'),
        to_char(new.starts_at at time zone v_tz, 'HH24:MI'), v_tz),
      'reuniao-cancelada:' || new.id
    );
  end loop;
  return null;
end;
$$;

revoke all on function public._notify_meeting_participant() from public, anon, authenticated;
revoke all on function public._notify_meeting_cancelled() from public, anon, authenticated;

create trigger trg_notify_meeting_participant
  after insert on public.agenda_event_participants
  for each row execute function public._notify_meeting_participant();

create trigger trg_notify_meeting_cancelled
  after update of cancelled on public.agenda_events
  for each row execute function public._notify_meeting_cancelled();

-- ============================================================================
-- 2. Link da notificação: o dia da reunião na Agenda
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

-- ============================================================================
-- 3. Situação do envio ao Google, de várias reuniões (só as que a pessoa marcou)
-- ============================================================================
create or replace function public.my_events_sync_status(p_events uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(e.id, case
      when m.status is not null then m.status
      when exists (
        select 1 from public.agenda_sync_outbox o where o.event_id = e.id and o.done_at is null
      ) then 'ENVIANDO'
      else null end), '{}'::jsonb)
  from public.agenda_events e
  left join public.agenda_event_mirrors m on m.event_id = e.id and m.provider = 'GOOGLE'
  where e.id = any (coalesce(p_events, '{}'::uuid[]))
    and e.created_by = (select auth.uid())
    and cardinality(coalesce(p_events, '{}'::uuid[])) <= 200;
$$;

revoke all on function public.my_events_sync_status(uuid[]) from public, anon;
grant execute on function public.my_events_sync_status(uuid[]) to authenticated;
