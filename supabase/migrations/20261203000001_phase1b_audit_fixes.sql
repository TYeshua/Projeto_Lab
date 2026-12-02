-- Auditoria da Fase 1B (auditor). Corrige:
--  A1 escrita direta em periodic_reports / report_activities / report_evidences contornava
--     submit_report e resubmit_report (período futuro, sem atividade, sem imagem obrigatória,
--     links sem https, mais de 6 imagens, texto trocado depois do envio). Agora só pelas RPCs.
--  A2 Storage: imagem já citada num relatório não pode ser apagada; upload só sem relatório
--     ou com ajuste pedido.
--  A3 resubmit_report exige plano APPROVED (igual a submit_report e ao upload).
--  A4 _replace_report_children recusa atividade/imagem repetida e mime_type fora da lista.
--  A5 duas revisões simultâneas do mesmo relatório: a segunda é recusada.

-- ============================================================================
-- A1. Relatórios só por RPC (mesmo princípio do C8 para planos)
-- ============================================================================
drop policy periodic_reports_insert on public.periodic_reports;
drop policy periodic_reports_update on public.periodic_reports;
drop policy report_activities_insert on public.report_activities;
drop policy report_activities_update on public.report_activities;
drop policy report_activities_delete on public.report_activities;
drop policy report_evidences_insert on public.report_evidences;
drop policy report_evidences_update on public.report_evidences;
drop policy report_evidences_delete on public.report_evidences;

revoke insert, update, delete on public.periodic_reports from anon, authenticated;
revoke insert, update, delete on public.report_activities from anon, authenticated;
revoke insert, update, delete on public.report_evidences from anon, authenticated;

-- ============================================================================
-- A2. Storage: nunca apagar evidência citada; upload só quando o relatório pode mudar
-- ============================================================================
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
      and pr.status <> 'NEEDS_ADJUSTMENT'::public.report_status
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

  -- Só some do bucket o que nenhum relatório cita (upload descartado ou imagem trocada no reenvio).
  return not exists (
    select 1
    from public.report_evidences re
    where re.storage_path = p_name
  );
end;
$$;

-- ============================================================================
-- A4. Validação de itens repetidos e de mime_type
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

  if (select count(*) from jsonb_array_elements(p_activities) e where nullif(btrim(coalesce(e->>'activity_id', '')), '') is not null)
     <> (select count(distinct btrim(e->>'activity_id')) from jsonb_array_elements(p_activities) e where nullif(btrim(coalesce(e->>'activity_id', '')), '') is not null) then
    raise exception 'A mesma atividade aparece mais de uma vez no relatório.';
  end if;

  if (select count(*) from jsonb_array_elements(v_evidences) e where e->>'type' = 'IMAGE')
     <> (select count(distinct btrim(coalesce(e->>'storage_path', ''))) from jsonb_array_elements(v_evidences) e where e->>'type' = 'IMAGE') then
    raise exception 'A mesma imagem aparece mais de uma vez no relatório.';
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
      if v_mime not in ('image/webp', 'image/jpeg', 'image/png') then
        raise exception 'Tipo de imagem não aceito. Use WebP, JPEG ou PNG.';
      end if;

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


-- ============================================================================
-- A3. Reenvio só com o plano homologado
-- ============================================================================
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

  if v_plan.status <> 'APPROVED'::public.plan_status then
    raise exception 'Só é possível reenviar relatórios de um plano homologado.';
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

-- ============================================================================
-- A5. Uma revisão por envio: a segunda revisão simultânea é recusada
-- ============================================================================
create or replace function public.sync_report_status_from_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_status public.report_status;
begin
  v_new_status := case new.action
    when 'VALIDATE'::public.review_action then 'VALIDATED'::public.report_status
    when 'REQUEST_ADJUSTMENT'::public.review_action then 'NEEDS_ADJUSTMENT'::public.report_status
    when 'FLAG_SCOPE'::public.review_action then 'SCOPE_ALERT'::public.report_status
  end;

  update public.periodic_reports
     set status = v_new_status
   where id = new.report_id
     and status = 'SUBMITTED'::public.report_status;

  if not found then
    raise exception 'Este relatório já foi revisado por outra pessoa. Atualize a página.';
  end if;

  return new;
end;
$$;
