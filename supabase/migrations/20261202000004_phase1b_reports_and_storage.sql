-- Fase 1B: bucket de evidências, políticas de Storage, RPCs de envio e reenvio de relatórios,
-- regras de revisão (comentário obrigatório e somente em SUBMITTED), visão activity_progress e my_report_slots.

-- ============================================================================
-- 1. Bucket de imagens evidencias (privado, 2 MiB, WebP/JPEG/PNG) e políticas de Storage
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidencias', 'evidencias', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create or replace function public.storage_evidence_plan_id(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_folders text[];
begin
  v_folders := storage.foldername(p_name);
  if v_folders is null or array_length(v_folders, 1) <> 2 then
    return null;
  end if;
  return v_folders[1]::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

create or replace function public.storage_evidence_slot_id(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_folders text[];
begin
  v_folders := storage.foldername(p_name);
  if v_folders is null or array_length(v_folders, 1) <> 2 then
    return null;
  end if;
  return v_folders[2]::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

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

  if not exists (
    select 1
    from public.work_plans wp
    join public.report_slots rs on rs.plan_id = wp.id
    where wp.id = v_plan_id
      and rs.id = v_slot_id
      and wp.researcher_id = v_user
      and wp.status = 'APPROVED'::public.plan_status
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.periodic_reports pr
    where pr.slot_id = v_slot_id
      and pr.status not in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
  );
end;
$$;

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
      and wp.researcher_id = v_user
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.periodic_reports pr
    where pr.slot_id = v_slot_id
      and pr.status not in ('SUBMITTED'::public.report_status, 'NEEDS_ADJUSTMENT'::public.report_status)
  );
end;
$$;

revoke all on function public.storage_evidence_plan_id(text) from public, anon;
grant execute on function public.storage_evidence_plan_id(text) to authenticated;

revoke all on function public.storage_evidence_slot_id(text) from public, anon;
grant execute on function public.storage_evidence_slot_id(text) to authenticated;

revoke all on function public.can_insert_evidence_object(text) from public, anon;
grant execute on function public.can_insert_evidence_object(text) to authenticated;

revoke all on function public.can_delete_evidence_object(text) from public, anon;
grant execute on function public.can_delete_evidence_object(text) to authenticated;

create policy evidencias_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'evidencias'
    and public.can_view_plan(public.storage_evidence_plan_id(name))
  );

create policy evidencias_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'evidencias'
    and public.can_insert_evidence_object(name)
  );

create policy evidencias_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'evidencias'
    and public.can_delete_evidence_object(name)
  );

-- ============================================================================
-- 2. Reenvio (resubmitted_at), ajuste no trigger C1 e regras de revisão (3.2 e 3.3)
-- ============================================================================
alter table public.periodic_reports
  add column resubmitted_at timestamptz;

create or replace function public.enforce_periodic_report_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.slot_id is distinct from old.slot_id
     or new.plan_id is distinct from old.plan_id
     or new.researcher_id is distinct from old.researcher_id
     or new.submitted_at is distinct from old.submitted_at then
    raise exception 'Não é permitido alterar metadados estruturais do relatório periódico.';
  end if;

  -- Cliente direto (authenticated/anon) nunca altera o status diretamente;
  -- apenas triggers encadeados (pg_trigger_depth >= 2) ou RPCs security definer alteram status.
  if new.status is distinct from old.status
     and pg_catalog.pg_trigger_depth() < 2
     and current_user in ('authenticated', 'anon') then
    raise exception 'O status de periodic_reports só pode ser alterado por uma revisão.';
  end if;

  return new;
end;
$$;

alter table public.report_reviews
  add constraint report_reviews_comment_required_chk check (
    (action = 'VALIDATE'::public.review_action
      and (comment is null or char_length(btrim(comment)) <= 2000))
    or (action in ('REQUEST_ADJUSTMENT'::public.review_action, 'FLAG_SCOPE'::public.review_action)
      and char_length(btrim(coalesce(comment, ''))) between 1 and 2000)
  );

drop policy report_reviews_insert on public.report_reviews;

create policy report_reviews_insert on public.report_reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1
      from public.periodic_reports pr
      where pr.id = report_id
        and pr.status = 'SUBMITTED'::public.report_status
        and pr.researcher_id <> (select auth.uid())
        and public.can_supervise_plan(pr.plan_id)
    )
  );

-- ============================================================================
-- 3. Auxiliar interno de validação e gravação de atividades/evidências + RPCs submit/resubmit
-- ============================================================================
create or replace function public._replace_report_children(
  p_report_id uuid,
  p_plan_id uuid,
  p_slot_id uuid,
  p_require_image boolean,
  p_activities jsonb,
  p_evidences jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_act_id uuid;
  v_oos_title text;
  v_progress smallint;
  v_evidences jsonb := coalesce(p_evidences, '[]'::jsonb);
  v_type text;
  v_storage_path text;
  v_url text;
  v_caption text;
  v_mime text;
  v_img_count int := 0;
  v_link_count int := 0;
  v_prefix text := p_plan_id::text || '/' || p_slot_id::text || '/';
begin
  if p_activities is null
     or jsonb_typeof(p_activities) <> 'array'
     or jsonb_array_length(p_activities) < 1 then
    raise exception 'Informe ao menos uma atividade no relatório.';
  end if;

  if jsonb_typeof(v_evidences) <> 'array' then
    raise exception 'A lista de evidências deve ser um array JSON.';
  end if;

  delete from public.report_activities where report_id = p_report_id;
  delete from public.report_evidences where report_id = p_report_id;

  for v_item in select e from jsonb_array_elements(p_activities) e loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Cada item de atividade deve ser um objeto JSON.';
    end if;

    begin
      v_act_id := nullif(btrim(coalesce(v_item->>'activity_id', '')), '')::uuid;
    exception when invalid_text_representation then
      raise exception 'Identificador de atividade inválido.';
    end;

    v_oos_title := nullif(btrim(coalesce(v_item->>'out_of_scope_title', '')), '');

    if v_act_id is null and v_oos_title is null then
      raise exception 'Cada atividade precisa de activity_id ou de um título fora do plano.';
    end if;

    if v_act_id is not null and v_oos_title is not null then
      raise exception 'Uma atividade não pode ser do cronograma e fora do plano ao mesmo tempo.';
    end if;

    if v_oos_title is not null and char_length(v_oos_title) > 300 then
      raise exception 'O título da atividade fora do plano pode ter no máximo 300 caracteres.';
    end if;

    if (v_item ? 'reported_progress')
       and v_item->>'reported_progress' is not null
       and btrim(v_item->>'reported_progress') <> '' then
      begin
        v_progress := (v_item->>'reported_progress')::smallint;
      exception when others then
        raise exception 'O progresso informado precisa ser um número inteiro entre 0 e 100.';
      end;
      if v_progress not between 0 and 100 then
        raise exception 'O progresso informado precisa estar entre 0 e 100.';
      end if;
    else
      v_progress := null;
    end if;

    insert into public.report_activities (
      report_id,
      activity_id,
      is_out_of_scope,
      out_of_scope_title,
      reported_progress
    ) values (
      p_report_id,
      v_act_id,
      v_act_id is null,
      case when v_act_id is null then v_oos_title else null end,
      v_progress
    );
  end loop;

  for v_item in select e from jsonb_array_elements(v_evidences) e loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Cada item de evidência deve ser um objeto JSON.';
    end if;

    v_type := btrim(coalesce(v_item->>'type', ''));
    v_caption := nullif(btrim(coalesce(v_item->>'caption', '')), '');
    if v_caption is not null and char_length(v_caption) > 300 then
      raise exception 'A legenda da evidência pode ter no máximo 300 caracteres.';
    end if;

    if v_type = 'IMAGE' then
      v_img_count := v_img_count + 1;
      if v_img_count > 6 then
        raise exception 'Você pode anexar no máximo 6 imagens por relatório.';
      end if;

      v_storage_path := btrim(coalesce(v_item->>'storage_path', ''));
      if left(v_storage_path, char_length(v_prefix)) <> v_prefix
         or char_length(v_storage_path) <= char_length(v_prefix)
         or position('/' in substr(v_storage_path, char_length(v_prefix) + 1)) > 0 then
        raise exception 'Caminho de imagem fora do prefixo permitido para este prazo.';
      end if;

      if not exists (
        select 1
        from storage.objects o
        where o.bucket_id = 'evidencias'
          and o.name = v_storage_path
      ) then
        raise exception 'Imagem informada não existe no bucket de evidências.';
      end if;

      v_mime := coalesce(nullif(btrim(coalesce(v_item->>'mime_type', '')), ''), 'image/webp');

      insert into public.report_evidences (
        report_id,
        type,
        storage_path,
        caption,
        mime_type
      ) values (
        p_report_id,
        'IMAGE'::public.evidence_type,
        v_storage_path,
        v_caption,
        v_mime
      );
    elsif v_type = 'EXTERNAL_LINK' then
      v_link_count := v_link_count + 1;
      if v_link_count > 5 then
        raise exception 'Você pode anexar no máximo 5 links por relatório.';
      end if;

      v_url := btrim(coalesce(v_item->>'url', ''));
      if v_url !~ '^https://\S+' then
        raise exception 'Cada link de evidência deve começar com https://.';
      end if;

      insert into public.report_evidences (
        report_id,
        type,
        url,
        caption
      ) values (
        p_report_id,
        'EXTERNAL_LINK'::public.evidence_type,
        v_url,
        v_caption
      );
    else
      raise exception 'Tipo de evidência inválido. Use IMAGE ou EXTERNAL_LINK.';
    end if;
  end loop;

  if p_require_image and v_img_count = 0 then
    raise exception 'Este plano exige ao menos uma imagem como evidência.';
  end if;
end;
$$;

revoke all on function public._replace_report_children(uuid, uuid, uuid, boolean, jsonb, jsonb)
  from public, anon, authenticated;

create or replace function public.submit_report(
  p_slot uuid,
  p_report_id uuid,
  p_did text,
  p_blocked text,
  p_next text,
  p_activities jsonb,
  p_evidences jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_slot public.report_slots;
  v_plan public.work_plans;
  v_did text := btrim(coalesce(p_did, ''));
  v_blocked text := nullif(btrim(coalesce(p_blocked, '')), '');
  v_next text := nullif(btrim(coalesce(p_next, '')), '');
begin
  if v_user is null then
    raise exception 'Entre na sua conta para enviar relatórios.' using errcode = '42501';
  end if;

  select * into v_slot
  from public.report_slots
  where id = p_slot
  for update;

  if not found then
    raise exception 'Prazo de relatório não encontrado.';
  end if;

  select * into v_plan
  from public.work_plans
  where id = v_slot.plan_id;

  if not found or v_plan.researcher_id is distinct from v_user then
    raise exception 'Somente o pesquisador dono do plano pode enviar este relatório.' using errcode = '42501';
  end if;

  if v_plan.status <> 'APPROVED'::public.plan_status then
    raise exception 'Só é possível enviar relatórios para um plano homologado.';
  end if;

  if v_slot.period_start > pg_catalog.current_date then
    raise exception 'Não é possível enviar relatório de um período que ainda não começou.';
  end if;

  if exists (select 1 from public.periodic_reports where slot_id = p_slot) then
    raise exception 'Já existe um relatório enviado para este prazo.';
  end if;

  if p_report_id is null or exists (select 1 from public.periodic_reports where id = p_report_id) then
    raise exception 'Identificador do relatório inválido ou já utilizado.';
  end if;

  if char_length(v_did) not between 1 and 4000 then
    raise exception 'Preencha "O que fiz" com 1 a 4.000 caracteres.';
  end if;

  if v_blocked is not null and char_length(v_blocked) > 2000 then
    raise exception 'O campo "O que travou" pode ter no máximo 2.000 caracteres.';
  end if;

  if v_next is not null and char_length(v_next) > 2000 then
    raise exception 'O campo "Próximo passo" pode ter no máximo 2.000 caracteres.';
  end if;

  insert into public.periodic_reports (
    id,
    slot_id,
    plan_id,
    researcher_id,
    did_text,
    blocked_text,
    next_text,
    status
  ) values (
    p_report_id,
    v_slot.id,
    v_plan.id,
    v_user,
    v_did,
    v_blocked,
    v_next,
    'SUBMITTED'::public.report_status
  );

  perform public._replace_report_children(
    p_report_id,
    v_plan.id,
    v_slot.id,
    v_plan.require_image,
    p_activities,
    p_evidences
  );

  return p_report_id;
end;
$$;

create or replace function public.resubmit_report(
  p_report uuid,
  p_did text,
  p_blocked text,
  p_next text,
  p_activities jsonb,
  p_evidences jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_report public.periodic_reports;
  v_plan public.work_plans;
  v_did text := btrim(coalesce(p_did, ''));
  v_blocked text := nullif(btrim(coalesce(p_blocked, '')), '');
  v_next text := nullif(btrim(coalesce(p_next, '')), '');
begin
  if v_user is null then
    raise exception 'Entre na sua conta para reenviar relatórios.' using errcode = '42501';
  end if;

  select * into v_report
  from public.periodic_reports
  where id = p_report
  for update;

  if not found or v_report.researcher_id is distinct from v_user then
    raise exception 'Somente o autor do relatório pode reenviá-lo.' using errcode = '42501';
  end if;

  if v_report.status <> 'NEEDS_ADJUSTMENT'::public.report_status then
    raise exception 'Só é possível reenviar um relatório que está com ajuste pedido.';
  end if;

  select * into v_plan
  from public.work_plans
  where id = v_report.plan_id;

  if char_length(v_did) not between 1 and 4000 then
    raise exception 'Preencha "O que fiz" com 1 a 4.000 caracteres.';
  end if;

  if v_blocked is not null and char_length(v_blocked) > 2000 then
    raise exception 'O campo "O que travou" pode ter no máximo 2.000 caracteres.';
  end if;

  if v_next is not null and char_length(v_next) > 2000 then
    raise exception 'O campo "Próximo passo" pode ter no máximo 2.000 caracteres.';
  end if;

  update public.periodic_reports
     set did_text = v_did,
         blocked_text = v_blocked,
         next_text = v_next,
         status = 'SUBMITTED'::public.report_status,
         resubmitted_at = pg_catalog.now()
   where id = p_report;

  perform public._replace_report_children(
    v_report.id,
    v_report.plan_id,
    v_report.slot_id,
    v_plan.require_image,
    p_activities,
    p_evidences
  );
end;
$$;

revoke all on function public.submit_report(uuid, uuid, text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.submit_report(uuid, uuid, text, text, text, jsonb, jsonb) to authenticated;

revoke all on function public.resubmit_report(uuid, text, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.resubmit_report(uuid, text, text, text, jsonb, jsonb) to authenticated;

-- ============================================================================
-- 4. Visão de progresso validado (RN04, security_invoker = true) e lista de prazos
-- ============================================================================
create or replace view public.activity_progress
with (security_invoker = true) as
select
  sa.id as activity_id,
  sa.plan_id,
  coalesce(
    max(ra.reported_progress) filter (where pr.status = 'VALIDATED'::public.report_status),
    0
  )::smallint as validated_progress,
  coalesce(
    max(rr.created_at) filter (
      where pr.status = 'VALIDATED'::public.report_status
        and rr.action = 'VALIDATE'::public.review_action
    ),
    max(pr.updated_at) filter (where pr.status = 'VALIDATED'::public.report_status)
  ) as last_validated_at
from public.schedule_activities sa
left join public.report_activities ra on ra.activity_id = sa.id
left join public.periodic_reports pr on pr.id = ra.report_id
left join public.report_reviews rr
  on rr.report_id = pr.id
 and rr.action = 'VALIDATE'::public.review_action
group by sa.id, sa.plan_id;

revoke all on public.activity_progress from public, anon;
grant select on public.activity_progress to authenticated;

create or replace function public.my_report_slots(p_plan uuid)
returns table (
  slot_id uuid,
  period_start date,
  period_end date,
  due_date date,
  report_id uuid,
  report_status public.report_status,
  submitted_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    rs.id as slot_id,
    rs.period_start,
    rs.period_end,
    rs.due_date,
    pr.id as report_id,
    pr.status as report_status,
    pr.submitted_at
  from public.report_slots rs
  left join public.periodic_reports pr on pr.slot_id = rs.id
  where rs.plan_id = p_plan
    and public.can_view_plan(p_plan)
  order by rs.period_start;
$$;

revoke all on function public.my_report_slots(uuid) from public, anon;
grant execute on function public.my_report_slots(uuid) to authenticated;
