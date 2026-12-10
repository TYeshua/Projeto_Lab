-- Fase 2B — H5: notificações também por e-mail (Brevo, decisão 5).
--
--  - email_outbox: fila preenchida por gatilho em notifications (e pelo convite pessoal do H1);
--    a Edge Function enviar-emails reserva, envia pela API do Brevo e registra o resultado, com
--    tentativas e recuo. Chamada pelo pg_cron (CONEXOES §5) e logo depois de cada enfileiramento
--    (pg_net, se ligado). Só o service_role lê a fila.
--  - Preferências por pessoa e tipo: NA_HORA, RESUMO_DIARIO (um e-mail às 7h no fuso do
--    laboratório) ou SO_NO_APP. Padrão: na hora para mensagens, reuniões, menções e atribuições;
--    resumo diário para o resto.
--  - Avisos seguidos do mesmo assunto em 10 minutos viram um só e-mail.
--  - Limite do plano gratuito do Brevo: 300 por dia. Perto dele (270), só sai o que é "na hora"
--    e o resumo fica para o dia seguinte.
--  - Sem dado sensível: o e-mail leva só o título e o corpo do aviso (que já não têm valor de
--    bolsa nem texto de relatório) e um link para o app. Descadastro de um clique por tipo.
--  - Contas dos robôs de teste nunca recebem e-mail.

alter type public.notification_kind add value if not exists 'DEMANDA_ATRIBUIDA';

create type public.email_mode as enum ('NA_HORA', 'RESUMO_DIARIO', 'SO_NO_APP');

-- ============================================================================
-- 1. Preferências
-- ============================================================================
create table public.email_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind public.notification_kind not null,
  mode public.email_mode not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.email_preferences enable row level security;
revoke all on public.email_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.email_preferences to authenticated;
create policy email_preferences_own on public.email_preferences
  for all to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'client_id' is null)
  with check (user_id = (select auth.uid()) and (select auth.jwt()) ->> 'client_id' is null);

create or replace function public._email_mode_padrao(p_kind text)
returns public.email_mode
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind in ('TAREFA_ATRIBUIDA', 'DEMANDA_ATRIBUIDA', 'PLANO_ATRIBUIDO', 'REUNIAO_MARCADA',
                    'REUNIAO_CANCELADA', 'REUNIAO_PELO_ASSISTENTE', 'MENSAGEM', 'MENCAO')
      then 'NA_HORA'::public.email_mode
    else 'RESUMO_DIARIO'::public.email_mode
  end;
$$;

-- Preferências efetivas da pessoa (todas as categorias, com o padrão onde ela não escolheu).
create or replace function public.my_email_preferences()
returns table (kind text, mode public.email_mode, padrao public.email_mode)
language sql
stable
security definer
set search_path = ''
as $$
  select k.kind::text,
         coalesce(p.mode, public._email_mode_padrao(k.kind::text)),
         public._email_mode_padrao(k.kind::text)
    from unnest(enum_range(null::public.notification_kind)) as k(kind)
    left join public.email_preferences p
      on p.user_id = (select auth.uid()) and p.kind = k.kind
   where (select auth.uid()) is not null
   order by 1;
$$;
revoke all on function public.my_email_preferences() from public, anon;
grant execute on function public.my_email_preferences() to authenticated;

-- ============================================================================
-- 2. Fila e descadastro
-- ============================================================================
create table public.email_outbox (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  -- só para quem ainda não tem conta (convite pessoal do H1)
  to_email text,
  notification_id uuid references public.notifications(id) on delete set null,
  kind text not null,
  mode public.email_mode not null,
  subject text not null,
  body_text text not null,
  link text,
  group_key text,
  merged_count integer not null default 1,
  status text not null default 'PENDENTE',
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint email_outbox_destino_chk check (user_id is not null or to_email is not null),
  constraint email_outbox_mode_chk check (mode in ('NA_HORA'::public.email_mode, 'RESUMO_DIARIO'::public.email_mode)),
  constraint email_outbox_status_chk check (status in ('PENDENTE', 'ENVIADO', 'FALHOU', 'NO_RESUMO')),
  constraint email_outbox_subject_chk check (char_length(subject) between 1 and 200),
  constraint email_outbox_body_chk check (char_length(body_text) between 1 and 4000)
);
create index idx_email_outbox_fila on public.email_outbox (next_attempt_at)
  where status = 'PENDENTE' and mode = 'NA_HORA';
create index idx_email_outbox_resumo on public.email_outbox (user_id)
  where status = 'PENDENTE' and mode = 'RESUMO_DIARIO';
create index idx_email_outbox_enviados on public.email_outbox (sent_at) where status = 'ENVIADO';
create index idx_email_outbox_grupo on public.email_outbox (user_id, group_key)
  where status = 'PENDENTE';
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from public, anon, authenticated;

create table public.email_unsubscribe_tokens (
  token_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
alter table public.email_unsubscribe_tokens enable row level security;
revoke all on public.email_unsubscribe_tokens from public, anon, authenticated;

-- Conta de robô de teste (simulação): nunca recebe e-mail.
create or replace function public._email_de_robo(p_email text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_email ~* '(^robo-|\+robo-)', false);
$$;

-- Link do aviso dentro do app (relativo; a função de envio põe o endereço do app na frente).
create or replace function public._email_link(p_ref_table text, p_ref_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(case p_ref_table
    when 'report_slots' then (select '/planos/' || rs.plan_id || '/relatorios/' || rs.id
                                from public.report_slots rs where rs.id = p_ref_id)
    when 'periodic_reports' then '/revisoes/' || p_ref_id
    when 'work_plans' then '/planos/' || p_ref_id
    when 'scholarships' then (select '/planos/' || s.plan_id from public.scholarships s where s.id = p_ref_id)
    when 'tasks' then (select case
        when t.plan_id is not null then '/planos/' || t.plan_id || '/tarefas?tarefa=' || t.id
        when t.project_id is null then '/lab/' || t.lab_id || '/atividades?tarefa=' || t.id
        else '/lab/' || t.lab_id || '/projetos/' || t.project_id || '/tarefas?tarefa=' || t.id
      end from public.tasks t where t.id = p_ref_id)
    when 'agenda_events' then '/agenda'
    when 'lab_demands' then '/agenda'
    else null
  end, '/notificacoes');
$$;
revoke all on function public._email_de_robo(text) from public, anon, authenticated;
revoke all on function public._email_link(text, uuid) from public, anon, authenticated;

-- Chama a função de envio na hora, se o pg_net e os segredos do Vault estiverem ligados
-- (os mesmos passos do agenda-sync, CONEXOES §5). Sem eles, o pg_cron cuida. Nunca falha.
create or replace function public._email_cutucar()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then
    return;
  end if;
  execute $sql$
    select net.http_post(
      url := s.url,
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.chave, 'Content-Type', 'application/json'),
      body := '{}'::jsonb)
    from (select
        (select decrypted_secret from vault.decrypted_secrets where name = 'enviar_emails_url') as url,
        (select decrypted_secret from vault.decrypted_secrets where name = 'enviar_emails_key') as chave) s
    where s.url is not null and s.chave is not null
  $sql$;
exception when others then
  null;
end;
$$;
revoke all on function public._email_cutucar() from public, anon, authenticated;

-- ============================================================================
-- 3. Enfileirar: cada aviso novo vira e-mail conforme a preferência
-- ============================================================================
create or replace function public._email_enfileirar_aviso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_mode public.email_mode;
  v_grupo text := new.kind::text || ':' || new.ref_table || ':' || new.ref_id;
  v_id bigint;
begin
  select u.email into v_email from auth.users u where u.id = new.user_id;
  if v_email is null or public._email_de_robo(v_email) then
    return null;
  end if;
  select p.mode into v_mode from public.email_preferences p
   where p.user_id = new.user_id and p.kind = new.kind;
  v_mode := coalesce(v_mode, public._email_mode_padrao(new.kind::text));
  if v_mode = 'SO_NO_APP'::public.email_mode then
    return null;
  end if;

  -- O mesmo assunto em 10 minutos vira um só e-mail (o texto fica o do aviso mais novo).
  if v_mode = 'NA_HORA'::public.email_mode then
    update public.email_outbox o
       set merged_count = o.merged_count + 1,
           subject = left(new.title, 200),
           body_text = left(coalesce(nullif(new.body, ''), new.title), 4000),
           notification_id = new.id
     where o.id = (
       select x.id from public.email_outbox x
       where x.user_id = new.user_id and x.group_key = v_grupo and x.status = 'PENDENTE'
         and x.attempts = 0 and x.created_at > pg_catalog.now() - interval '10 minutes'
       order by x.id desc limit 1
     )
    returning o.id into v_id;
    if v_id is not null then
      return null;
    end if;
  end if;

  insert into public.email_outbox (user_id, notification_id, kind, mode, subject, body_text, link, group_key)
  values (new.user_id, new.id, new.kind::text, v_mode, left(new.title, 200),
          left(coalesce(nullif(new.body, ''), new.title), 4000),
          public._email_link(new.ref_table, new.ref_id), v_grupo);

  if v_mode = 'NA_HORA'::public.email_mode then
    perform public._email_cutucar();
  end if;
  return null;
exception when others then
  -- Um problema no e-mail nunca impede o aviso no app.
  return null;
end;
$$;
revoke all on function public._email_enfileirar_aviso() from public, anon, authenticated;

create trigger trg_email_enfileirar_aviso
  after insert on public.notifications
  for each row execute function public._email_enfileirar_aviso();

-- Demanda atribuída também vira aviso (e, daí, e-mail).
create or replace function public._avisar_demanda_atribuida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.lab_demands;
begin
  if new.user_id is not distinct from (select auth.uid()) then
    return null;
  end if;
  select * into v_d from public.lab_demands where id = new.demand_id;
  perform public._notify(new.user_id, v_d.lab_id, 'DEMANDA_ATRIBUIDA'::public.notification_kind,
    'lab_demands', new.demand_id, 'Nova demanda para você',
    '"' || v_d.title || '"' || coalesce(', prazo ' || to_char(v_d.due_date, 'DD/MM/YYYY'), '') || '.',
    'DEMANDA_ATRIBUIDA:' || new.demand_id);
  return null;
exception when others then
  return null;
end;
$$;
revoke all on function public._avisar_demanda_atribuida() from public, anon, authenticated;

create trigger trg_avisar_demanda_atribuida
  after insert on public.lab_demand_assignees
  for each row execute function public._avisar_demanda_atribuida();

-- Convite pessoal do plano (H1) com e-mail: vai para o endereço informado pela coordenação.
create or replace function public._email_convite_do_plano()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lab text;
  v_titulo text;
begin
  if new.plan_id is null or new.invited_email is null
     or (tg_op = 'UPDATE' and new.invited_email is not distinct from old.invited_email
         and new.plan_id is not distinct from old.plan_id) then
    return null;
  end if;
  if public._email_de_robo(new.invited_email) then
    return null;
  end if;
  select l.name, wp.title into v_lab, v_titulo
    from public.work_plans wp
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
   where wp.id = new.plan_id;
  insert into public.email_outbox (to_email, kind, mode, subject, body_text, link, group_key)
  values (lower(new.invited_email), 'CONVITE', 'NA_HORA'::public.email_mode,
          left('Convite para o plano de trabalho no ' || coalesce(v_lab, 'laboratório'), 200),
          left('A coordenação do ' || coalesce(v_lab, 'laboratório') || ' preparou um plano de trabalho para você: "'
            || coalesce(v_titulo, 'Plano') || '". Crie sua conta pelo link abaixo; ele vale uma vez, até '
            || to_char(new.expires_at at time zone 'America/Belem', 'DD/MM/YYYY') || '.', 4000),
          '/convite/' || new.code, 'CONVITE:' || new.id);
  perform public._email_cutucar();
  return null;
exception when others then
  return null;
end;
$$;
revoke all on function public._email_convite_do_plano() from public, anon, authenticated;

create trigger trg_email_convite_do_plano
  after insert or update of plan_id, invited_email on public.invites
  for each row execute function public._email_convite_do_plano();

-- ============================================================================
-- 4. Funções da Edge Function enviar-emails (só service_role)
-- ============================================================================
create or replace function public.email_sent_today()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.email_outbox
   where status = 'ENVIADO' and sent_at >= date_trunc('day', pg_catalog.now() at time zone 'UTC') at time zone 'UTC';
$$;

-- Monta o resumo diário de quem já passou das 7h no fuso do laboratório e ainda não recebeu
-- o de hoje. Perto do limite (270 enviados), fica para depois.
create or replace function public.email_build_digests(p_limite_dia integer default 300)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
  v_feitos int := 0;
  v_corpo text;
begin
  if public.email_sent_today() >= greatest(p_limite_dia - 30, 0) then
    return 0;
  end if;
  for r in
    with pendentes as (
      select o.user_id, count(*) as n
        from public.email_outbox o
       where o.status = 'PENDENTE' and o.mode = 'RESUMO_DIARIO'
       group by o.user_id
    ), fuso as (
      select p.user_id, p.n,
             coalesce((
               select l.timezone from public.memberships m
               join public.umbrella_projects up on up.id = m.project_id
               join public.laboratories l on l.id = up.lab_id
               where m.user_id = p.user_id and m.status = 'ACTIVE'::public.membership_status
               order by m.created_at limit 1),
             (select l.timezone from public.laboratories l
               where p.user_id in (l.coordinator_id, l.vice_coordinator_id) limit 1),
             'America/Belem') as tz
        from pendentes p
    )
    select f.user_id, f.n, f.tz from fuso f
     where extract(hour from pg_catalog.now() at time zone f.tz) >= 7
       and not exists (
         select 1 from public.email_outbox d
         where d.user_id = f.user_id and d.kind = 'RESUMO'
           and (d.created_at at time zone f.tz)::date = (pg_catalog.now() at time zone f.tz)::date
       )
  loop
    select string_agg('• ' || x.subject, E'\n' order by x.created_at)
      into v_corpo
      from (select o.subject, o.created_at from public.email_outbox o
             where o.user_id = r.user_id and o.status = 'PENDENTE' and o.mode = 'RESUMO_DIARIO'
             order by o.created_at limit 20) x;
    if r.n > 20 then
      v_corpo := v_corpo || E'\n… e mais ' || (r.n - 20) || ' aviso(s) no app.';
    end if;
    insert into public.email_outbox (user_id, kind, mode, subject, body_text, link, group_key)
    values (r.user_id, 'RESUMO', 'NA_HORA'::public.email_mode,
            'Seu resumo do dia no lab-manager (' || r.n || ' aviso' || case when r.n > 1 then 's' else '' end || ')',
            left(v_corpo, 4000), '/notificacoes', 'RESUMO:' || r.user_id);
    update public.email_outbox o set status = 'NO_RESUMO'
     where o.user_id = r.user_id and o.status = 'PENDENTE' and o.mode = 'RESUMO_DIARIO';
    v_feitos := v_feitos + 1;
  end loop;
  return v_feitos;
end;
$$;

-- Reserva os e-mails "na hora" prontos, até o limite do dia. Devolve o destinatário e um link
-- novo de descadastro (o token em claro só existe aqui; o banco guarda o hash).
create or replace function public.email_claim(p_limit integer default 20, p_limite_dia integer default 300)
returns table (
  id bigint, to_email text, kind text, subject text, body_text text, link text,
  merged_count integer, unsubscribe_token text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_resta int := greatest(p_limite_dia - public.email_sent_today(), 0);
  r record;
  v_token text;
begin
  for r in
    update public.email_outbox o
       set attempts = o.attempts + 1,
           next_attempt_at = pg_catalog.now() + interval '5 minutes'
     where o.id in (
       select x.id from public.email_outbox x
        where x.status = 'PENDENTE' and x.mode = 'NA_HORA' and x.next_attempt_at <= pg_catalog.now()
        order by x.id
        limit least(greatest(coalesce(p_limit, 20), 1), 100, v_resta)
        for update skip locked
     )
    returning o.*
  loop
    v_token := null;
    if r.user_id is not null and r.kind not in ('RESUMO', 'CONVITE') then
      v_token := encode(extensions.gen_random_bytes(24), 'hex');
      insert into public.email_unsubscribe_tokens (token_hash, user_id, kind)
      values (encode(extensions.digest(v_token, 'sha256'), 'hex'), r.user_id, r.kind);
    end if;
    id := r.id;
    to_email := coalesce(r.to_email, (select u.email from auth.users u where u.id = r.user_id));
    kind := r.kind;
    subject := r.subject;
    body_text := r.body_text;
    link := r.link;
    merged_count := r.merged_count;
    unsubscribe_token := v_token;
    return next;
  end loop;
end;
$$;

create or replace function public.email_result(p_id bigint, p_ok boolean, p_error text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_ok then
    update public.email_outbox
       set status = 'ENVIADO', sent_at = pg_catalog.now(), last_error = null
     where id = p_id;
  else
    update public.email_outbox
       set last_error = left(coalesce(p_error, 'erro'), 500),
           status = case when attempts >= 5 then 'FALHOU' else 'PENDENTE' end,
           next_attempt_at = pg_catalog.now() + make_interval(mins => (2 ^ least(attempts, 6))::int)
     where id = p_id;
  end if;
end;
$$;

revoke all on function public.email_sent_today() from public, anon, authenticated;
revoke all on function public.email_build_digests(integer) from public, anon, authenticated;
revoke all on function public.email_claim(integer, integer) from public, anon, authenticated;
revoke all on function public.email_result(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.email_sent_today() to service_role;
grant execute on function public.email_build_digests(integer) to service_role;
grant execute on function public.email_claim(integer, integer) to service_role;
grant execute on function public.email_result(bigint, boolean, text) to service_role;

-- ============================================================================
-- 5. Descadastro de um clique (página pública /descadastrar?t=...)
-- ============================================================================
create or replace function public.email_unsubscribe(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_t public.email_unsubscribe_tokens;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then
    return jsonb_build_object('ok', false);
  end if;
  select * into v_t from public.email_unsubscribe_tokens
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  begin
    insert into public.email_preferences (user_id, kind, mode)
    values (v_t.user_id, v_t.kind::public.notification_kind, 'SO_NO_APP')
    on conflict (user_id, kind) do update set mode = 'SO_NO_APP', updated_at = pg_catalog.now();
  exception when invalid_text_representation then
    return jsonb_build_object('ok', false);
  end;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('email_preferences', v_t.user_id, 'EMAIL_DESCADASTRO', v_t.user_id,
          jsonb_build_object('tipo', v_t.kind));
  return jsonb_build_object('ok', true, 'tipo', v_t.kind);
end;
$$;
revoke all on function public.email_unsubscribe(text) from public;
grant execute on function public.email_unsubscribe(text) to anon, authenticated;
