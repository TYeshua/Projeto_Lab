-- Fase 2B — H6: logo e banner do laboratório.
--
--  - laboratories.logo_path e banner_path apontam para o bucket privado "laboratorios"
--    (<lab>/logo-<uuid>.<ext> e <lab>/banner-<uuid>.<ext>; um nome novo a cada troca, para o
--    navegador e o e-mail não mostrarem a imagem antiga). WebP, JPEG ou PNG; logo até 1 MiB e
--    banner até 2 MiB. O app recorta e converte para WebP antes de enviar.
--  - Grava a coordenação e a vice (aal2), pela RPC set_lab_image, que confere o arquivo, o tamanho
--    e o caminho. Leem as pessoas do laboratório e quem acabou de pedir entrada por convite
--    (vínculo pendente), por URL assinada curta do Storage.
--  - Página do convite: invite_lab_identity devolve o laboratório e as imagens do convite que a
--    pessoa acabou de usar.
--  - E-mail: email_claim passa a devolver o nome e o logo do laboratório do aviso; a função
--    enviar-emails assina um link do logo para o e-mail.

-- ============================================================================
-- 1. Colunas
-- ============================================================================
alter table public.laboratories
  add column logo_path text,
  add column banner_path text,
  add constraint laboratories_logo_path_chk check (
    logo_path is null
    or logo_path ~ ('^' || id::text || '/logo-[0-9a-f-]{36}\.(webp|jpg|png)$')),
  add constraint laboratories_banner_path_chk check (
    banner_path is null
    or banner_path ~ ('^' || id::text || '/banner-[0-9a-f-]{36}\.(webp|jpg|png)$'));

comment on column public.laboratories.logo_path is
  'Fase 2B (H6): logo quadrado (mostrado redondo) no bucket laboratorios.';
comment on column public.laboratories.banner_path is
  'Fase 2B (H6): banner 4:1 no bucket laboratorios.';

-- ============================================================================
-- 2. Bucket e acesso
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('laboratorios', 'laboratorios', false, 2097152,
        array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create or replace function public.storage_lab_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name !~ '^[0-9a-f-]{36}/(logo|banner)-[0-9a-f-]{36}\.(webp|jpg|png)$' then
    return null;
  end if;
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

-- Quem vê a identidade: pessoas do laboratório e quem tem vínculo pendente (acabou de usar um
-- convite e espera a aprovação).
create or replace function public.can_view_lab_identity(p_lab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    public._is_lab_person(p_lab, (select auth.uid()))
    or exists (
      select 1 from public.memberships m
      join public.umbrella_projects up on up.id = m.project_id
      where up.lab_id = p_lab and m.user_id = (select auth.uid())
        and m.status = 'PENDING'::public.membership_status
    )
  );
$$;

revoke all on function public.storage_lab_id(text) from public, anon;
revoke all on function public.can_view_lab_identity(uuid) from public, anon;
grant execute on function public.storage_lab_id(text) to authenticated;
grant execute on function public.can_view_lab_identity(uuid) to authenticated;

create policy laboratorios_select on storage.objects for select to authenticated
  using (bucket_id = 'laboratorios' and public.can_view_lab_identity(public.storage_lab_id(name)));
create policy laboratorios_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'laboratorios' and public.is_lab_coordinator(public.storage_lab_id(name)));
create policy laboratorios_delete on storage.objects for delete to authenticated
  using (bucket_id = 'laboratorios' and public.is_lab_coordinator(public.storage_lab_id(name)));

-- ============================================================================
-- 3. Trocar ou tirar o logo e o banner
-- ============================================================================
-- Devolve o caminho anterior, que o app remove do Storage.
create or replace function public.set_lab_image(p_lab uuid, p_tipo text, p_path text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_antigo text;
  v_tamanho bigint;
  v_limite bigint := case p_tipo when 'logo' then 1048576 else 2097152 end;
begin
  if (select auth.jwt()) ->> 'client_id' is not null or not public.is_lab_coordinator(p_lab) then
    raise exception 'Só a coordenação do laboratório troca o logo e o banner.' using errcode = '42501';
  end if;
  if p_tipo not in ('logo', 'banner') then
    raise exception 'Tipo de imagem inválido.' using errcode = '22023';
  end if;
  if p_path is not null then
    if p_path !~ ('^' || p_lab::text || '/' || p_tipo || '-[0-9a-f-]{36}\.(webp|jpg|png)$') then
      raise exception 'Caminho da imagem fora do permitido.' using errcode = '22023';
    end if;
    select coalesce((o.metadata ->> 'size')::bigint, 0) into v_tamanho
      from storage.objects o where o.bucket_id = 'laboratorios' and o.name = p_path;
    if not found then
      raise exception 'A imagem não foi encontrada. Envie de novo.' using errcode = '22023';
    end if;
    if v_tamanho > v_limite then
      raise exception '% pode ter até % MB.',
        case p_tipo when 'logo' then 'O logo' else 'O banner' end, v_limite / 1048576
        using errcode = '22023';
    end if;
  end if;

  if p_tipo = 'logo' then
    select logo_path into v_antigo from public.laboratories where id = p_lab;
    update public.laboratories set logo_path = p_path where id = p_lab;
  else
    select banner_path into v_antigo from public.laboratories where id = p_lab;
    update public.laboratories set banner_path = p_path where id = p_lab;
  end if;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('laboratories', p_lab,
          case when p_path is null then 'IMAGEM_REMOVIDA' else 'IMAGEM_TROCADA' end,
          (select auth.uid()), jsonb_build_object('tipo', p_tipo));
  return v_antigo;
end;
$$;

-- O laboratório do convite que a pessoa acabou de usar (página do convite).
create or replace function public.invite_lab_identity(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('lab_id', l.id, 'lab_nome', l.name, 'logo_path', l.logo_path,
                            'banner_path', l.banner_path)
  from public.invites i
  join public.umbrella_projects up on up.id = i.project_id
  join public.laboratories l on l.id = up.lab_id
  where i.code = btrim(coalesce(p_code, ''))
    and public.can_view_lab_identity(l.id);
$$;

revoke all on function public.set_lab_image(uuid, text, text) from public, anon;
revoke all on function public.invite_lab_identity(text) from public, anon;
grant execute on function public.set_lab_image(uuid, text, text) to authenticated;
grant execute on function public.invite_lab_identity(text) to authenticated;

-- ============================================================================
-- 4. E-mail: nome e logo do laboratório do aviso
-- ============================================================================
drop function public.email_claim(integer, integer);
create function public.email_claim(p_limit integer default 20, p_limite_dia integer default 300)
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
    select l.name, l.logo_path into lab_nome, lab_logo_path
      from public.notifications n join public.laboratories l on l.id = n.lab_id
     where n.id = r.notification_id;
    return next;
  end loop;
end;
$$;
revoke all on function public.email_claim(integer, integer) from public, anon, authenticated;
grant execute on function public.email_claim(integer, integer) to service_role;
