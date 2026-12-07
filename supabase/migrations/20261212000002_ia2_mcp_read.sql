-- Fase 2A — IA-2: o lab-manager como servidor MCP (somente leitura).
--
-- A Edge Function `mcp` chama SÓ estas RPCs `ai_*`, com o token do próprio usuário. Regras:
--  - Só laboratórios com allow_external_ai = true (começa false; a coordenação liga, com aal2,
--    e cada mudança vai para o audit_log). Além disso, cada pessoa consente ao conectar.
--  - Só vínculos ACTIVE. Egressos não aparecem.
--  - Nunca devolvem: e-mail, telefone, foto, Lattes/currículos, matrícula e órgão, valor/prazo/
--    agência de bolsa, motivo e observação de saída, contato de egressos, dados de 2FA.
--  - Listas com no máximo 50 linhas; textos escritos por pessoas vão em `texto_do_usuario`,
--    cortados em 500 caracteres (com "cortado": true).
--  - Datas e horas no fuso do laboratório (campo `fuso`).
--  - Dados de supervisão (andamento_bolsista, revisoes_pendentes) exigem aal2 de quem é
--    coordenação, vice ou administrador.
--  - Cada chamada conta em ai_usage (300 leituras/dia) e vai ao audit_log (table_name = 'mcp',
--    action = 'AI_TOOL_CALL', sem argumentos de texto livre).
-- Desvio registrado: a ESPEC pede `stable`, mas contar uso e auditar escreve no banco; as
-- funções são `volatile`.

-- ============================================================================
-- 1. Interruptor do laboratório
-- ============================================================================
alter table public.laboratories
  add column allow_external_ai boolean not null default false;

create or replace function public.set_lab_external_ai(p_lab uuid, p_allow boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_antes boolean;
begin
  if not public.is_lab_coordinator(p_lab) then
    raise exception 'Só a coordenação do laboratório (com a verificação em duas etapas) muda esta opção.'
      using errcode = '42501';
  end if;
  select allow_external_ai into v_antes from public.laboratories where id = p_lab;
  update public.laboratories set allow_external_ai = p_allow where id = p_lab;
  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values ('laboratories', p_lab, 'IA_EXTERNA_ALTERADA', (select auth.uid()),
          jsonb_build_object('allow_external_ai', v_antes),
          jsonb_build_object('allow_external_ai', p_allow));
end;
$$;

revoke all on function public.set_lab_external_ai(uuid, boolean) from public, anon;
grant execute on function public.set_lab_external_ai(uuid, boolean) to authenticated;

-- ============================================================================
-- 2. Uso diário e registro
-- ============================================================================
create table public.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  dia date not null,
  leituras integer not null default 0,
  escritas integer not null default 0,
  primary key (user_id, dia)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;

-- Conta a chamada e registra. Lança o erro de limite acima de 300 leituras no dia.
create or replace function public._ai_registrar(p_ferramenta text, p_contagem integer)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_leituras integer;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  insert into public.ai_usage (user_id, dia, leituras)
  values (v_user, (pg_catalog.now() at time zone 'America/Belem')::date, 1)
  on conflict (user_id, dia) do update set leituras = public.ai_usage.leituras + 1
  returning leituras into v_leituras;
  if v_leituras > 300 then
    raise exception 'Limite diário do assistente atingido. Tente amanhã.';
  end if;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('mcp', v_user, 'AI_TOOL_CALL', v_user, jsonb_build_object(
    'ferramenta', p_ferramenta,
    'client_id', (select auth.jwt() ->> 'client_id'),
    'contagem_de_resultados', p_contagem
  ));
end;
$$;

revoke all on function public._ai_registrar(text, integer) from public, anon, authenticated;

-- Laboratórios em que a pessoa participa (vínculo ativo ou coordenação) E o recurso está ligado.
create or replace function public._ai_labs()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.id
  from public.laboratories l
  where l.allow_external_ai
    and (
      (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
      or exists (
        select 1 from public.memberships m
        join public.umbrella_projects up on up.id = m.project_id
        where up.lab_id = l.id
          and m.user_id = (select auth.uid())
          and m.status = 'ACTIVE'::public.membership_status
      )
    );
$$;

revoke all on function public._ai_labs() from public, anon, authenticated;

-- Texto escrito por pessoas, cortado em 500 caracteres.
create or replace function public._ai_texto(p_texto text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_texto is null or btrim(p_texto) = '' then null
    else jsonb_build_object(
      'texto_do_usuario', left(p_texto, 500),
      'cortado', char_length(p_texto) > 500
    )
  end;
$$;

revoke all on function public._ai_texto(text) from public, anon, authenticated;

-- Dados de supervisão: coordenação, vice e administrador precisam de aal2.
create or replace function public._ai_exigir_aal2_da_gestao()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.session_aal() <> 'aal2' and (
    exists (
      select 1 from public.laboratories l
      where (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
    )
    or exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()))
  ) then
    raise exception 'Para ver dados de supervisão, autorize o assistente depois de entrar com a verificação em duas etapas.'
      using errcode = '42501';
  end if;
end;
$$;

revoke all on function public._ai_exigir_aal2_da_gestao() from public, anon, authenticated;

-- Normalização para busca: sem acento e em minúsculas.
create or replace function public._ai_normalizar(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(translate(coalesce(p_texto, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'));
$$;

revoke all on function public._ai_normalizar(text) from public, anon, authenticated;

-- ============================================================================
-- 3. Ferramentas de leitura (9)
-- ============================================================================

-- quem_sou_eu
create or replace function public.ai_whoami()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
    'nome', p.full_name,
    'nivel', p.academic_level,
    'laboratorios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id,
        'nome', l.name,
        'fuso', l.timezone,
        'assistente_permitido', l.allow_external_ai,
        'papeis', (
          select coalesce(jsonb_agg(distinct papel), '[]'::jsonb) from (
            select 'coordenacao' as papel where l.coordinator_id = p.id
            union select 'vice-coordenacao' where l.vice_coordinator_id = p.id
            union select case m.role when 'REVIEWER' then 'revisao' else 'pesquisa' end
              from public.memberships m join public.umbrella_projects up on up.id = m.project_id
              where up.lab_id = l.id and m.user_id = p.id and m.status = 'ACTIVE'
            union select 'orientacao'
              from public.mentorships ms join public.umbrella_projects up on up.id = ms.project_id
              where up.lab_id = l.id and ms.mentor_id = p.id
          ) x
        )
      ) order by l.name)
      from public.laboratories l
      where p.id in (l.coordinator_id, l.vice_coordinator_id)
         or exists (
           select 1 from public.memberships m join public.umbrella_projects up on up.id = m.project_id
           where up.lab_id = l.id and m.user_id = p.id and m.status = 'ACTIVE'
         )
    ), '[]'::jsonb)
  ) into v
  from public.profiles p where p.id = (select auth.uid());
  perform public._ai_registrar('quem_sou_eu', 1);
  return v;
end;
$$;

-- minhas_pendencias: demandas e tarefas atribuídas à pessoa (tipo demanda | tarefa).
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
    join public.umbrella_projects up on up.id = t.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles creator on creator.id = t.created_by
    left join public.work_plans wp on wp.id = t.plan_id
    where t.status <> 'CONCLUIDA'
      and up.lab_id in (select public._ai_labs())
      and (p_lab is null or up.lab_id = p_lab)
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

-- minha_agenda: a mesma agenda do app, só nos laboratórios permitidos; janela de até 62 dias.
create or replace function public.ai_my_agenda(p_de date, p_ate date, p_lab uuid default null)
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
    raise exception 'A janela da agenda vai de 1 a 62 dias.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i ->> 'item_id',
      'tipo', i ->> 'item_type',
      'titulo', i ->> 'title',
      'data', i ->> 'agenda_date',
      'inicio', case when i ->> 'starts_at' is not null then
        to_char(((i ->> 'starts_at')::timestamptz) at time zone (i ->> 'lab_timezone'), 'YYYY-MM-DD"T"HH24:MI') end,
      'fim', case when i ->> 'ends_at' is not null then
        to_char(((i ->> 'ends_at')::timestamptz) at time zone (i ->> 'lab_timezone'), 'YYYY-MM-DD"T"HH24:MI') end,
      'local', i ->> 'location',
      'link_da_chamada', i ->> 'meeting_url',
      'laboratorio', i ->> 'lab_name',
      'fuso', i ->> 'lab_timezone',
      'situacao', i ->> 'status',
      'participantes', (select coalesce(jsonb_agg(p ->> 'full_name'), '[]'::jsonb) from jsonb_array_elements(i -> 'people') p),
      'descricao', public._ai_texto(i ->> 'description')
    )), '[]'::jsonb)
  into v_itens
  from (
    select i from jsonb_array_elements(public.my_agenda_items(p_de, p_ate, p_lab)) i
    where (i ->> 'lab_id')::uuid in (select public._ai_labs())
    limit 50
  ) x(i);
  perform public._ai_registrar('minha_agenda', jsonb_array_length(v_itens));
  return jsonb_build_object('de', p_de, 'ate', p_ate, 'itens', v_itens);
end;
$$;

-- buscar_pessoa: até 10 candidatos entre as pessoas que o usuário já vê (vínculo ativo).
create or replace function public.ai_find_person(p_nome text, p_lab uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
  v_busca text := public._ai_normalizar(btrim(coalesce(p_nome, '')));
begin
  if char_length(v_busca) < 2 then
    raise exception 'Escreva pelo menos 2 letras do nome.';
  end if;
  select coalesce(jsonb_agg(c order by c ->> 'nome'), '[]'::jsonb) into v_itens
  from (
    select distinct on (p.id, up.id) jsonb_build_object(
      'id', p.id, 'nome', p.full_name, 'nivel', p.academic_level,
      'laboratorio', l.name, 'projeto', up.code,
      'papel', case m.role when 'REVIEWER' then 'revisao' else 'pesquisa' end
    ) as c
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    join public.umbrella_projects up on up.id = m.project_id
    join public.laboratories l on l.id = up.lab_id
    where m.status = 'ACTIVE'
      and l.id in (select public._ai_labs())
      and (p_lab is null or l.id = p_lab)
      and public.shares_project_with(p.id)
      and public._ai_normalizar(p.full_name) like '%' || v_busca || '%'
    limit 10
  ) x;
  perform public._ai_registrar('buscar_pessoa', jsonb_array_length(v_itens));
  return jsonb_build_object('candidatos', v_itens);
end;
$$;

-- andamento_bolsista: só quem supervisiona pelo menos um plano da pessoa.
create or replace function public.ai_researcher_progress(p_pessoa uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_planos jsonb;
  v_nome text;
begin
  perform public._ai_exigir_aal2_da_gestao();
  if not exists (
    select 1 from public.work_plans wp
    join public.umbrella_projects up on up.id = wp.project_id
    where wp.researcher_id = p_pessoa
      and up.lab_id in (select public._ai_labs())
      and public.can_supervise_plan(wp.id)
  ) then
    raise exception 'Você não acompanha planos dessa pessoa.' using errcode = '42501';
  end if;
  select full_name into v_nome from public.profiles where id = p_pessoa;

  select coalesce(jsonb_agg(jsonb_build_object(
    'plano', wp.title,
    'projeto', up.code,
    'situacao', wp.status,
    'fuso', l.timezone,
    'atividades_validadas_pct', (
      select round(avg(coalesce(ap.validated_progress, 0))::numeric, 1)
      from public.schedule_activities a
      left join public.activity_progress ap on ap.activity_id = a.id
      where a.plan_id = wp.id
        and not exists (select 1 from public.schedule_activities f where f.parent_id = a.id)
    ),
    'ultimos_relatorios', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'periodo', to_char(x.period_start, 'DD/MM') || ' a ' || to_char(x.period_end, 'DD/MM/YYYY'),
        'situacao', x.status, 'enviado_em', x.submitted_at) order by x.period_start desc), '[]'::jsonb)
      from (
        select rs.period_start, rs.period_end, pr.status, pr.submitted_at
        from public.periodic_reports pr join public.report_slots rs on rs.id = pr.slot_id
        where pr.plan_id = wp.id order by rs.period_start desc limit 3
      ) x
    ),
    'prazos_atrasados', (
      select count(*) from public.report_slots rs
      where rs.plan_id = wp.id and rs.due_date < (pg_catalog.now() at time zone l.timezone)::date
        and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)
    ),
    'proximo_prazo', (
      select min(rs.due_date) from public.report_slots rs
      where rs.plan_id = wp.id and rs.due_date >= (pg_catalog.now() at time zone l.timezone)::date
        and not exists (select 1 from public.periodic_reports pr where pr.slot_id = rs.id)
    ),
    'ultima_reuniao', (
      select max((e.starts_at at time zone l.timezone)::date)
      from public.agenda_events e
      join public.agenda_event_participants ep on ep.event_id = e.id and ep.user_id = p_pessoa
      where not e.cancelled and e.starts_at <= pg_catalog.now() and e.lab_id = l.id
    )
  ) order by wp.title), '[]'::jsonb)
  into v_planos
  from public.work_plans wp
  join public.umbrella_projects up on up.id = wp.project_id
  join public.laboratories l on l.id = up.lab_id
  where wp.researcher_id = p_pessoa
    and wp.status in ('APPROVED', 'SUSPENDED', 'COMPLETED', 'SUBMITTED', 'NEEDS_REVISION')
    and up.lab_id in (select public._ai_labs())
    and public.can_supervise_plan(wp.id);

  perform public._ai_registrar('andamento_bolsista', jsonb_array_length(v_planos));
  return jsonb_build_object('pessoa', v_nome, 'planos', v_planos);
end;
$$;

-- revisoes_pendentes: relatórios aguardando revisão nos planos que a pessoa supervisiona.
create or replace function public.ai_pending_reviews()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
begin
  perform public._ai_exigir_aal2_da_gestao();
  select coalesce(jsonb_agg(x order by x ->> 'enviado_em'), '[]'::jsonb) into v_itens
  from (
    select jsonb_build_object(
      'pessoa', p.full_name,
      'plano', wp.title,
      'projeto', up.code,
      'periodo', to_char(rs.period_start, 'DD/MM') || ' a ' || to_char(rs.period_end, 'DD/MM/YYYY'),
      'enviado_em', coalesce(pr.resubmitted_at, pr.submitted_at),
      'reenviado', pr.resubmitted_at is not null,
      'dias_esperando', floor(extract(epoch from (pg_catalog.now() - coalesce(pr.resubmitted_at, pr.submitted_at))) / 86400)::int,
      'fuso', l.timezone
    ) as x
    from public.periodic_reports pr
    join public.report_slots rs on rs.id = pr.slot_id
    join public.work_plans wp on wp.id = pr.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles p on p.id = pr.researcher_id
    where pr.status = 'SUBMITTED'
      and wp.id in (select public.supervised_plan_ids())
      and l.id in (select public._ai_labs())
    order by coalesce(pr.resubmitted_at, pr.submitted_at)
    limit 50
  ) y(x);
  perform public._ai_registrar('revisoes_pendentes', jsonb_array_length(v_itens));
  return jsonb_build_object('itens', v_itens);
end;
$$;

-- resumo_do_dia: reuniões do dia (participantes só com nome), prazos do dia e, para quem
-- revisa, quantos relatórios aguardam.
create or replace function public.ai_day_summary(p_data date default null, p_lab uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_dia date := coalesce(p_data, (pg_catalog.now() at time zone 'America/Belem')::date);
  v_agenda jsonb;
  v_aguardando integer;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
      'tipo', i ->> 'item_type',
      'titulo', i ->> 'title',
      'inicio', case when i ->> 'starts_at' is not null then
        to_char(((i ->> 'starts_at')::timestamptz) at time zone (i ->> 'lab_timezone'), 'HH24:MI') end,
      'fim', case when i ->> 'ends_at' is not null then
        to_char(((i ->> 'ends_at')::timestamptz) at time zone (i ->> 'lab_timezone'), 'HH24:MI') end,
      'link_da_chamada', i ->> 'meeting_url',
      'participantes', (select coalesce(jsonb_agg(p ->> 'full_name'), '[]'::jsonb) from jsonb_array_elements(i -> 'people') p),
      'laboratorio', i ->> 'lab_name',
      'fuso', i ->> 'lab_timezone'
    )), '[]'::jsonb)
  into v_agenda
  from (
    select i from jsonb_array_elements(public.my_agenda_items(v_dia, v_dia, p_lab)) i
    where (i ->> 'lab_id')::uuid in (select public._ai_labs())
    limit 50
  ) x(i);

  select count(*) into v_aguardando
  from public.periodic_reports pr
  join public.work_plans wp on wp.id = pr.plan_id
  join public.umbrella_projects up on up.id = wp.project_id
  where pr.status = 'SUBMITTED'
    and wp.id in (select public.supervised_plan_ids())
    and up.lab_id in (select public._ai_labs());

  perform public._ai_registrar('resumo_do_dia', jsonb_array_length(v_agenda));
  return jsonb_build_object('dia', v_dia, 'itens', v_agenda, 'relatorios_aguardando_revisao', v_aguardando);
end;
$$;

-- avisos_nao_lidos: avisos do mural sem ciência.
create or replace function public.ai_unread_announcements()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
begin
  select coalesce(jsonb_agg(x order by x ->> 'data' desc), '[]'::jsonb) into v_itens
  from (
    select jsonb_build_object(
      'titulo', a.title,
      'gravidade', a.severity,
      'data', a.created_at,
      'laboratorio', l.name,
      'texto', public._ai_texto(a.body)
    ) as x
    from public.lab_announcements a
    join public.laboratories l on l.id = a.lab_id
    where public.can_view_announcement(a.id)
      and a.lab_id in (select public._ai_labs())
      and not exists (
        select 1 from public.lab_announcement_reads r
        where r.announcement_id = a.id and r.user_id = (select auth.uid())
      )
    order by a.created_at desc
    limit 50
  ) y(x);
  perform public._ai_registrar('avisos_nao_lidos', jsonb_array_length(v_itens));
  return jsonb_build_object('itens', v_itens);
end;
$$;

-- minhas_notificacoes (9ª): notificações não lidas do app (G2), só dos laboratórios permitidos.
create or replace function public.ai_my_notifications()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
begin
  select coalesce(jsonb_agg(x order by x ->> 'data' desc), '[]'::jsonb) into v_itens
  from (
    select jsonb_build_object('tipo', n.kind, 'titulo', n.title, 'detalhe', n.body, 'data', n.created_at) as x
    from public.notifications n
    where n.user_id = (select auth.uid())
      and n.read_at is null
      and n.lab_id in (select public._ai_labs())
    order by n.created_at desc
    limit 50
  ) y(x);
  perform public._ai_registrar('minhas_notificacoes', jsonb_array_length(v_itens));
  return jsonb_build_object('itens', v_itens);
end;
$$;

-- Laboratórios da pessoa e se o assistente está ligado em cada um (tela "Assistentes de IA").
create or replace function public.my_labs_external_ai()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'nome', l.name, 'permitido', l.allow_external_ai,
    'coordena', public.is_lab_coordinator(l.id)
  ) order by l.name), '[]'::jsonb)
  from public.laboratories l
  where (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
     or exists (
       select 1 from public.memberships m join public.umbrella_projects up on up.id = m.project_id
       where up.lab_id = l.id and m.user_id = (select auth.uid()) and m.status = 'ACTIVE'
     );
$$;

revoke all on function public.ai_whoami() from public, anon;
revoke all on function public.ai_my_pending(text, uuid) from public, anon;
revoke all on function public.ai_my_agenda(date, date, uuid) from public, anon;
revoke all on function public.ai_find_person(text, uuid) from public, anon;
revoke all on function public.ai_researcher_progress(uuid) from public, anon;
revoke all on function public.ai_pending_reviews() from public, anon;
revoke all on function public.ai_day_summary(date, uuid) from public, anon;
revoke all on function public.ai_unread_announcements() from public, anon;
revoke all on function public.ai_my_notifications() from public, anon;
revoke all on function public.my_labs_external_ai() from public, anon;
grant execute on function public.ai_whoami() to authenticated;
grant execute on function public.ai_my_pending(text, uuid) to authenticated;
grant execute on function public.ai_my_agenda(date, date, uuid) to authenticated;
grant execute on function public.ai_find_person(text, uuid) to authenticated;
grant execute on function public.ai_researcher_progress(uuid) to authenticated;
grant execute on function public.ai_pending_reviews() to authenticated;
grant execute on function public.ai_day_summary(date, uuid) to authenticated;
grant execute on function public.ai_unread_announcements() to authenticated;
grant execute on function public.ai_my_notifications() to authenticated;
grant execute on function public.my_labs_external_ai() to authenticated;
