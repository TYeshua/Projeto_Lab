-- Fase 2A — IA-4 (Google): agenda conectada e Google Meet.
--
-- ESPEC-IA A2, A4 e Bloco B, só com o Google nesta etapa (decisão do responsável, 07/12/2026;
-- Microsoft e Teams ficam para depois, e o login com Google também).
--  - external_connections: a conta Google conectada (refresh token cifrado pela função
--    conexoes-oauth com AES-GCM). Sem grants: só o service role lê.
--  - Reuniões ganham a chamada (NONE, LINK, GOOGLE_MEET, TEAMS) e "enviar convites".
--  - O lab-manager é a fonte da verdade: a reunião vai para o Google Agenda de QUEM MARCOU, com
--    os participantes como convidados. Uma fila (agenda_sync_outbox), preenchida por gatilho,
--    é processada pela função agenda-sync (o "carteiro"), que grava de volta o link do Meet.
--  - O assistente passa a aceitar chamada "meet".

-- ============================================================================
-- 1. Conexões
-- ============================================================================
create table public.external_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null constraint external_connections_provider_chk
    check (provider in ('GOOGLE', 'MICROSOFT')),
  account_email text,
  scopes text[] not null default '{}',
  -- Refresh token cifrado (AES-GCM), em base64; nunca em claro.
  token_ciphertext text,
  token_iv text,
  teams_available boolean not null default false,
  status text not null default 'ATIVA' constraint external_connections_status_chk
    check (status in ('ATIVA', 'PRECISA_RECONECTAR', 'REVOGADA')),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint external_connections_user_provider_uq unique (user_id, provider)
);
alter table public.external_connections enable row level security;
revoke all on public.external_connections from public, anon, authenticated;

create trigger trg_external_connections_updated_at
  before update on public.external_connections
  for each row execute function public.set_updated_at();

create or replace function public._connection_active(p_user uuid, p_provider text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.external_connections c
    where c.user_id = p_user and c.provider = p_provider and c.status = 'ATIVA'
      and c.token_ciphertext is not null
  );
$$;

revoke all on function public._connection_active(uuid, text) from public, anon, authenticated;

-- O que a pessoa vê das próprias conexões. Nunca devolve tokens.
create or replace function public.my_connections()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'provider', c.provider,
    'account_email', c.account_email,
    'scopes', to_jsonb(c.scopes),
    'status', c.status,
    'teams_available', c.teams_available,
    'created_at', c.created_at,
    'updated_at', c.updated_at
  ) order by c.provider), '[]'::jsonb)
  from public.external_connections c
  where c.user_id = (select auth.uid()) and c.status <> 'REVOGADA';
$$;

-- Desconectar: apaga o token. A função conexoes-oauth revoga antes no provedor.
create or replace function public.disconnect_connection(p_provider text)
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
  update public.external_connections
     set status = 'REVOGADA', token_ciphertext = null, token_iv = null, last_error = null
   where user_id = v_user and provider = upper(p_provider);
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('external_connections', v_user, 'CONEXAO_DESLIGADA', v_user,
          jsonb_build_object('provider', upper(p_provider)));
end;
$$;

revoke all on function public.my_connections() from public, anon;
revoke all on function public.disconnect_connection(text) from public, anon;
grant execute on function public.my_connections() to authenticated;
grant execute on function public.disconnect_connection(text) to authenticated;

-- ============================================================================
-- 2. Reuniões: chamada e convites
-- ============================================================================
alter table public.agenda_events
  add column call_provider text not null default 'NONE'
    constraint agenda_events_call_provider_chk
    check (call_provider in ('NONE', 'LINK', 'GOOGLE_MEET', 'TEAMS')),
  add column send_invites boolean not null default true;

update public.agenda_events set call_provider = 'LINK' where meeting_url is not null;

drop function public.create_agenda_event(
  uuid, uuid, uuid, public.agenda_event_kind, text, text, timestamptz, timestamptz, text, text, uuid[]
);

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
  p_participant_ids uuid[] default null,
  p_call_provider text default null,
  p_send_invites boolean default true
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
  v_call text;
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

  v_call := coalesce(upper(nullif(btrim(p_call_provider), '')),
                     case when v_url is null then 'NONE' else 'LINK' end);
  if v_call not in ('NONE', 'LINK', 'GOOGLE_MEET', 'TEAMS') then
    raise exception 'Escolha a chamada: nenhuma, link, Google Meet ou Microsoft Teams.';
  end if;
  if v_call = 'LINK' and v_url is null then
    raise exception 'Cole o link da chamada (https://).';
  end if;
  if v_call = 'GOOGLE_MEET' and not public._connection_active(v_user, 'GOOGLE') then
    raise exception 'Para criar o link do Google Meet, conecte sua agenda Google em Meu perfil → Conexões.';
  end if;
  if v_call = 'TEAMS' then
    raise exception 'O Microsoft Teams ainda não está disponível no lab-manager. Use o Google Meet ou um link.';
  end if;
  if v_call in ('NONE', 'GOOGLE_MEET') then
    -- No Meet, o link é criado pelo Google e gravado de volta pela sincronização.
    v_url := null;
  end if;

  if v_url is not null and v_url !~ '^https://\S+' then
    raise exception 'O link da reunião precisa começar com https://.';
  end if;

  insert into public.agenda_events (
    lab_id, project_id, plan_id, created_by, kind, title, description,
    starts_at, ends_at, location, meeting_url, call_provider, send_invites
  ) values (
    p_lab, v_project, p_plan, v_user, coalesce(p_kind, 'MEETING'), v_title, v_desc,
    p_starts_at, p_ends_at, v_loc, v_url, v_call, coalesce(p_send_invites, true)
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

revoke all on function public.create_agenda_event(uuid, uuid, uuid, public.agenda_event_kind, text, text, timestamptz, timestamptz, text, text, uuid[], text, boolean) from public, anon;
grant execute on function public.create_agenda_event(uuid, uuid, uuid, public.agenda_event_kind, text, text, timestamptz, timestamptz, text, text, uuid[], text, boolean) to authenticated;

-- ============================================================================
-- 3. Fila de sincronização e espelhos
-- ============================================================================
create table public.agenda_sync_outbox (
  id bigserial primary key,
  event_id uuid not null references public.agenda_events(id) on delete cascade,
  operation text not null constraint agenda_sync_outbox_operation_chk
    check (operation in ('UPSERT', 'CANCEL')),
  created_at timestamptz not null default now(),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  done_at timestamptz,
  last_error text
);
create index idx_agenda_sync_outbox_pending on public.agenda_sync_outbox (next_attempt_at)
  where done_at is null;
alter table public.agenda_sync_outbox enable row level security;
revoke all on public.agenda_sync_outbox from public, anon, authenticated;

create table public.agenda_event_mirrors (
  event_id uuid not null references public.agenda_events(id) on delete cascade,
  provider text not null constraint agenda_event_mirrors_provider_chk
    check (provider in ('GOOGLE', 'MICROSOFT')),
  external_id text,
  etag text,
  synced_at timestamptz,
  status text not null default 'ENVIANDO' constraint agenda_event_mirrors_status_chk
    check (status in ('ENVIANDO', 'SINCRONIZADO', 'CANCELADO', 'ERRO')),
  last_error text,
  attempts integer not null default 0,
  primary key (event_id, provider)
);
alter table public.agenda_event_mirrors enable row level security;
revoke all on public.agenda_event_mirrors from public, anon, authenticated;

-- Enfileira: criação (UPSERT) e cancelamento (CANCEL), só se quem marcou tem agenda conectada.
create or replace function public._agenda_sync_enqueue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if public._connection_active(new.created_by, 'GOOGLE') then
      insert into public.agenda_sync_outbox (event_id, operation) values (new.id, 'UPSERT');
      insert into public.agenda_event_mirrors (event_id, provider) values (new.id, 'GOOGLE')
      on conflict (event_id, provider) do nothing;
    end if;
  elsif tg_op = 'UPDATE' and new.cancelled and not old.cancelled then
    if exists (
      select 1 from public.agenda_event_mirrors m
      where m.event_id = new.id and m.external_id is not null
    ) then
      insert into public.agenda_sync_outbox (event_id, operation) values (new.id, 'CANCEL');
    end if;
  end if;
  return null;
end;
$$;

revoke all on function public._agenda_sync_enqueue() from public, anon, authenticated;

create trigger trg_agenda_events_sync
  after insert or update of cancelled on public.agenda_events
  for each row execute function public._agenda_sync_enqueue();

-- Situação do espelho para quem vê o evento.
create or replace function public.my_event_sync_status(p_event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.can_view_agenda_event(p_event) then (
    select jsonb_build_object('provider', m.provider, 'status', m.status, 'synced_at', m.synced_at)
    from public.agenda_event_mirrors m where m.event_id = p_event
    order by m.provider limit 1
  ) end;
$$;

-- "Tentar de novo": quem marcou recoloca a reunião na fila.
create or replace function public.retry_agenda_sync(p_event uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.agenda_events e
    where e.id = p_event and e.created_by = (select auth.uid()) and not e.cancelled
  ) then
    raise exception 'Só quem marcou a reunião pode enviá-la de novo.' using errcode = '42501';
  end if;
  if not public._connection_active((select auth.uid()), 'GOOGLE') then
    raise exception 'Conecte sua agenda Google em Meu perfil → Conexões.';
  end if;
  insert into public.agenda_sync_outbox (event_id, operation) values (p_event, 'UPSERT');
  insert into public.agenda_event_mirrors (event_id, provider) values (p_event, 'GOOGLE')
  on conflict (event_id, provider) do update set status = 'ENVIANDO', last_error = null;
end;
$$;

revoke all on function public.my_event_sync_status(uuid) from public, anon;
revoke all on function public.retry_agenda_sync(uuid) from public, anon;
grant execute on function public.my_event_sync_status(uuid) to authenticated;
grant execute on function public.retry_agenda_sync(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Funções do carteiro (agenda-sync): só o service role.
-- ---------------------------------------------------------------------------

-- Pega itens pendentes e reserva por 5 minutos (outro carteiro não pega o mesmo item).
create or replace function public.agenda_sync_claim(p_limit integer default 20)
returns setof public.agenda_sync_outbox
language sql
volatile
security definer
set search_path = ''
as $$
  update public.agenda_sync_outbox o
     set attempts = o.attempts + 1,
         next_attempt_at = pg_catalog.now() + interval '5 minutes'
   where o.id in (
     select x.id from public.agenda_sync_outbox x
     where x.done_at is null and x.next_attempt_at <= pg_catalog.now()
     order by x.id
     limit least(greatest(coalesce(p_limit, 20), 1), 100)
     for update skip locked
   )
  returning o.*;
$$;

-- Tudo o que o carteiro precisa de um evento: horários, convidados (e-mails) e espelho.
-- Nada de dados de plano ou de relatório.
create or replace function public._agenda_sync_payload(p_event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'event_id', e.id,
    'organizer_id', e.created_by,
    'title', e.title,
    'description', e.description,
    'starts_at', e.starts_at,
    'ends_at', coalesce(e.ends_at, e.starts_at + interval '30 minutes'),
    'location', e.location,
    'meeting_url', e.meeting_url,
    'call_provider', e.call_provider,
    'send_invites', e.send_invites,
    'cancelled', e.cancelled,
    'timezone', l.timezone,
    'lab_name', l.name,
    'attendees', coalesce((
      select jsonb_agg(u.email order by u.email)
      from public.agenda_event_participants ep
      join auth.users u on u.id = ep.user_id
      where ep.event_id = e.id and ep.user_id <> e.created_by and u.email is not null
    ), '[]'::jsonb),
    'mirror', (
      select jsonb_build_object('external_id', m.external_id, 'etag', m.etag)
      from public.agenda_event_mirrors m where m.event_id = e.id and m.provider = 'GOOGLE'
    )
  )
  from public.agenda_events e
  join public.laboratories l on l.id = e.lab_id
  where e.id = p_event;
$$;

-- Resultado de um item. Falha: recuo de 1 min, 5, 30, 2 h e 12 h; depois da 5ª, ERRO.
-- p_reconectar: o Google recusou o refresh token (invalid_grant).
create or replace function public._agenda_sync_result(
  p_outbox bigint,
  p_ok boolean,
  p_error text default null,
  p_external_id text default null,
  p_etag text default null,
  p_meeting_url text default null,
  p_reconectar boolean default false,
  p_sem_conexao boolean default false
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_o public.agenda_sync_outbox;
  v_e public.agenda_events;
  v_atrasos interval[] := array[interval '1 minute', interval '5 minutes', interval '30 minutes',
                                interval '2 hours', interval '12 hours'];
begin
  select * into v_o from public.agenda_sync_outbox where id = p_outbox for update;
  if not found then
    return;
  end if;
  select * into v_e from public.agenda_events where id = v_o.event_id;

  if p_sem_conexao then
    update public.agenda_sync_outbox set done_at = pg_catalog.now(), last_error = 'sem conexão'
     where id = p_outbox;
    delete from public.agenda_event_mirrors where event_id = v_o.event_id and external_id is null;
    return;
  end if;

  if p_ok then
    update public.agenda_sync_outbox set done_at = pg_catalog.now(), last_error = null
     where id = p_outbox;
    insert into public.agenda_event_mirrors (event_id, provider, external_id, etag, synced_at, status, attempts)
    values (v_o.event_id, 'GOOGLE', p_external_id, p_etag, pg_catalog.now(),
            case when v_o.operation = 'CANCEL' then 'CANCELADO' else 'SINCRONIZADO' end, v_o.attempts)
    on conflict (event_id, provider) do update
      set external_id = coalesce(excluded.external_id, public.agenda_event_mirrors.external_id),
          etag = coalesce(excluded.etag, public.agenda_event_mirrors.etag),
          synced_at = excluded.synced_at, status = excluded.status,
          last_error = null, attempts = excluded.attempts;
    if p_meeting_url is not null and p_meeting_url ~ '^https://\S+'
       and v_e.call_provider = 'GOOGLE_MEET' and v_e.meeting_url is distinct from p_meeting_url then
      update public.agenda_events set meeting_url = p_meeting_url where id = v_o.event_id;
    end if;
    return;
  end if;

  if p_reconectar then
    update public.external_connections
       set status = 'PRECISA_RECONECTAR', last_error = left(p_error, 300)
     where user_id = v_e.created_by and provider = 'GOOGLE';
  end if;

  if p_reconectar or v_o.attempts >= 5 then
    update public.agenda_sync_outbox set done_at = pg_catalog.now(), last_error = left(p_error, 500)
     where id = p_outbox;
    update public.agenda_event_mirrors
       set status = 'ERRO', last_error = left(p_error, 500), attempts = v_o.attempts
     where event_id = v_o.event_id and provider = 'GOOGLE';
  else
    update public.agenda_sync_outbox
       set next_attempt_at = pg_catalog.now() + v_atrasos[greatest(v_o.attempts, 1)],
           last_error = left(p_error, 500)
     where id = p_outbox;
    update public.agenda_event_mirrors
       set last_error = left(p_error, 500), attempts = v_o.attempts
     where event_id = v_o.event_id and provider = 'GOOGLE';
  end if;
end;
$$;

revoke all on function public.agenda_sync_claim(integer) from public, anon, authenticated;
revoke all on function public._agenda_sync_payload(uuid) from public, anon, authenticated;
revoke all on function public._agenda_sync_result(bigint, boolean, text, text, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.agenda_sync_claim(integer) to service_role;
grant execute on function public._agenda_sync_payload(uuid) to service_role;
grant execute on function public._agenda_sync_result(bigint, boolean, text, text, text, text, boolean, boolean) to service_role;

-- ============================================================================
-- 3b. Agenda assinada (ICS) sem repetir o que já foi para o Google
--     A reunião que o carteiro já pôs no Google Agenda chega a quem marcou (na própria agenda)
--     e aos convidados (pelo convite do Google). No link assinado, ela apareceria duas vezes.
-- ============================================================================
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

  select coalesce(jsonb_agg(x.i order by x.n), '[]'::jsonb)
    into v_resultado
    from jsonb_array_elements(v_resultado) with ordinality as x(i, n)
   where not (
     x.i ->> 'item_type' = 'EVENT'
     and exists (
       select 1
       from public.agenda_event_mirrors m
       join public.agenda_events e on e.id = m.event_id
       where m.event_id = (x.i ->> 'item_id')::uuid
         and m.external_id is not null
         and m.status in ('SINCRONIZADO', 'CANCELADO')
         and (
           e.created_by = p_user
           or (e.send_invites and exists (
             select 1 from public.agenda_event_participants ep
             where ep.event_id = e.id and ep.user_id = p_user
           ))
         )
     )
   );
  return v_resultado;
end;
$$;

revoke all on function public._agenda_items_for(uuid, date, date) from public, anon, authenticated;
grant execute on function public._agenda_items_for(uuid, date, date) to service_role;

-- ============================================================================
-- 4. Assistente: chamada "meet"
-- ============================================================================
create or replace function public.ai_propose_meeting(
  p_lab uuid,
  p_titulo text,
  p_inicio timestamp,
  p_fim timestamp default null,
  p_participantes uuid[] default null,
  p_chamada text default 'nenhuma',
  p_link text default null,
  p_plano uuid default null,
  p_projeto uuid default null,
  p_local text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_ini timestamptz;
  v_fim timestamptz;
  v_chamada text := lower(coalesce(p_chamada, 'nenhuma'));
  v_provedor text;
  v_url text := nullif(btrim(coalesce(p_link, '')), '');
  v_nomes text;
  v_resumo text;
begin
  perform public._ai_exigir_lab(p_lab);
  if v_chamada not in ('nenhuma', 'link', 'meet', 'teams') then
    raise exception 'A chamada deve ser nenhuma, link, meet ou teams.';
  end if;
  if v_chamada = 'teams' then
    raise exception 'O Microsoft Teams ainda não está ligado no lab-manager. Use o Google Meet, um link (https://) ou marque sem chamada.';
  end if;
  if v_chamada = 'meet' and not public._connection_active((select auth.uid()), 'GOOGLE') then
    raise exception 'Para criar o link do Google Meet, conecte sua agenda Google no lab-manager (Meu perfil → Conexões).';
  end if;
  if v_chamada = 'link' and v_url is null then
    raise exception 'Informe o link da chamada (https://).';
  end if;
  if v_chamada <> 'link' then
    v_url := null;
  end if;
  v_provedor := case v_chamada when 'meet' then 'GOOGLE_MEET' when 'link' then 'LINK' else 'NONE' end;
  if p_inicio is null then
    raise exception 'Informe a data e o horário de início.';
  end if;

  select l.timezone into v_tz from public.laboratories l where l.id = p_lab;
  v_ini := p_inicio at time zone v_tz;
  v_fim := coalesce(p_fim, p_inicio + interval '30 minutes') at time zone v_tz;
  if v_ini <= pg_catalog.now() then
    raise exception 'Esse horário já passou. Escolha um horário no futuro.';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_participantes, '{}'::uuid[])) u(id)
    where not exists (select 1 from public.profiles p where p.id = u.id)
  ) then
    raise exception 'Participante não encontrado. Use buscar_pessoa para achar o id certo.';
  end if;

  begin
    perform public.create_agenda_event(p_lab, p_projeto, p_plano, 'MEETING'::public.agenda_event_kind,
      p_titulo, null, v_ini, v_fim, p_local, v_url, p_participantes, v_provedor, true);
    raise exception using errcode = 'LM001', message = 'ensaio';
  exception when sqlstate 'LM001' then
    null;
  end;

  v_nomes := public._ai_nomes(p_participantes);
  v_resumo := format('Reunião "%s" em %s, das %s às %s (%s), com %s, %s.',
    btrim(p_titulo),
    to_char(v_ini at time zone v_tz, 'DD/MM/YYYY'),
    to_char(v_ini at time zone v_tz, 'HH24:MI'),
    to_char(v_fim at time zone v_tz, 'HH24:MI'),
    v_tz,
    coalesce(v_nomes, 'só você'),
    case v_provedor
      when 'GOOGLE_MEET' then 'pelo Google Meet (o link é criado na sua agenda Google ao confirmar, e os participantes recebem o convite)'
      when 'LINK' then 'chamada pelo link ' || v_url
      else 'sem chamada' end);

  perform public._ai_registrar('propor_reuniao', 1);
  return public._ai_proposta('REUNIAO', jsonb_build_object(
    'lab', p_lab, 'projeto', p_projeto, 'plano', p_plano, 'titulo', btrim(p_titulo),
    'inicio', v_ini, 'fim', v_fim, 'local', p_local, 'link', v_url, 'chamada', v_provedor,
    'participantes', to_jsonb(coalesce(p_participantes, '{}'::uuid[]))
  ), v_resumo);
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
      select up.lab_id into v_lab from public.tasks t
        join public.umbrella_projects up on up.id = t.project_id where t.id = v_id;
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

-- ============================================================================
-- 5. Rede de segurança: pg_cron chama o carteiro a cada 10 minutos.
--    Só quando as extensões existem (o banco emulado do CI não tem). A URL e a chave ficam no
--    Vault (nomes agenda_sync_url e agenda_sync_key); sem elas, o agendamento não faz nada.
--    Roteiro em docs/CONEXOES.md.
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule('lab-agenda-sync', '*/10 * * * *', $job$
      select net.http_post(
        url := s.url,
        headers := jsonb_build_object('Authorization', 'Bearer ' || s.chave, 'Content-Type', 'application/json'),
        body := '{}'::jsonb
      )
      from (
        select
          (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_sync_url') as url,
          (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_sync_key') as chave
      ) s
      where s.url is not null and s.chave is not null
        and exists (select 1 from public.agenda_sync_outbox o where o.done_at is null and o.next_attempt_at <= now());
    $job$);
  end if;
end;
$$;
