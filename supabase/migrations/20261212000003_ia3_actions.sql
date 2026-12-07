-- Fase 2A — IA-3: ações pelo assistente, sempre em dois passos, e duas ferramentas de relatório.
--
-- ESPEC-IA, Bloco D, com os ajustes do prompt de fechamento:
--  - Nenhuma ferramenta de escrita age direto. propor_* valida e grava uma proposta (10 minutos);
--    confirmar_acao executa a RPC ORIGINAL, que repete as checagens de permissão.
--  - A validação da proposta é um ENSAIO da RPC original numa subtransação desfeita: as regras
--    são exatamente as mesmas do app, sem cópia.
--  - Sem Google Meet e Microsoft Teams nesta etapa (chegam na IA-5): a chamada é nenhuma ou link.
--  - propor_status_tarefa: as regras de tasks (can_edit_task). Concluir tarefa NÃO é entrega.
--  - Limite: 20 ações confirmadas por dia (ai_usage.escritas). Reunião criada pelo assistente
--    vira notificação para quem marcou (notifications, G2).

alter type public.notification_kind add value if not exists 'REUNIAO_PELO_ASSISTENTE';

alter table public.agenda_events
  add column created_via text not null default 'APP'
  constraint agenda_events_created_via_chk check (created_via in ('APP', 'ASSISTENTE'));
alter table public.lab_demands
  add column created_via text not null default 'APP'
  constraint lab_demands_created_via_chk check (created_via in ('APP', 'ASSISTENTE'));

-- ============================================================================
-- 1. Propostas
-- ============================================================================
create table public.ai_pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text,
  kind text not null
    constraint ai_pending_actions_kind_chk
    check (kind in ('REUNIAO', 'CANCELAR_REUNIAO', 'DEMANDA', 'STATUS_DEMANDA', 'STATUS_TAREFA')),
  payload jsonb not null,
  resumo text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  status text not null default 'PENDENTE'
    constraint ai_pending_actions_status_chk
    check (status in ('PENDENTE', 'CONFIRMADA', 'EXPIRADA', 'DESCARTADA')),
  decided_at timestamptz,
  result_id uuid
);
create index idx_ai_pending_actions_user on public.ai_pending_actions (user_id, created_at desc);
alter table public.ai_pending_actions enable row level security;
revoke all on public.ai_pending_actions from public, anon, authenticated;

-- O laboratório precisa estar ligado para o assistente e a pessoa precisa participar dele.
create or replace function public._ai_exigir_lab(p_lab uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_lab is null or p_lab not in (select public._ai_labs()) then
    raise exception 'O assistente não pode agir neste laboratório: ele está desligado ou você não participa dele.'
      using errcode = '42501';
  end if;
end;
$$;

revoke all on function public._ai_exigir_lab(uuid) from public, anon, authenticated;

create or replace function public._ai_nomes(p_ids uuid[])
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select string_agg(p.full_name, ', ' order by p.full_name)
  from public.profiles p where p.id = any (coalesce(p_ids, '{}'::uuid[]));
$$;

revoke all on function public._ai_nomes(uuid[]) from public, anon, authenticated;

-- Grava a proposta (e vence as antigas da pessoa) e devolve { acao_id, resumo }.
create or replace function public._ai_proposta(p_kind text, p_payload jsonb, p_resumo text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  update public.ai_pending_actions
     set status = 'EXPIRADA', decided_at = pg_catalog.now()
   where user_id = v_user and status = 'PENDENTE' and expires_at <= pg_catalog.now();
  insert into public.ai_pending_actions (user_id, client_id, kind, payload, resumo)
  values (v_user, (select auth.jwt() ->> 'client_id'), p_kind, p_payload, p_resumo)
  returning id into v_id;
  return jsonb_build_object(
    'acao_id', v_id,
    'resumo', p_resumo,
    'valida_por_minutos', 10,
    'proximo_passo', 'Mostre o resumo à pessoa. Só chame confirmar_acao depois que ela disser que confirma.'
  );
end;
$$;

revoke all on function public._ai_proposta(text, jsonb, text) from public, anon, authenticated;

-- Situações em português (o que a IA manda e o que ela lê).
create or replace function public._ai_situacao_demanda(p text)
returns public.demand_status
language sql
immutable
set search_path = ''
as $$
  select case lower(coalesce(p, ''))
    when 'aberta' then 'OPEN'::public.demand_status
    when 'em_andamento' then 'IN_PROGRESS'::public.demand_status
    when 'concluida' then 'DONE'::public.demand_status
    when 'cancelada' then 'CANCELLED'::public.demand_status
  end;
$$;

create or replace function public._ai_situacao_tarefa(p text)
returns public.task_status
language sql
immutable
set search_path = ''
as $$
  select case lower(coalesce(p, ''))
    when 'nao_iniciada' then 'NAO_INICIADA'::public.task_status
    when 'em_andamento' then 'EM_ANDAMENTO'::public.task_status
    when 'concluida' then 'CONCLUIDA'::public.task_status
  end;
$$;

revoke all on function public._ai_situacao_demanda(text) from public, anon, authenticated;
revoke all on function public._ai_situacao_tarefa(text) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- propor_reuniao: horário no fuso do laboratório ("2026-12-06T10:00"); 30 minutos por padrão.
-- ----------------------------------------------------------------------------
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
  v_url text := nullif(btrim(coalesce(p_link, '')), '');
  v_nomes text;
  v_resumo text;
begin
  perform public._ai_exigir_lab(p_lab);
  if v_chamada not in ('nenhuma', 'link', 'meet', 'teams') then
    raise exception 'A chamada deve ser nenhuma, link, meet ou teams.';
  end if;
  if v_chamada in ('meet', 'teams') then
    raise exception 'Google Meet e Microsoft Teams ainda não estão ligados no lab-manager. Marque com um link (https://) ou sem chamada.';
  end if;
  if v_chamada = 'link' and v_url is null then
    raise exception 'Informe o link da chamada (https://).';
  end if;
  if v_chamada = 'nenhuma' then
    v_url := null;
  end if;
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

  -- Ensaio: as mesmas checagens do app (escopo, permissão, título, participantes do escopo).
  begin
    perform public.create_agenda_event(p_lab, p_projeto, p_plano, 'MEETING'::public.agenda_event_kind,
      p_titulo, null, v_ini, v_fim, p_local, v_url, p_participantes);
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
    case when v_url is null then 'sem chamada' else 'chamada pelo link ' || v_url end);

  perform public._ai_registrar('propor_reuniao', 1);
  return public._ai_proposta('REUNIAO', jsonb_build_object(
    'lab', p_lab, 'projeto', p_projeto, 'plano', p_plano, 'titulo', btrim(p_titulo),
    'inicio', v_ini, 'fim', v_fim, 'local', p_local, 'link', v_url,
    'participantes', to_jsonb(coalesce(p_participantes, '{}'::uuid[]))
  ), v_resumo);
end;
$$;

-- ----------------------------------------------------------------------------
-- propor_cancelar_reuniao: pelo assistente, só a reunião que a própria pessoa marcou.
-- ----------------------------------------------------------------------------
create or replace function public.ai_propose_cancel_meeting(p_evento uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_evt public.agenda_events;
  v_tz text;
begin
  select * into v_evt from public.agenda_events where id = p_evento;
  if not found or not public.can_view_agenda_event(p_evento) then
    raise exception 'Reunião não encontrada.';
  end if;
  perform public._ai_exigir_lab(v_evt.lab_id);
  if v_evt.created_by <> (select auth.uid()) then
    raise exception 'Pelo assistente, só dá para cancelar reunião que você mesmo marcou.' using errcode = '42501';
  end if;
  if v_evt.cancelled then
    raise exception 'Esta reunião já está cancelada.';
  end if;
  select l.timezone into v_tz from public.laboratories l where l.id = v_evt.lab_id;

  perform public._ai_registrar('propor_cancelar_reuniao', 1);
  return public._ai_proposta('CANCELAR_REUNIAO', jsonb_build_object('evento', p_evento),
    format('Cancelar a reunião "%s" de %s às %s (%s). Ela sai da agenda de todos os participantes.',
      v_evt.title,
      to_char(v_evt.starts_at at time zone v_tz, 'DD/MM/YYYY'),
      to_char(v_evt.starts_at at time zone v_tz, 'HH24:MI'),
      v_tz));
end;
$$;

-- ----------------------------------------------------------------------------
-- propor_demanda
-- ----------------------------------------------------------------------------
create or replace function public.ai_propose_demand(
  p_lab uuid,
  p_titulo text,
  p_prazo date,
  p_prioridade text default 'normal',
  p_responsaveis uuid[] default null,
  p_descricao text default null,
  p_projeto uuid default null,
  p_plano uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_prioridade public.demand_priority;
  v_tz text;
begin
  perform public._ai_exigir_lab(p_lab);
  v_prioridade := case lower(coalesce(p_prioridade, 'normal'))
    when 'normal' then 'NORMAL'::public.demand_priority
    when 'alta' then 'HIGH'::public.demand_priority
    when 'urgente' then 'URGENT'::public.demand_priority
  end;
  if v_prioridade is null then
    raise exception 'A prioridade deve ser normal, alta ou urgente.';
  end if;
  select l.timezone into v_tz from public.laboratories l where l.id = p_lab;
  if p_prazo is not null and p_prazo < (pg_catalog.now() at time zone v_tz)::date then
    raise exception 'Esse prazo já passou. Escolha hoje ou uma data futura.';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_responsaveis, '{}'::uuid[])) u(id)
    where not exists (select 1 from public.profiles p where p.id = u.id)
  ) then
    raise exception 'Responsável não encontrado. Use buscar_pessoa para achar o id certo.';
  end if;

  begin
    perform public.create_lab_demand(p_lab, p_projeto, p_plano, p_titulo, p_descricao, v_prioridade,
      p_prazo, null, p_responsaveis);
    raise exception using errcode = 'LM001', message = 'ensaio';
  exception when sqlstate 'LM001' then
    null;
  end;

  perform public._ai_registrar('propor_demanda', 1);
  return public._ai_proposta('DEMANDA', jsonb_build_object(
    'lab', p_lab, 'projeto', p_projeto, 'plano', p_plano, 'titulo', btrim(p_titulo),
    'descricao', p_descricao, 'prioridade', v_prioridade, 'prazo', p_prazo,
    'responsaveis', to_jsonb(coalesce(p_responsaveis, '{}'::uuid[]))
  ), format('Demanda "%s" para %s, prazo %s, prioridade %s.',
    btrim(p_titulo),
    coalesce(public._ai_nomes(p_responsaveis), 'ninguém ainda'),
    to_char(p_prazo, 'DD/MM/YYYY'),
    lower(coalesce(p_prioridade, 'normal'))));
end;
$$;

-- ----------------------------------------------------------------------------
-- propor_status_demanda
-- ----------------------------------------------------------------------------
create or replace function public.ai_propose_demand_status(p_demanda uuid, p_situacao text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_d public.lab_demands;
  v_novo public.demand_status := public._ai_situacao_demanda(p_situacao);
begin
  if v_novo is null then
    raise exception 'A situação deve ser aberta, em_andamento, concluida ou cancelada.';
  end if;
  select * into v_d from public.lab_demands where id = p_demanda;
  if not found or not public.can_view_demand(p_demanda) then
    raise exception 'Demanda não encontrada.';
  end if;
  perform public._ai_exigir_lab(v_d.lab_id);
  if v_d.status = v_novo then
    raise exception 'A demanda já está nessa situação.';
  end if;

  begin
    perform public.update_lab_demand_status(p_demanda, v_novo, null);
    raise exception using errcode = 'LM001', message = 'ensaio';
  exception when sqlstate 'LM001' then
    null;
  end;

  perform public._ai_registrar('propor_status_demanda', 1);
  return public._ai_proposta('STATUS_DEMANDA',
    jsonb_build_object('demanda', p_demanda, 'situacao', v_novo),
    format('Mudar a demanda "%s" para %s.', v_d.title, replace(lower(p_situacao), '_', ' ')));
end;
$$;

-- ----------------------------------------------------------------------------
-- propor_status_tarefa: as regras de tasks. Concluir tarefa não é entrega.
-- ----------------------------------------------------------------------------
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
  select up.lab_id into v_lab from public.umbrella_projects up where up.id = v_t.project_id;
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

-- ============================================================================
-- 2. Confirmar e descartar
-- ============================================================================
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
        array(select jsonb_array_elements_text(v_p -> 'participantes')::uuid));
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

create or replace function public.ai_discard_action(p_acao uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.ai_pending_actions
     set status = 'DESCARTADA', decided_at = pg_catalog.now()
   where id = p_acao and user_id = (select auth.uid()) and status = 'PENDENTE';
  if not found then
    raise exception 'Ação não encontrada ou já decidida.';
  end if;
  perform public._ai_registrar('descartar_acao', 1);
  return jsonb_build_object('descartada', true);
end;
$$;

-- marcar_aviso_lido: inofensivo, sem confirmação.
create or replace function public.ai_mark_announcement_read(p_aviso uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_lab uuid;
begin
  select a.lab_id into v_lab from public.lab_announcements a where a.id = p_aviso;
  if v_lab is null or not public.can_view_announcement(p_aviso) then
    raise exception 'Aviso não encontrado.';
  end if;
  perform public._ai_exigir_lab(v_lab);
  perform public.mark_announcement_read(p_aviso);
  perform public._ai_registrar('marcar_aviso_lido', 1);
  return jsonb_build_object('lido', true);
end;
$$;

-- ============================================================================
-- 3. Relatórios (a IA escreve o texto; o servidor só entrega os dados)
-- ============================================================================
create or replace function public.ai_meetings_report(p_de date, p_ate date, p_lab uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
begin
  if p_ate < p_de or p_ate - p_de > 62 then
    raise exception 'O período do relatório vai de 1 a 62 dias.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i ->> 'item_id',
      'tipo', lower(i ->> 'subtype'),
      'titulo', i ->> 'title',
      'inicio', to_char(((i ->> 'starts_at')::timestamptz) at time zone (i ->> 'lab_timezone'), 'YYYY-MM-DD"T"HH24:MI'),
      'fim', case when i ->> 'ends_at' is not null then
        to_char(((i ->> 'ends_at')::timestamptz) at time zone (i ->> 'lab_timezone'), 'YYYY-MM-DD"T"HH24:MI') end,
      'situacao', case
        when (i ->> 'cancelled')::boolean then 'cancelada'
        when coalesce((i ->> 'ends_at')::timestamptz, (i ->> 'starts_at')::timestamptz) <= pg_catalog.now() then 'realizada'
        else 'futura' end,
      'local', i ->> 'location',
      'link_da_chamada', i ->> 'meeting_url',
      'marcada_por', i ->> 'creator_name',
      'participantes', (select coalesce(jsonb_agg(p ->> 'full_name'), '[]'::jsonb) from jsonb_array_elements(i -> 'people') p),
      'laboratorio', i ->> 'lab_name',
      'fuso', i ->> 'lab_timezone'
    ) order by i ->> 'starts_at'), '[]'::jsonb)
  into v_itens
  from (
    select i from jsonb_array_elements(public.my_agenda_items(p_de, p_ate, p_lab, true)) i
    where i ->> 'item_type' = 'EVENT'
      and (i ->> 'lab_id')::uuid in (select public._ai_labs())
    order by i ->> 'starts_at'
    limit 50
  ) x(i);
  perform public._ai_registrar('relatorio_reunioes', jsonb_array_length(v_itens));
  return jsonb_build_object('de', p_de, 'ate', p_ate, 'reunioes', v_itens);
end;
$$;

-- relatorio_andamento_equipe: uma linha por plano supervisionado (supervised_plan_ids()).
create or replace function public.ai_team_progress(p_lab uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_linhas jsonb;
begin
  perform public._ai_exigir_aal2_da_gestao();
  select coalesce(jsonb_agg(x order by x ->> 'pessoa', x ->> 'plano'), '[]'::jsonb)
  into v_linhas
  from (
    select jsonb_build_object(
      'pessoa', p.full_name,
      'nivel', p.academic_level,
      'plano', wp.title,
      'projeto', up.code,
      'laboratorio', l.name,
      'situacao_do_plano', wp.status,
      'atividades_validadas_pct', (
        select round(avg(coalesce(ap.validated_progress, 0))::numeric, 1)
        from public.schedule_activities a
        left join public.activity_progress ap on ap.activity_id = a.id
        where a.plan_id = wp.id
          and not exists (select 1 from public.schedule_activities f where f.parent_id = a.id)
      ),
      'relatorios_em_dia', (
        select count(*) from public.periodic_reports pr join public.report_slots rs on rs.id = pr.slot_id
        where pr.plan_id = wp.id and (pr.submitted_at at time zone l.timezone)::date <= rs.due_date
      ),
      'relatorios_atrasados', (
        select count(*) from public.report_slots rs
        where rs.plan_id = wp.id and rs.due_date < (pg_catalog.now() at time zone l.timezone)::date
          and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)
      ),
      'aguardando_revisao', (
        select count(*) from public.periodic_reports pr
        where pr.plan_id = wp.id and pr.status = 'SUBMITTED'::public.report_status
      ),
      'fuso', l.timezone
    ) as x
    from public.work_plans wp
    join public.profiles p on p.id = wp.researcher_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    where wp.id in (select public.supervised_plan_ids())
      and wp.status in ('APPROVED', 'SUSPENDED', 'SUBMITTED', 'NEEDS_REVISION')
      and up.lab_id in (select public._ai_labs())
      and (p_lab is null or up.lab_id = p_lab)
    order by p.full_name, wp.title
    limit 50
  ) t;
  if jsonb_array_length(v_linhas) = 0 and not exists (select 1 from public.supervised_plan_ids()) then
    raise exception 'Você não supervisiona planos de bolsistas.' using errcode = '42501';
  end if;
  perform public._ai_registrar('relatorio_andamento_equipe', jsonb_array_length(v_linhas));
  return jsonb_build_object('equipe', v_linhas);
end;
$$;

-- ============================================================================
-- 4. Permissões
-- ============================================================================
revoke all on function public.ai_propose_meeting(uuid, text, timestamp, timestamp, uuid[], text, text, uuid, uuid, text) from public, anon;
revoke all on function public.ai_propose_cancel_meeting(uuid) from public, anon;
revoke all on function public.ai_propose_demand(uuid, text, date, text, uuid[], text, uuid, uuid) from public, anon;
revoke all on function public.ai_propose_demand_status(uuid, text) from public, anon;
revoke all on function public.ai_propose_task_status(uuid, text) from public, anon;
revoke all on function public.ai_confirm_action(uuid) from public, anon;
revoke all on function public.ai_discard_action(uuid) from public, anon;
revoke all on function public.ai_mark_announcement_read(uuid) from public, anon;
revoke all on function public.ai_meetings_report(date, date, uuid) from public, anon;
revoke all on function public.ai_team_progress(uuid) from public, anon;
grant execute on function public.ai_propose_meeting(uuid, text, timestamp, timestamp, uuid[], text, text, uuid, uuid, text) to authenticated;
grant execute on function public.ai_propose_cancel_meeting(uuid) to authenticated;
grant execute on function public.ai_propose_demand(uuid, text, date, text, uuid[], text, uuid, uuid) to authenticated;
grant execute on function public.ai_propose_demand_status(uuid, text) to authenticated;
grant execute on function public.ai_propose_task_status(uuid, text) to authenticated;
grant execute on function public.ai_confirm_action(uuid) to authenticated;
grant execute on function public.ai_discard_action(uuid) to authenticated;
grant execute on function public.ai_mark_announcement_read(uuid) to authenticated;
grant execute on function public.ai_meetings_report(date, date, uuid) to authenticated;
grant execute on function public.ai_team_progress(uuid) to authenticated;
