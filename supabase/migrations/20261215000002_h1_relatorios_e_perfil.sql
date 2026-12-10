-- Fase 2B — H1.3: a coordenação corrige relatórios, evidências e o perfil acadêmico de membros.
--
--  - coordinator_edit_report: qualquer estado (inclusive validado), motivo obrigatório, versão
--    anterior guardada em report_versions (o texto original nunca é apagado) e aviso ao autor.
--  - Evidências: a coordenação acrescenta e retira imagens (a retirada guarda a versão anterior);
--    o arquivo só sai do bucket quando nenhum relatório o cita.
--  - Perfil acadêmico de quem tem vínculo ativo no laboratório: nome, nível, matrícula, órgão,
--    links de currículo e retirada da foto, com aviso à pessoa. Nunca senha, e-mail de login,
--    2FA, códigos de recuperação ou aparelhos confiáveis (essas ações seguem só com a pessoa).
-- Sempre com aal2 (ou aparelho confiável) e nunca pelo assistente de IA (client_id).

alter type public.notification_kind add value if not exists 'RELATORIO_CORRIGIDO';
alter type public.notification_kind add value if not exists 'PERFIL_ALTERADO_PELA_COORDENACAO';

-- ============================================================================
-- 1. Versões do relatório
-- ============================================================================
create table public.report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.periodic_reports(id) on delete cascade,
  version_number int not null,
  snapshot jsonb not null,
  reason text not null,
  changed_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint report_versions_unique unique (report_id, version_number),
  constraint report_versions_reason_chk check (char_length(reason) between 10 and 1000)
);
create index idx_report_versions_report on public.report_versions (report_id);
alter table public.report_versions enable row level security;
revoke all on public.report_versions from public, anon, authenticated;
grant select on public.report_versions to authenticated;
create policy report_versions_select on public.report_versions
  for select to authenticated
  using (exists (
    select 1 from public.periodic_reports pr
    where pr.id = report_id
      and (pr.researcher_id = (select auth.uid())
           or public.is_plan_assignee(pr.plan_id, (select auth.uid()))
           or pr.plan_id in (select public.supervised_plan_ids()))
  ));

-- Coordenação do laboratório do relatório, que não é autora nem responsável pelo plano.
create or replace function public.coordinates_report(p_report uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.periodic_reports pr
    where pr.id = p_report
      and pr.researcher_id is distinct from (select auth.uid())
      and public.coordinates_plan(pr.plan_id)
  );
$$;
revoke all on function public.coordinates_report(uuid) from public, anon;
grant execute on function public.coordinates_report(uuid) to authenticated;

create or replace function public._report_snapshot(p_report uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'did_text', pr.did_text,
    'blocked_text', pr.blocked_text,
    'next_text', pr.next_text,
    'status', pr.status,
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object('id', ra.id, 'activity_id', ra.activity_id,
               'out_of_scope_title', ra.out_of_scope_title, 'reported_progress', ra.reported_progress)
             order by ra.created_at)
        from public.report_activities ra where ra.report_id = pr.id), '[]'::jsonb),
    'evidences', coalesce((
      select jsonb_agg(jsonb_build_object('id', re.id, 'type', re.type, 'storage_path', re.storage_path,
               'url', re.url, 'caption', re.caption, 'mime_type', re.mime_type)
             order by re.created_at)
        from public.report_evidences re where re.report_id = pr.id), '[]'::jsonb)
  )
  from public.periodic_reports pr where pr.id = p_report;
$$;
revoke all on function public._report_snapshot(uuid) from public, anon, authenticated;

create or replace function public._save_report_version(p_report uuid, p_reason text)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_version int;
begin
  select coalesce(max(version_number), 0) + 1 into v_version
    from public.report_versions where report_id = p_report;
  insert into public.report_versions (report_id, version_number, snapshot, reason, changed_by)
  values (p_report, v_version, public._report_snapshot(p_report), btrim(p_reason), (select auth.uid()));
  return v_version;
end;
$$;
revoke all on function public._save_report_version(uuid, text) from public, anon, authenticated;

create or replace function public._avisar_autor_do_relatorio(p_report uuid, p_reason text, p_version int)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pr public.periodic_reports;
  v_lab uuid;
begin
  select * into v_pr from public.periodic_reports where id = p_report;
  select up.lab_id into v_lab
    from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
   where wp.id = v_pr.plan_id;
  -- ref em report_slots: o link leva o autor à página do relatório dele (não à fila de revisão).
  perform public._notify(v_pr.researcher_id, v_lab, 'RELATORIO_CORRIGIDO'::public.notification_kind,
    'report_slots', v_pr.slot_id, 'A coordenação corrigiu um relatório seu', left(btrim(p_reason), 500),
    'relatorio-corrigido:' || p_report || ':' || p_version);
end;
$$;
revoke all on function public._avisar_autor_do_relatorio(uuid, text, int) from public, anon, authenticated;

-- ============================================================================
-- 2. Corrigir o relatório (texto e avanço das atividades)
-- ============================================================================
-- p_patch: {"did_text", "blocked_text", "next_text", "activities": [{"id", "reported_progress"}]}
create or replace function public.coordinator_edit_report(p_report uuid, p_patch jsonb, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pr public.periodic_reports;
  v_version int;
  v_item jsonb;
  v_did text;
  v_progress int;
begin
  select * into v_pr from public.periodic_reports where id = p_report for update;
  if not found or (select auth.jwt()) ->> 'client_id' is not null
     or not public.coordinates_report(p_report) then
    raise exception 'Somente a coordenação do laboratório corrige relatórios de outras pessoas.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'Explique a correção em pelo menos 10 caracteres.';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nada a corrigir.';
  end if;

  v_version := public._save_report_version(p_report, p_reason);

  if p_patch ? 'did_text' then
    v_did := btrim(coalesce(p_patch ->> 'did_text', ''));
    if char_length(v_did) not between 1 and 5000 then
      raise exception 'O que foi feito não pode ficar vazio (até 5000 caracteres).';
    end if;
    update public.periodic_reports set did_text = v_did where id = p_report;
  end if;
  if p_patch ? 'blocked_text' then
    update public.periodic_reports
       set blocked_text = left(nullif(btrim(coalesce(p_patch ->> 'blocked_text', '')), ''), 5000)
     where id = p_report;
  end if;
  if p_patch ? 'next_text' then
    update public.periodic_reports
       set next_text = left(nullif(btrim(coalesce(p_patch ->> 'next_text', '')), ''), 5000)
     where id = p_report;
  end if;
  if jsonb_typeof(p_patch -> 'activities') = 'array' then
    for v_item in select * from jsonb_array_elements(p_patch -> 'activities') loop
      v_progress := (v_item ->> 'reported_progress')::int;
      if v_progress is null or v_progress not between 0 and 100 then
        raise exception 'O avanço de cada atividade vai de 0 a 100.';
      end if;
      update public.report_activities
         set reported_progress = v_progress
       where id = (v_item ->> 'id')::uuid and report_id = p_report;
    end loop;
  end if;

  perform public._avisar_autor_do_relatorio(p_report, p_reason, v_version);
  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values ('periodic_reports', p_report, 'RELATORIO_CORRIGIDO_PELA_COORDENACAO', (select auth.uid()),
          (select snapshot from public.report_versions where report_id = p_report and version_number = v_version),
          jsonb_build_object('motivo', btrim(p_reason), 'versao_guardada', v_version,
                             'campos', (select jsonb_agg(k) from jsonb_object_keys(p_patch) k)));
  return jsonb_build_object('saved_version', v_version);
end;
$$;

-- ============================================================================
-- 3. Evidências pela coordenação
-- ============================================================================
-- Upload: além do bolsista (antes), a coordenação do plano, em qualquer estado do relatório.
create or replace function public.can_insert_evidence_object(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan_id uuid := public.storage_evidence_plan_id(p_name);
  v_slot_id uuid := public.storage_evidence_slot_id(p_name);
begin
  if v_user is null or v_plan_id is null or v_slot_id is null then
    return false;
  end if;

  if public.coordinates_plan(v_plan_id)
     and exists (select 1 from public.report_slots rs where rs.id = v_slot_id and rs.plan_id = v_plan_id) then
    return true;
  end if;

  if not exists (
    select 1
    from public.work_plans wp
    join public.report_slots rs on rs.plan_id = wp.id
    where wp.id = v_plan_id
      and rs.id = v_slot_id
      and public.is_plan_assignee(wp.id, v_user)
      and wp.status = 'APPROVED'::public.plan_status
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.periodic_reports pr
    where pr.slot_id = v_slot_id
      and pr.status <> 'NEEDS_ADJUSTMENT'::public.report_status
  );
end;
$$;

-- Apagar do bucket: só o que nenhum relatório cita (bolsista ou coordenação do plano).
create or replace function public.can_delete_evidence_object(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan_id uuid := public.storage_evidence_plan_id(p_name);
  v_slot_id uuid := public.storage_evidence_slot_id(p_name);
begin
  if v_user is null or v_plan_id is null or v_slot_id is null then
    return false;
  end if;

  if not exists (
    select 1
    from public.work_plans wp
    join public.report_slots rs on rs.plan_id = wp.id
    where wp.id = v_plan_id
      and rs.id = v_slot_id
      and (public.is_plan_assignee(wp.id, v_user) or public.coordinates_plan(wp.id))
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.report_evidences re
    where re.storage_path = p_name
  );
end;
$$;

create or replace function public.coordinator_add_evidence(
  p_report uuid,
  p_storage_path text,
  p_mime_type text,
  p_caption text,
  p_reason text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pr public.periodic_reports;
  v_version int;
  v_id uuid;
  v_prefix text;
begin
  select * into v_pr from public.periodic_reports where id = p_report for update;
  if not found or (select auth.jwt()) ->> 'client_id' is not null
     or not public.coordinates_report(p_report) then
    raise exception 'Somente a coordenação do laboratório mexe nas evidências de outras pessoas.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'Explique a mudança em pelo menos 10 caracteres.';
  end if;
  v_prefix := v_pr.plan_id::text || '/' || v_pr.slot_id::text || '/';
  if p_storage_path is null or left(p_storage_path, char_length(v_prefix)) <> v_prefix
     or p_storage_path ~ '\.\.' then
    raise exception 'Arquivo fora da pasta deste relatório.';
  end if;
  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'Envie uma imagem JPG, PNG ou WebP.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'evidencias' and o.name = p_storage_path) then
    raise exception 'A imagem ainda não chegou ao servidor. Tente de novo.';
  end if;

  v_version := public._save_report_version(p_report, p_reason);
  insert into public.report_evidences (report_id, type, storage_path, caption, mime_type)
  values (p_report, 'IMAGE'::public.evidence_type, p_storage_path,
          left(nullif(btrim(coalesce(p_caption, '')), ''), 300), p_mime_type)
  returning id into v_id;

  perform public._avisar_autor_do_relatorio(p_report, p_reason, v_version);
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('report_evidences', v_id, 'EVIDENCIA_INCLUIDA_PELA_COORDENACAO', (select auth.uid()),
          jsonb_build_object('relatorio', p_report, 'motivo', btrim(p_reason), 'versao_guardada', v_version));
  return v_id;
end;
$$;

create or replace function public.coordinator_remove_evidence(p_evidence uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ev public.report_evidences;
  v_version int;
begin
  select * into v_ev from public.report_evidences where id = p_evidence for update;
  if not found or (select auth.jwt()) ->> 'client_id' is not null
     or not public.coordinates_report(v_ev.report_id) then
    raise exception 'Somente a coordenação do laboratório mexe nas evidências de outras pessoas.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'Explique a mudança em pelo menos 10 caracteres.';
  end if;

  v_version := public._save_report_version(v_ev.report_id, p_reason);
  delete from public.report_evidences where id = p_evidence;

  perform public._avisar_autor_do_relatorio(v_ev.report_id, p_reason, v_version);
  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values ('report_evidences', p_evidence, 'EVIDENCIA_RETIRADA_PELA_COORDENACAO', (select auth.uid()),
          to_jsonb(v_ev), jsonb_build_object('motivo', btrim(p_reason), 'versao_guardada', v_version));
end;
$$;

-- ============================================================================
-- 4. Perfil acadêmico de membros do laboratório
-- ============================================================================
create or replace function public.coordinates_person(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is not null
    and p_user <> (select auth.uid())
    and (select auth.jwt()) ->> 'client_id' is null
    and exists (
      select 1
      from public.memberships m
      join public.umbrella_projects up on up.id = m.project_id
      where m.user_id = p_user
        and m.status = 'ACTIVE'::public.membership_status
        and public.is_lab_coordinator(up.lab_id)
    );
$$;
revoke all on function public.coordinates_person(uuid) from public, anon;
grant execute on function public.coordinates_person(uuid) to authenticated;

-- p_patch: {"full_name", "academic_level", "matricula", "matricula_orgao",
--           "links": [{"kind", "url"}], "remove_avatar": true}
create or replace function public.coordinator_update_member_profile(p_user uuid, p_patch jsonb, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_antes jsonb;
  v_item jsonb;
  v_lab uuid;
  v_nivel text;
begin
  if not public.coordinates_person(p_user) then
    raise exception 'Somente a coordenação de um laboratório em que a pessoa está ativa altera o perfil dela.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 1000 then
    raise exception 'Explique a mudança em pelo menos 10 caracteres.';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Nada a alterar.';
  end if;
  -- Nada de conta: e-mail, senha, 2FA e aparelhos não passam por aqui.
  if p_patch ?| array['email', 'password', 'mfa', 'factors', 'recovery_codes', 'trusted_devices', 'terms_version'] then
    raise exception 'A coordenação não altera dados de acesso da conta de outra pessoa.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'full_name', p.full_name, 'academic_level', p.academic_level,
    'matricula', pp.matricula, 'matricula_orgao', pp.matricula_orgao,
    'links', coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'url', c.url))
                         from public.profile_curricula c where c.profile_id = p.id and c.url is not null), '[]'::jsonb),
    'avatar', p.avatar_updated_at is not null)
    into v_antes
    from public.profiles p left join public.profile_private pp on pp.profile_id = p.id
   where p.id = p_user;

  if p_patch ? 'full_name' then
    update public.profiles set full_name = p_patch ->> 'full_name' where id = p_user;
  end if;
  if p_patch ? 'academic_level' then
    v_nivel := p_patch ->> 'academic_level';
    if v_nivel not in ('IC', 'MESTRADO', 'DOUTORADO', 'POSDOC', 'OUTRO') then
      raise exception 'Nível acadêmico inválido.';
    end if;
    update public.profiles set academic_level = v_nivel::public.academic_level where id = p_user;
  end if;
  if p_patch ? 'matricula' or p_patch ? 'matricula_orgao' then
    insert into public.profile_private (profile_id, matricula, matricula_orgao)
    values (p_user, p_patch ->> 'matricula', p_patch ->> 'matricula_orgao')
    on conflict (profile_id) do update
      set matricula = case when p_patch ? 'matricula' then excluded.matricula else public.profile_private.matricula end,
          matricula_orgao = case when p_patch ? 'matricula_orgao' then excluded.matricula_orgao
                                 else public.profile_private.matricula_orgao end;
  end if;
  if jsonb_typeof(p_patch -> 'links') = 'array' then
    delete from public.profile_curricula where profile_id = p_user and file_path is null;
    for v_item in select * from jsonb_array_elements(p_patch -> 'links') loop
      if nullif(btrim(coalesce(v_item ->> 'url', '')), '') is not null then
        insert into public.profile_curricula (profile_id, kind, url)
        values (p_user, (v_item ->> 'kind')::public.curriculum_kind, btrim(v_item ->> 'url'));
      end if;
    end loop;
  end if;
  -- O arquivo sai pela API do Storage (política avatares_delete_coordenacao abaixo).
  if coalesce((p_patch ->> 'remove_avatar')::boolean, false) then
    update public.profiles set avatar_updated_at = null where id = p_user;
  end if;

  for v_lab in
    select distinct up.lab_id from public.memberships m
      join public.umbrella_projects up on up.id = m.project_id
     where m.user_id = p_user and m.status = 'ACTIVE'::public.membership_status
       and public.is_lab_coordinator(up.lab_id)
     limit 1
  loop
    perform public._notify(p_user, v_lab, 'PERFIL_ALTERADO_PELA_COORDENACAO'::public.notification_kind,
      'profiles', p_user, 'A coordenação alterou o seu perfil', left(btrim(p_reason), 500),
      'perfil-alterado:' || p_user || ':' || pg_catalog.now()::text);
  end loop;

  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values ('profiles', p_user, 'PERFIL_ALTERADO_PELA_COORDENACAO', (select auth.uid()), v_antes,
          jsonb_build_object('motivo', btrim(p_reason),
                             'campos', (select jsonb_agg(k) from jsonb_object_keys(p_patch) k)));
end;
$$;

revoke all on function public.coordinator_edit_report(uuid, jsonb, text) from public, anon;
revoke all on function public.coordinator_add_evidence(uuid, text, text, text, text) from public, anon;
revoke all on function public.coordinator_remove_evidence(uuid, text) from public, anon;
revoke all on function public.coordinator_update_member_profile(uuid, jsonb, text) from public, anon;
grant execute on function public.coordinator_edit_report(uuid, jsonb, text) to authenticated;
grant execute on function public.coordinator_add_evidence(uuid, text, text, text, text) to authenticated;
grant execute on function public.coordinator_remove_evidence(uuid, text) to authenticated;
grant execute on function public.coordinator_update_member_profile(uuid, jsonb, text) to authenticated;

-- A coordenação apaga a foto de quem ela coordena (depois de coordinator_update_member_profile).
create policy avatares_delete_coordenacao on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatares'
    and name ~ '^[0-9a-f-]{36}/avatar\.webp$'
    and public.coordinates_person((split_part(name, '/', 1))::uuid)
  );
