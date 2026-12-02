-- Fase 1C — Bloco B:
--  B1. Medições: periodic_reports.compose_seconds (1..7200) na nova submit_report
--      (assinatura antiga de 7 argumentos removida) e work_plans.editor_last_tab (1..6).
--  B2. RPC pilot_facts(p_lab, p_from, p_to, p_project, p_level) com datas locais no fuso do lab.
--  B3. Tabelas app_feedback e client_errors escritas apenas por RPC (send_feedback, log_client_error)
--      com limite de taxa por hora; leitura restrita por papel.
--  B4. Termo de uso e privacidade: profiles.terms_version / terms_accepted_at,
--      current_terms_version() e accept_terms(p_version); bloqueio de alteração direta no perfil.
--  B5. Painel da plataforma: platform_admins (sem escrita pelo cliente), is_platform_admin(),
--      platform_overview() (apenas agregados, sem textos), platform_feedback() e platform_errors().

-- ============================================================================
-- B5 (base). Administradores da plataforma (definido antes para uso em RLS)
-- ============================================================================
create table public.platform_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

revoke insert, update, delete on public.platform_admins from anon, authenticated;

create policy platform_admins_select_own on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- ============================================================================
-- B1. Medições: compose_seconds em periodic_reports e editor_last_tab em work_plans
-- ============================================================================
alter table public.periodic_reports
  add column compose_seconds integer null
    check (compose_seconds is null or compose_seconds between 1 and 7200);

alter table public.work_plans
  add column editor_last_tab smallint null
    check (editor_last_tab is null or editor_last_tab between 1 and 6);

-- Remove a assinatura antiga de 7 argumentos para manter apenas a versão com p_compose_seconds.
drop function public.submit_report(uuid, uuid, text, text, text, jsonb, jsonb);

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
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_slot public.report_slots%rowtype;
  v_plan public.work_plans%rowtype;
  v_report_id uuid := coalesce(p_report_id, gen_random_uuid());
  v_did text := btrim(coalesce(p_did, ''));
  v_blocked text := nullif(btrim(coalesce(p_blocked, '')), '');
  v_next text := nullif(btrim(coalesce(p_next, '')), '');
  v_compose integer := case
    when p_compose_seconds between 1 and 7200 then p_compose_seconds
    else null
  end;
  v_has_plan_activity boolean := false;
  v_has_out_of_scope boolean := false;
  v_image_count int := 0;
  v_link_count int := 0;
  v_item jsonb;
  v_act_id uuid;
  v_oos_title text;
  v_progress smallint;
  v_ev_type text;
  v_ev_path text;
  v_ev_url text;
  v_ev_caption text;
  v_ev_mime text;
  v_status public.report_status;
  v_prev_max smallint;
  v_today date;
begin
  if v_actor is null then
    raise exception 'Entre na sua conta para enviar o relatório.' using errcode = '42501';
  end if;

  if p_activities is null or jsonb_typeof(p_activities) <> 'array' then
    raise exception 'Lista de atividades inválida.';
  end if;
  if p_evidences is null or jsonb_typeof(p_evidences) <> 'array' then
    raise exception 'Lista de evidências inválida.';
  end if;

  if char_length(v_did) < 10 then
    raise exception 'Descreva o que foi feito no período (mínimo de 10 caracteres).';
  end if;
  if char_length(v_did) > 8000 then
    raise exception 'O relato do que foi feito ultrapassa o limite de 8.000 caracteres.';
  end if;
  if v_blocked is not null and char_length(v_blocked) > 4000 then
    raise exception 'O campo de dificuldades ultrapassa o limite de 4.000 caracteres.';
  end if;
  if v_next is not null and char_length(v_next) > 4000 then
    raise exception 'O campo de próximos passos ultrapassa o limite de 4.000 caracteres.';
  end if;

  select * into v_slot from public.report_slots where id = p_slot for update;
  if not found then
    raise exception 'Prazo de relatório não encontrado.';
  end if;

  select * into v_plan from public.work_plans where id = v_slot.plan_id;
  if not found then
    raise exception 'Plano de trabalho não encontrado.';
  end if;

  if v_plan.researcher_id <> v_actor then
    raise exception 'Apenas o pesquisador dono do plano pode enviar este relatório.'
      using errcode = '42501';
  end if;

  if v_plan.status <> 'APPROVED'::public.plan_status then
    raise exception 'Só é possível enviar relatórios de planos homologados.';
  end if;

  v_today := public.plan_today(v_plan.id);
  if v_today < v_slot.period_start then
    raise exception 'Este período ainda não começou.';
  end if;

  if exists (select 1 from public.periodic_reports where slot_id = p_slot) then
    raise exception 'Já existe um relatório enviado para este período.';
  end if;

  if exists (select 1 from public.periodic_reports where id = v_report_id) then
    raise exception 'Já existe um relatório com este identificador.';
  end if;

  for v_item in select value from jsonb_array_elements(p_activities) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Atividade informada em formato inválido.';
    end if;

    v_act_id := nullif(btrim(coalesce(v_item->>'activity_id', '')), '')::uuid;
    v_oos_title := nullif(btrim(coalesce(v_item->>'out_of_scope_title', '')), '');
    v_progress := case
      when v_item ? 'reported_progress' and v_item->>'reported_progress' is not null
        then (v_item->>'reported_progress')::smallint
      else null
    end;

    if (v_act_id is null and v_oos_title is null) or (v_act_id is not null and v_oos_title is not null) then
      raise exception 'Informe a atividade do plano ou um título fora do plano.';
    end if;

    if v_progress is not null and (v_progress < 0 or v_progress > 100 or v_progress % 10 <> 0) then
      raise exception 'O progresso informado deve ser um múltiplo de 10 entre 0 e 100.';
    end if;

    if v_act_id is not null then
      if not exists (
        select 1 from public.schedule_activities sa
        where sa.id = v_act_id and sa.plan_id = v_plan.id
      ) then
        raise exception 'Atividade não pertence a este plano de trabalho.';
      end if;
      v_has_plan_activity := true;
    else
      if char_length(v_oos_title) < 3 or char_length(v_oos_title) > 200 then
        raise exception 'O título da atividade fora do plano deve ter entre 3 e 200 caracteres.';
      end if;
      v_has_out_of_scope := true;
    end if;
  end loop;

  if not v_has_plan_activity and not v_has_out_of_scope then
    raise exception 'Marque pelo menos uma atividade do plano ou informe uma atividade fora do plano.';
  end if;

  for v_item in select value from jsonb_array_elements(p_evidences) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Evidência informada em formato inválido.';
    end if;

    v_ev_type := upper(btrim(coalesce(v_item->>'type', '')));
    v_ev_path := nullif(btrim(coalesce(v_item->>'storage_path', '')), '');
    v_ev_url := nullif(btrim(coalesce(v_item->>'url', '')), '');
    v_ev_caption := nullif(btrim(coalesce(v_item->>'caption', '')), '');

    if v_ev_caption is not null and char_length(v_ev_caption) > 300 then
      raise exception 'A legenda da evidência ultrapassa o limite de 300 caracteres.';
    end if;

    if v_ev_type = 'IMAGE' then
      v_image_count := v_image_count + 1;
      if v_ev_path is null then
        raise exception 'Caminho da imagem ausente.';
      end if;
      if not public.evidence_path_matches_slot(v_ev_path, v_plan.id, v_slot.id) then
        raise exception 'Caminho da imagem inválido para este relatório.';
      end if;
      if not exists (
        select 1
        from storage.objects o
        where o.bucket_id = 'evidencias'
          and o.name = v_ev_path
      ) then
        raise exception 'Imagem não encontrada no armazenamento. Envie a imagem novamente.';
      end if;
    elsif v_ev_type = 'EXTERNAL_LINK' then
      v_link_count := v_link_count + 1;
      if v_ev_url is null or v_ev_url !~* '^https?://' or char_length(v_ev_url) > 1000 then
        raise exception 'O link externo deve começar com http:// ou https://.';
      end if;
    else
      raise exception 'Tipo de evidência inválido.';
    end if;
  end loop;

  if v_image_count > 6 then
    raise exception 'Cada relatório aceita no máximo 6 imagens.';
  end if;
  if v_link_count > 5 then
    raise exception 'Cada relatório aceita no máximo 5 links externos.';
  end if;
  if v_plan.require_image and v_image_count < 1 then
    raise exception 'Este plano exige pelo menos uma imagem como evidência.';
  end if;

  v_status := case
    when v_has_out_of_scope and not v_has_plan_activity
      then 'SCOPE_ALERT'::public.report_status
    else 'SUBMITTED'::public.report_status
  end;

  insert into public.periodic_reports (
    id, slot_id, plan_id, researcher_id, did_text, blocked_text, next_text,
    status, submitted_at, compose_seconds
  ) values (
    v_report_id, p_slot, v_plan.id, v_actor, v_did, v_blocked, v_next,
    v_status, pg_catalog.now(), v_compose
  );

  for v_item in select value from jsonb_array_elements(p_activities) loop
    v_act_id := nullif(btrim(coalesce(v_item->>'activity_id', '')), '')::uuid;
    v_oos_title := nullif(btrim(coalesce(v_item->>'out_of_scope_title', '')), '');
    v_progress := case
      when v_item ? 'reported_progress' and v_item->>'reported_progress' is not null
        then (v_item->>'reported_progress')::smallint
      else null
    end;

    if v_act_id is not null then
      select max(ra.reported_progress) into v_prev_max
      from public.report_activities ra
      join public.periodic_reports pr on pr.id = ra.report_id
      where ra.activity_id = v_act_id
        and pr.plan_id = v_plan.id
        and pr.status = 'VALIDATED'::public.report_status;

      if v_prev_max is not null and v_progress is not null and v_progress < v_prev_max then
        v_progress := v_prev_max;
      end if;

      insert into public.report_activities (
        report_id, activity_id, is_out_of_scope, reported_progress
      ) values (
        v_report_id, v_act_id, false, v_progress
      );
    else
      insert into public.report_activities (
        report_id, is_out_of_scope, out_of_scope_title, reported_progress
      ) values (
        v_report_id, true, v_oos_title, v_progress
      );
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(p_evidences) loop
    v_ev_type := upper(btrim(coalesce(v_item->>'type', '')));
    v_ev_path := nullif(btrim(coalesce(v_item->>'storage_path', '')), '');
    v_ev_url := nullif(btrim(coalesce(v_item->>'url', '')), '');
    v_ev_caption := nullif(btrim(coalesce(v_item->>'caption', '')), '');
    v_ev_mime := nullif(btrim(coalesce(v_item->>'mime_type', '')), '');

    insert into public.report_evidences (
      report_id, type, storage_path, url, caption, mime_type
    ) values (
      v_report_id,
      v_ev_type::public.evidence_type,
      case when v_ev_type = 'IMAGE' then v_ev_path else null end,
      case when v_ev_type = 'EXTERNAL_LINK' then v_ev_url else null end,
      v_ev_caption,
      case when v_ev_type = 'IMAGE' then coalesce(v_ev_mime, 'image/webp') else null end
    );
  end loop;

  return v_report_id;
end;
$$;

revoke all on function public.submit_report(uuid, uuid, text, text, text, jsonb, jsonb, integer)
  from public, anon;
grant execute on function public.submit_report(uuid, uuid, text, text, text, jsonb, jsonb, integer)
  to authenticated;

-- ============================================================================
-- B4. Termo de uso e privacidade
-- ============================================================================
alter table public.profiles
  add column terms_version text null,
  add column terms_accepted_at timestamptz null;

create or replace function public.current_terms_version()
returns text
language sql
immutable
set search_path = ''
as $$
  select '2026-12'::text;
$$;

revoke all on function public.current_terms_version() from public;
grant execute on function public.current_terms_version() to anon, authenticated;

create or replace function public.accept_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_current text := public.current_terms_version();
begin
  if v_actor is null then
    raise exception 'Entre na sua conta para aceitar os termos.' using errcode = '42501';
  end if;

  if p_version is distinct from v_current then
    raise exception 'Versão do termo inválida ou desatualizada. Versão vigente: %.', v_current;
  end if;

  update public.profiles
     set terms_version = v_current,
         terms_accepted_at = pg_catalog.now()
   where id = v_actor;
end;
$$;

revoke all on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;

-- Atualiza handle_new_user para registrar aceite quando informado no cadastro com a versão vigente.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_level text := nullif(btrim(coalesce(new.raw_user_meta_data->>'academic_level', '')), '');
  v_level public.academic_level := null;
  v_raw_terms text := nullif(btrim(coalesce(new.raw_user_meta_data->>'terms_version', '')), '');
  v_terms text := null;
  v_terms_at timestamptz := null;
begin
  if v_raw_level in ('IC', 'MESTRADO', 'DOUTORADO', 'POSDOC', 'OUTRO') then
    v_level := v_raw_level::public.academic_level;
  end if;

  if v_raw_terms = public.current_terms_version() then
    v_terms := v_raw_terms;
    v_terms_at := pg_catalog.now();
  end if;

  insert into public.profiles (id, full_name, academic_level, terms_version, terms_accepted_at)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''), new.email, 'Usuário'),
    v_level,
    v_terms,
    v_terms_at
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Impede o cliente de falsificar terms_version/terms_accepted_at via UPDATE direto em profiles.
create or replace function public.enforce_profile_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar identificadores do perfil.';
  end if;

  if current_user in ('authenticated', 'anon')
     and (new.terms_version is distinct from old.terms_version
          or new.terms_accepted_at is distinct from old.terms_accepted_at) then
    raise exception 'O aceite dos termos só pode ser registrado pela ação oficial de aceite.';
  end if;

  new.full_name := btrim(coalesce(new.full_name, ''));
  if char_length(new.full_name) < 2 then
    raise exception 'Informe seu nome completo (pelo menos 2 caracteres).';
  end if;

  new.lattes_url := nullif(btrim(coalesce(new.lattes_url, '')), '');
  if new.lattes_url is not null
     and new.lattes_url !~ '^https?://lattes\.cnpq\.br/\S+' then
    raise exception 'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_profile_update_rules() from public, anon, authenticated;

-- ============================================================================
-- B3. Opiniões, erros de cliente e pedidos de exclusão
-- ============================================================================
create table public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lab_id uuid null references public.laboratories(id) on delete set null,
  kind text not null check (kind in ('OPINIAO', 'PROBLEMA', 'EXCLUSAO')),
  page text not null check (char_length(page) between 1 and 200),
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index app_feedback_user_created_idx on public.app_feedback (user_id, created_at desc);
create index app_feedback_lab_created_idx on public.app_feedback (lab_id, created_at desc);

alter table public.app_feedback enable row level security;

revoke insert, update, delete on public.app_feedback from anon, authenticated;

create policy app_feedback_select on public.app_feedback
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (lab_id is not null and public.is_lab_coordinator(lab_id))
    or public.is_platform_admin()
  );

create or replace function public.send_feedback(
  p_kind text,
  p_page text,
  p_message text,
  p_lab uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_kind text := upper(btrim(coalesce(p_kind, '')));
  v_page text := left(
    coalesce(nullif(split_part(split_part(btrim(coalesce(p_page, '')), '?', 1), '#', 1), ''), '/'),
    200
  );
  v_message text := btrim(coalesce(p_message, ''));
  v_lab uuid := null;
  v_recent int := 0;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Entre na sua conta para enviar sua mensagem.' using errcode = '42501';
  end if;

  if v_kind not in ('OPINIAO', 'PROBLEMA', 'EXCLUSAO') then
    raise exception 'Tipo de mensagem inválido.';
  end if;

  if char_length(v_message) < 1 or char_length(v_message) > 2000 then
    raise exception 'A mensagem deve ter entre 1 e 2.000 caracteres.';
  end if;

  select count(*)::int into v_recent
  from public.app_feedback f
  where f.user_id = v_actor
    and f.created_at >= pg_catalog.now() - interval '1 hour';

  if v_recent >= 20 then
    raise exception 'Você atingiu o limite de 20 envios por hora. Tente novamente mais tarde.';
  end if;

  if p_lab is not null then
    if public.is_lab_coordinator(p_lab)
       or exists (
         select 1
         from public.memberships m
         join public.umbrella_projects up on up.id = m.project_id
         where m.user_id = v_actor
           and m.status = 'ACTIVE'::public.membership_status
           and up.lab_id = p_lab
       ) then
      v_lab := p_lab;
    end if;
  end if;

  if v_lab is null then
    select up.lab_id into v_lab
    from public.memberships m
    join public.umbrella_projects up on up.id = m.project_id
    where m.user_id = v_actor
      and m.status = 'ACTIVE'::public.membership_status
    order by m.created_at desc
    limit 1;
  end if;

  if v_lab is null then
    select l.id into v_lab
    from public.laboratories l
    where l.coordinator_id = v_actor or l.vice_coordinator_id = v_actor
    order by l.created_at desc
    limit 1;
  end if;

  insert into public.app_feedback (user_id, lab_id, kind, page, message)
  values (v_actor, v_lab, v_kind, v_page, v_message)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.send_feedback(text, text, text, uuid) from public, anon;
grant execute on function public.send_feedback(text, text, text, uuid) to authenticated;

create table public.client_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  page text not null check (char_length(page) between 1 and 200),
  message text not null check (char_length(message) between 1 and 500),
  app_version text not null default '' check (char_length(app_version) <= 64),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);

create index client_errors_user_created_idx on public.client_errors (user_id, created_at desc);
create index client_errors_created_idx on public.client_errors (created_at desc);

alter table public.client_errors enable row level security;

revoke insert, update, delete on public.client_errors from anon, authenticated;

create policy client_errors_select_admin on public.client_errors
  for select to authenticated
  using (public.is_platform_admin());

create or replace function public.log_client_error(
  p_page text,
  p_message text,
  p_app_version text default '',
  p_user_agent text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_page text := left(
    coalesce(nullif(split_part(split_part(btrim(coalesce(p_page, '')), '?', 1), '#', 1), ''), '/'),
    200
  );
  v_message text := left(btrim(coalesce(p_message, '')), 500);
  v_version text := left(btrim(coalesce(p_app_version, '')), 64);
  v_ua text := left(btrim(coalesce(p_user_agent, '')), 300);
  v_recent int := 0;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Sessão necessária para registrar erros.' using errcode = '42501';
  end if;

  if char_length(v_message) < 1 then
    raise exception 'Mensagem de erro ausente.';
  end if;

  select count(*)::int into v_recent
  from public.client_errors ce
  where ce.user_id = v_actor
    and ce.created_at >= pg_catalog.now() - interval '1 hour';

  if v_recent >= 30 then
    raise exception 'Limite de 30 registros de erro por hora atingido.';
  end if;

  insert into public.client_errors (user_id, page, message, app_version, user_agent)
  values (v_actor, v_page, v_message, v_version, v_ua)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.log_client_error(text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text) to authenticated;

-- ============================================================================
-- B2. Métricas do piloto: RPC pilot_facts
-- ============================================================================
create or replace function public.pilot_facts(
  p_lab uuid,
  p_from date,
  p_to date,
  p_project uuid default null,
  p_level public.academic_level default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_now timestamptz := pg_catalog.now();
  v_today date;
  v_prazos jsonb;
  v_planos jsonb;
begin
  if not public.is_lab_coordinator(p_lab) then
    raise exception 'Apenas a coordenação ou vice-coordenação do laboratório pode consultar as métricas do piloto.'
      using errcode = '42501';
  end if;

  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Período inválido para as métricas do piloto.';
  end if;

  select l.timezone into v_tz
  from public.laboratories l
  where l.id = p_lab;

  if v_tz is null then
    raise exception 'Laboratório não encontrado.';
  end if;

  v_today := (v_now at time zone v_tz)::date;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'pesquisador_id', wp.researcher_id,
        'pesquisador_nome', p.full_name,
        'nivel', p.academic_level::text,
        'projeto_id', up.id,
        'projeto_codigo', up.code,
        'plano_id', wp.id,
        'slot_id', rs.id,
        'vencimento', rs.due_date::text,
        'status', pr.status::text,
        'enviado_em', pr.submitted_at,
        'enviado_data_local', case
          when pr.submitted_at is not null
            then (pr.submitted_at at time zone v_tz)::date::text
          else null
        end,
        'primeira_revisao_em', rev.first_review_at,
        'tempo_preenchimento_s', pr.compose_seconds
      )
      order by rs.due_date asc, p.full_name asc, rs.id asc
    ),
    '[]'::jsonb
  )
  into v_prazos
  from public.report_slots rs
  join public.work_plans wp on wp.id = rs.plan_id
  join public.umbrella_projects up on up.id = wp.project_id
  join public.profiles p on p.id = wp.researcher_id
  left join public.periodic_reports pr on pr.slot_id = rs.id
  left join lateral (
    select min(rr.created_at) as first_review_at
    from public.report_reviews rr
    where rr.report_id = pr.id
  ) rev on true
  where up.lab_id = p_lab
    and wp.status in (
      'APPROVED'::public.plan_status,
      'SUSPENDED'::public.plan_status,
      'COMPLETED'::public.plan_status
    )
    and rs.due_date between p_from and p_to
    and (p_project is null or wp.project_id = p_project)
    and (p_level is null or p.academic_level = p_level);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'plano_id', wp.id,
        'pesquisador_id', wp.researcher_id,
        'nivel', p.academic_level::text,
        'projeto_id', up.id,
        'status', wp.status::text,
        'ultima_aba', wp.editor_last_tab,
        'criado_em', wp.created_at,
        'atualizado_em', wp.updated_at
      )
      order by wp.created_at asc, wp.id asc
    ),
    '[]'::jsonb
  )
  into v_planos
  from public.work_plans wp
  join public.umbrella_projects up on up.id = wp.project_id
  join public.profiles p on p.id = wp.researcher_id
  where up.lab_id = p_lab
    and (wp.created_at at time zone v_tz)::date between p_from and p_to
    and (p_project is null or wp.project_id = p_project)
    and (p_level is null or p.academic_level = p_level);

  return jsonb_build_object(
    'fuso', v_tz,
    'hoje', v_today::text,
    'agora', v_now,
    'prazos', v_prazos,
    'planos', v_planos
  );
end;
$$;

revoke all on function public.pilot_facts(uuid, date, date, uuid, public.academic_level)
  from public, anon;
grant execute on function public.pilot_facts(uuid, date, date, uuid, public.academic_level)
  to authenticated;

-- ============================================================================
-- B5. RPCs administrativas: platform_overview, platform_feedback, platform_errors
-- ============================================================================
create or replace function public.platform_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Constantes dos limites do plano gratuito (fáceis de ajustar caso o plano mude)
  c_db_limit_bytes constant bigint := 500::bigint * 1024 * 1024;    -- 500 MB
  c_bucket_limit_bytes constant bigint := 1024::bigint * 1024 * 1024; -- 1 GB
  v_now timestamptz := pg_catalog.now();
  v_db_bytes bigint;
  v_bucket_bytes bigint;
  v_total_users bigint;
  v_total_labs bigint;
  v_heartbeat jsonb;
  v_labs jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a administradores da plataforma.' using errcode = '42501';
  end if;

  select pg_catalog.pg_database_size(pg_catalog.current_database()) into v_db_bytes;

  select coalesce(
    sum(
      case
        when (o.metadata->>'size') ~ '^\d+$' then (o.metadata->>'size')::bigint
        else 0
      end
    ),
    0
  )::bigint
  into v_bucket_bytes
  from storage.objects o
  where o.bucket_id = 'evidencias';

  select count(*)::bigint into v_total_users from public.profiles;
  select count(*)::bigint into v_total_labs from public.laboratories;

  select jsonb_build_object('origem', h.origem, 'criado_em', h.criado_em)
  into v_heartbeat
  from public.heartbeat h
  order by h.criado_em desc
  limit 1;

  with lab_members as (
    select
      up.lab_id,
      m.user_id,
      m.role,
      p.academic_level
    from public.memberships m
    join public.umbrella_projects up on up.id = m.project_id
    join public.profiles p on p.id = m.user_id
    where m.status = 'ACTIVE'::public.membership_status
  ),
  lab_member_levels as (
    select
      lab_id,
      jsonb_build_object(
        'IC', count(distinct user_id) filter (where academic_level = 'IC'::public.academic_level),
        'MESTRADO', count(distinct user_id) filter (where academic_level = 'MESTRADO'::public.academic_level),
        'DOUTORADO', count(distinct user_id) filter (where academic_level = 'DOUTORADO'::public.academic_level),
        'POSDOC', count(distinct user_id) filter (where academic_level = 'POSDOC'::public.academic_level),
        'OUTRO', count(distinct user_id) filter (where academic_level = 'OUTRO'::public.academic_level),
        'NAO_INFORMADO', count(distinct user_id) filter (where academic_level is null)
      ) as membros_por_nivel,
      jsonb_build_object(
        'RESEARCHER', count(distinct user_id) filter (where role = 'RESEARCHER'::public.member_role),
        'REVIEWER', count(distinct user_id) filter (where role = 'REVIEWER'::public.member_role)
      ) as membros_por_papel
    from lab_members
    group by lab_id
  ),
  lab_plans as (
    select
      up.lab_id,
      jsonb_build_object(
        'DRAFT', count(*) filter (where wp.status = 'DRAFT'::public.plan_status),
        'SUBMITTED', count(*) filter (where wp.status = 'SUBMITTED'::public.plan_status),
        'NEEDS_REVISION', count(*) filter (where wp.status = 'NEEDS_REVISION'::public.plan_status),
        'APPROVED', count(*) filter (where wp.status = 'APPROVED'::public.plan_status),
        'SUSPENDED', count(*) filter (where wp.status = 'SUSPENDED'::public.plan_status),
        'COMPLETED', count(*) filter (where wp.status = 'COMPLETED'::public.plan_status)
      ) as planos_por_status
    from public.work_plans wp
    join public.umbrella_projects up on up.id = wp.project_id
    group by up.lab_id
  ),
  lab_slots_4w as (
    select
      l.id as lab_id,
      count(*) as vencidos,
      count(*) filter (
        where pr.id is not null
          and (pr.submitted_at at time zone l.timezone)::date <= rs.due_date
      ) as no_prazo
    from public.laboratories l
    join public.umbrella_projects up on up.lab_id = l.id
    join public.work_plans wp on wp.project_id = up.id
    join public.report_slots rs on rs.plan_id = wp.id
    left join public.periodic_reports pr on pr.slot_id = rs.id
    where wp.status in (
      'APPROVED'::public.plan_status,
      'SUSPENDED'::public.plan_status,
      'COMPLETED'::public.plan_status
    )
      and rs.due_date >= ((v_now at time zone l.timezone)::date - 28)
      and rs.due_date < (v_now at time zone l.timezone)::date
    group by l.id
  ),
  lab_pending_72h as (
    select
      up.lab_id,
      count(*)::int as pendentes_72h
    from public.periodic_reports pr
    join public.work_plans wp on wp.id = pr.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    where pr.status = 'SUBMITTED'::public.report_status
      and pr.submitted_at <= v_now - interval '72 hours'
      and not exists (
        select 1 from public.report_reviews rr where rr.report_id = pr.id
      )
    group by up.lab_id
  ),
  lab_storage as (
    select
      up.lab_id,
      coalesce(
        sum(
          case
            when (o.metadata->>'size') ~ '^\d+$' then (o.metadata->>'size')::bigint
            else 0
          end
        ),
        0
      )::bigint as bytes
    from storage.objects o
    join public.work_plans wp
      on o.bucket_id = 'evidencias'
     and split_part(o.name, '/', 1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and wp.id = split_part(o.name, '/', 1)::uuid
    join public.umbrella_projects up on up.id = wp.project_id
    group by up.lab_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'nome', l.name,
        'fuso', l.timezone,
        'membros_por_nivel', coalesce(
          lml.membros_por_nivel,
          jsonb_build_object('IC', 0, 'MESTRADO', 0, 'DOUTORADO', 0, 'POSDOC', 0, 'OUTRO', 0, 'NAO_INFORMADO', 0)
        ),
        'membros_por_papel', coalesce(
          lml.membros_por_papel,
          jsonb_build_object('RESEARCHER', 0, 'REVIEWER', 0)
        ),
        'planos_por_status', coalesce(
          lp.planos_por_status,
          jsonb_build_object('DRAFT', 0, 'SUBMITTED', 0, 'NEEDS_REVISION', 0, 'APPROVED', 0, 'SUSPENDED', 0, 'COMPLETED', 0)
        ),
        'prazos_4s_vencidos', coalesce(ls4.vencidos, 0),
        'prazos_4s_no_prazo', coalesce(ls4.no_prazo, 0),
        'pendentes_revisao_72h', coalesce(lp72.pendentes_72h, 0),
        'bucket_mb', round((coalesce(lst.bytes, 0)::numeric / (1024 * 1024)), 2)
      )
      order by l.name asc
    ),
    '[]'::jsonb
  )
  into v_labs
  from public.laboratories l
  left join lab_member_levels lml on lml.lab_id = l.id
  left join lab_plans lp on lp.lab_id = l.id
  left join lab_slots_4w ls4 on ls4.lab_id = l.id
  left join lab_pending_72h lp72 on lp72.lab_id = l.id
  left join lab_storage lst on lst.lab_id = l.id;

  return jsonb_build_object(
    'limites', jsonb_build_object(
      'banco_bytes', c_db_limit_bytes,
      'bucket_bytes', c_bucket_limit_bytes
    ),
    'totais', jsonb_build_object(
      'usuarios', v_total_users,
      'laboratorios', v_total_labs,
      'banco_bytes', v_db_bytes,
      'banco_mb', round((v_db_bytes::numeric / (1024 * 1024)), 2),
      'banco_pct', round((v_db_bytes::numeric * 100 / c_db_limit_bytes), 2),
      'bucket_bytes', v_bucket_bytes,
      'bucket_mb', round((v_bucket_bytes::numeric / (1024 * 1024)), 2),
      'bucket_pct', round((v_bucket_bytes::numeric * 100 / c_bucket_limit_bytes), 2)
    ),
    'ultimo_heartbeat', v_heartbeat,
    'laboratorios', v_labs
  );
end;
$$;

revoke all on function public.platform_overview() from public, anon;
grant execute on function public.platform_overview() to authenticated;

create or replace function public.platform_feedback(
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit int := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset int := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_items jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a administradores da plataforma.' using errcode = '42501';
  end if;

  select count(*)::bigint into v_total from public.app_feedback;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sub.id,
        'user_id', sub.user_id,
        'user_name', sub.user_name,
        'lab_id', sub.lab_id,
        'lab_name', sub.lab_name,
        'kind', sub.kind,
        'page', sub.page,
        'message', sub.message,
        'created_at', sub.created_at
      )
    ),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      f.id,
      f.user_id,
      p.full_name as user_name,
      f.lab_id,
      l.name as lab_name,
      f.kind,
      f.page,
      f.message,
      f.created_at
    from public.app_feedback f
    left join public.profiles p on p.id = f.user_id
    left join public.laboratories l on l.id = f.lab_id
    order by f.created_at desc, f.id desc
    limit v_limit offset v_offset
  ) sub;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'items', v_items
  );
end;
$$;

revoke all on function public.platform_feedback(int, int) from public, anon;
grant execute on function public.platform_feedback(int, int) to authenticated;

create or replace function public.platform_errors(
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit int := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset int := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_items jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a administradores da plataforma.' using errcode = '42501';
  end if;

  select count(*)::bigint into v_total from public.client_errors;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sub.id,
        'user_id', sub.user_id,
        'page', sub.page,
        'message', sub.message,
        'app_version', sub.app_version,
        'user_agent', sub.user_agent,
        'created_at', sub.created_at
      )
    ),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      ce.id,
      ce.user_id,
      ce.page,
      ce.message,
      ce.app_version,
      ce.user_agent,
      ce.created_at
    from public.client_errors ce
    order by ce.created_at desc, ce.id desc
    limit v_limit offset v_offset
  ) sub;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'items', v_items
  );
end;
$$;

revoke all on function public.platform_errors(int, int) from public, anon;
grant execute on function public.platform_errors(int, int) to authenticated;
