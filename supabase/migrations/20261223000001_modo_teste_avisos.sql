-- Modo teste — T4: aviso de vencimento, [Teste] nos convites e Google na limpeza.
--
--  - Um dia antes de apagar, a dona do teste recebe o aviso MODO_TESTE (e o e-mail, na hora) com
--    o caminho para "Manter por mais 7 dias" (Meu perfil → Modo teste). A função modo-teste chama
--    _sandboxes_avisar_vencimento na limpeza diária.
--  - Convites de laboratório de teste levam "[Teste]" e a linha de ambiente de teste: pelo Brevo
--    (convite pessoal do plano) e pelo Gmail (prepare_invite_email devolve teste_de).
--  - Limpeza: os eventos do teste que foram para o Google Agenda são cancelados antes (o agenda-sync
--    cancela lá), sem avisos nem e-mails; a função revoga as conexões Google das contas de teste.

-- ============================================================================
-- 1. Aviso MODO_TESTE: na hora, com link para o Modo teste
-- ============================================================================
create or replace function public._email_mode_padrao(p_kind text)
returns public.email_mode
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind in ('TAREFA_ATRIBUIDA', 'DEMANDA_ATRIBUIDA', 'PLANO_ATRIBUIDO', 'REUNIAO_MARCADA',
                    'REUNIAO_CANCELADA', 'REUNIAO_PELO_ASSISTENTE', 'MENSAGEM', 'MENCAO', 'MODO_TESTE')
      then 'NA_HORA'::public.email_mode
    else 'RESUMO_DIARIO'::public.email_mode
  end;
$$;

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
    when 'conversations' then '/mensagens/' || p_ref_id
    when 'sandboxes' then '/perfil#modo-teste'
    else null
  end, '/notificacoes');
$$;
revoke all on function public._email_link(text, uuid) from public, anon, authenticated;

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
        when 'conversations' then '/mensagens/' || n.ref_id
        when 'sandboxes' then '/perfil#modo-teste'
        else null
      end as link
    from public.notifications n
    where n.user_id = (select auth.uid())
    order by n.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) x;
$$;

-- Um dia antes de apagar (a limpeza roda uma vez por dia): avisa a dona, uma vez por prazo.
create or replace function public._sandboxes_avisar_vencimento()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in
    select s.* from public.sandboxes s
     where s.status = 'ATIVO' and s.warned_at is null
       and s.expires_at > pg_catalog.now()
       and s.expires_at <= pg_catalog.now() + interval '36 hours'
     for update
  loop
    perform public._notify(r.owner_id, null, 'MODO_TESTE'::public.notification_kind, 'sandboxes', r.id,
      'O laboratório de teste será apagado em breve',
      'Ele será apagado em ' || to_char(r.expires_at at time zone r.timezone, 'DD/MM "às" HH24"h"')
        || '. Para adiar, abra Meu perfil → Modo teste e toque em "Manter por mais 7 dias".',
      'MODO_TESTE_VENCE:' || r.id || ':' || to_char(r.expires_at, 'YYYYMMDDHH24MI'));
    update public.sandboxes set warned_at = pg_catalog.now() where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public._sandboxes_avisar_vencimento() from public, anon, authenticated;
grant execute on function public._sandboxes_avisar_vencimento() to service_role;

-- ============================================================================
-- 2. Limpeza: cancela no Google o que foi para lá (sem avisos nem e-mails)
-- ============================================================================
create or replace function public._sandbox_purge_list(p_sandbox uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_s public.sandboxes;
  v_usuarios uuid[];
  v_planos uuid[];
  v_eventos integer := 0;
begin
  select * into v_s from public.sandboxes where id = p_sandbox for update;
  if v_s.id is null or v_s.status = 'APAGADO' then
    return jsonb_build_object('arquivos', '[]'::jsonb, 'usuarios', '[]'::jsonb, 'eventos_google', 0);
  end if;
  update public.sandboxes set status = 'APAGANDO' where id = p_sandbox;

  v_usuarios := array_remove(array[v_s.coord_user_id, v_s.researcher_user_id] || v_s.extra_user_ids, null);
  select coalesce(array_agg(wp.id), '{}') into v_planos
    from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
   where up.lab_id = v_s.lab_id;

  -- Eventos que estão no Google Agenda: cancelados aqui; o agenda-sync os cancela lá.
  perform set_config('lab.modo_teste', 'apagando', true);
  update public.agenda_events e set cancelled = true
   where e.lab_id = v_s.lab_id and not e.cancelled
     and exists (select 1 from public.agenda_event_mirrors m
                 where m.event_id = e.id and m.status <> 'CANCELADO');
  get diagnostics v_eventos = row_count;
  perform set_config('lab.modo_teste', '', true);

  return jsonb_build_object(
    'usuarios', to_jsonb(v_usuarios),
    'eventos_google', v_eventos,
    'arquivos', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'caminho', o.name))
      from storage.objects o
      where (o.bucket_id = 'evidencias' and public.storage_evidence_plan_id(o.name) = any(v_planos))
         or (o.bucket_id = 'tarefas' and exists (
               select 1 from public.tasks t where t.id = public.storage_task_id(o.name) and t.lab_id = v_s.lab_id))
         or (o.bucket_id = 'mensagens' and exists (
               select 1 from public.conversations c
               where c.id = public.storage_message_conversation(o.name) and c.lab_id = v_s.lab_id))
         or (o.bucket_id = 'laboratorios' and public.storage_lab_id(o.name) = v_s.lab_id)
         or (o.bucket_id in ('avatares', 'curriculos') and split_part(o.name, '/', 1) = any(
               select u::text from unnest(v_usuarios) u))
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public._sandbox_purge_list(uuid) from public, anon, authenticated;
grant execute on function public._sandbox_purge_list(uuid) to service_role;

-- ============================================================================
-- 3. [Teste] nos convites por e-mail
-- ============================================================================
-- Gmail: devolve também teste_de (a dona do teste) quando o convite é de laboratório de teste.
create or replace function public.prepare_invite_email(p_code text, p_quantidade integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_i public.invites;
  v_hoje integer;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  select * into v_i from public.invites where code = p_code;
  if not found or not public.is_project_coordinator(v_i.project_id) then
    raise exception 'Convite não encontrado ou você não gerencia os convites deste projeto.'
      using errcode = '42501';
  end if;
  if v_i.expires_at <= pg_catalog.now() or v_i.uses >= v_i.max_uses then
    raise exception 'Este convite já não vale (vencido, revogado ou esgotado). Gere um convite novo.';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 20 then
    raise exception 'Envie para 1 a 20 e-mails de cada vez.';
  end if;
  select coalesce(sum((a.new_data ->> 'quantidade')::int), 0) into v_hoje
    from public.audit_log a
   where a.actor_id = v_user and a.action = 'CONVITE_POR_EMAIL'
     and a.created_at > pg_catalog.now() - interval '1 day';
  if v_hoje + p_quantidade > 100 then
    raise exception 'Limite de 100 convites por e-mail por dia atingido. Tente amanhã.';
  end if;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('invites', v_i.id, 'CONVITE_POR_EMAIL', v_user,
          jsonb_build_object('quantidade', p_quantidade));

  -- teste_de só aparece em laboratório de teste (o resto continua igual ao IA-4c).
  return (
    select jsonb_strip_nulls(jsonb_build_object(
      'code', v_i.code,
      'role', v_i.role,
      'expires_at', v_i.expires_at,
      'timezone', l.timezone,
      'project_code', up.code,
      'project_title', up.title,
      'lab_name', l.name,
      'inviter_name', p.full_name,
      'teste_de', case when l.is_sandbox then coalesce((
        select d.full_name from public.sandboxes s join public.profiles d on d.id = s.owner_id
         where s.lab_id = l.id limit 1), 'quem testa') end
    ))
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    join public.profiles p on p.id = v_user
    where up.id = v_i.project_id
  );
end;
$$;
revoke all on function public.prepare_invite_email(text, integer) from public, anon;
grant execute on function public.prepare_invite_email(text, integer) to authenticated;

-- Brevo: convite pessoal do plano de um laboratório de teste também leva [Teste].
create or replace function public.email_claim(p_limit integer default 20, p_limite_dia integer default 300)
returns table (
  id bigint, to_email text, kind text, subject text, body_text text, link text,
  merged_count integer, unsubscribe_token text, lab_nome text, lab_logo_path text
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
  v_persona text;
  v_dona uuid;
  v_dona_nome text;
  v_teste boolean;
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
    lab_nome := null;
    lab_logo_path := null;
    v_teste := false;
    v_dona_nome := null;
    select l.name, l.logo_path, l.is_sandbox into lab_nome, lab_logo_path, v_teste
      from public.notifications n join public.laboratories l on l.id = n.lab_id
     where n.id = r.notification_id;

    -- Convite pessoal (sem aviso): descobre o laboratório pelo código do link.
    if r.notification_id is null and r.kind = 'CONVITE' and r.link like '/convite/%' then
      select l.is_sandbox, (select d.full_name from public.sandboxes s join public.profiles d on d.id = s.owner_id
                             where s.lab_id = l.id limit 1)
        into v_teste, v_dona_nome
        from public.invites i
        join public.umbrella_projects up on up.id = i.project_id
        join public.laboratories l on l.id = up.lab_id
       where i.code = substr(r.link, 10);
    end if;

    v_persona := case when r.user_id is null then null else public._persona_de_teste(r.user_id) end;
    if v_persona is not null then
      select s.owner_id into v_dona from public.sandboxes s
       where r.user_id in (s.coord_user_id, s.researcher_user_id)
         and s.status in ('CRIANDO', 'ATIVO', 'APAGANDO')
       limit 1;
      to_email := (select u.email from auth.users u where u.id = v_dona);
      subject := left('[Teste · como ' || case v_persona when 'coordenacao' then 'coordenação'
                      else 'bolsista' end || '] ' || subject, 200);
      v_teste := true;
    elsif coalesce(v_teste, false) then
      subject := left('[Teste] ' || subject, 200);
    end if;
    if coalesce(v_teste, false) then
      if v_dona_nome is null then
        select p.full_name into v_dona_nome
          from public.sandboxes s join public.profiles p on p.id = s.owner_id
         where s.lab_id = (select n.lab_id from public.notifications n where n.id = r.notification_id)
            or r.user_id in (s.coord_user_id, s.researcher_user_id)
         limit 1;
      end if;
      body_text := left('Este aviso vem de um ambiente de teste do lab-manager'
        || coalesce(', de ' || v_dona_nome, '') || '.' || E'\n\n' || body_text, 4000);
    end if;
    return next;
  end loop;
end;
$$;
revoke all on function public.email_claim(integer, integer) from public, anon, authenticated;
grant execute on function public.email_claim(integer, integer) to service_role;
