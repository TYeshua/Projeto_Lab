-- Fase 2A — Bloco A: perfil completo e verificação em duas etapas (2FA).
--  A1. Matrícula e órgão de vínculo em profile_private (1:1 com profiles). A linha de profiles é
--      visível a quem compartilha projeto; a matrícula só pode ser lida pelo dono e pela
--      coordenação/vice de um laboratório em que a pessoa tem (ou teve) vínculo.
--  A2. Foto de perfil: bucket privado `avatares` (1 MiB, WebP/JPEG/PNG), caminho
--      <user_id>/avatar.webp, profiles.avatar_updated_at gravado só por set_my_avatar().
--  A3. Currículos: profile_curricula (links validados por tipo, ORCID com dígito verificador) e
--      bucket privado `curriculos` (PDF, 5 MiB). profiles.lattes_url migrado e marcado obsoleto.
--  A4. 2FA (TOTP nativo do Supabase Auth): session_aal(), códigos de recuperação com hash,
--      auditoria de ativação/remoção, my_mfa_status() e exigência de aal2 para coordenação e
--      vice (imediata) e para a administração da plataforma (carência de 14 dias).

-- ============================================================================
-- A4 (base). Nível de garantia da sessão e fator verificado
-- ============================================================================
create or replace function public.session_aal()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1');
$$;

revoke all on function public.session_aal() from public, anon;
grant execute on function public.session_aal() to authenticated;

create or replace function public.has_verified_mfa(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.mfa_factors f
    where f.user_id = p_user
      and f.status::text = 'verified'
  );
$$;

revoke all on function public.has_verified_mfa(uuid) from public, anon, authenticated;

-- ============================================================================
-- A4. Coordenação e vice só exercem a gestão com sessão aal2
-- ============================================================================
create or replace function public.is_lab_coordinator(p_lab uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.session_aal() = 'aal2'
    and exists (
      select 1
      from public.laboratories l
      where l.id = p_lab
        and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
    );
$$;

create or replace function public.is_project_coordinator(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.session_aal() = 'aal2'
    and exists (
      select 1
      from public.umbrella_projects up
      join public.laboratories l on l.id = up.lab_id
      where up.id = p_project
        and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
    );
$$;

-- Mesma regra de 20261204000003 (C3), com o ramo da coordenação condicionado a aal2.
create or replace function public.supervised_plan_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select wp.id
  from public.work_plans wp
  join public.umbrella_projects up on up.id = wp.project_id
  join public.laboratories l on l.id = up.lab_id
  where wp.researcher_id <> (select auth.uid())
    and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
    and public.session_aal() = 'aal2'
  union
  select wp.id
  from public.work_plans wp
  join public.memberships m
    on m.project_id = wp.project_id
   and m.user_id = (select auth.uid())
   and m.status = 'ACTIVE'::public.membership_status
   and m.role = 'REVIEWER'::public.member_role
  where wp.researcher_id <> (select auth.uid())
  union
  select wp.id
  from public.work_plans wp
  join public.mentorships ms
    on ms.project_id = wp.project_id
   and ms.mentee_id = wp.researcher_id
   and ms.mentor_id = (select auth.uid())
  join public.memberships m_mentor
    on m_mentor.project_id = wp.project_id
   and m_mentor.user_id = (select auth.uid())
   and m_mentor.status = 'ACTIVE'::public.membership_status
  where wp.researcher_id <> (select auth.uid());
$$;

-- Mesma regra de 20261202000003, com a visão ampliada da coordenação condicionada a aal2.
create or replace function public.shares_project_with(p_target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    where (
      ((select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
        and public.session_aal() = 'aal2')
      or exists (
        select 1 from public.memberships m_self
        where m_self.project_id = up.id
          and m_self.user_id = (select auth.uid())
          and m_self.status = 'ACTIVE'::public.membership_status
      )
    )
    and (
      p_target_user in (l.coordinator_id, l.vice_coordinator_id)
      or exists (
        select 1 from public.memberships m_other
        where m_other.project_id = up.id
          and m_other.user_id = p_target_user
          and (
            m_other.status = 'ACTIVE'::public.membership_status
            or ((select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
              and public.session_aal() = 'aal2')
          )
      )
    )
  );
$$;

-- Administração da plataforma: carência de 14 dias a partir da criação desta coluna (ou da
-- inclusão da pessoa como administradora); depois dela, o painel exige aal2.
alter table public.platform_admins
  add column mfa_grace_until timestamptz not null default (now() + interval '14 days');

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
      and (public.session_aal() = 'aal2' or pg_catalog.now() < pa.mfa_grace_until)
  );
$$;

-- ============================================================================
-- A4. Códigos de recuperação (só o hash) e auditoria do fator
-- ============================================================================
create table public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_mfa_recovery_codes_user on public.mfa_recovery_codes (user_id) where used_at is null;

-- Sem políticas: leitura e escrita só pelas funções abaixo.
alter table public.mfa_recovery_codes enable row level security;
revoke all on public.mfa_recovery_codes from public, anon, authenticated;

create index if not exists idx_audit_log_actor_action_created
  on public.audit_log (actor_id, action, created_at desc);

create or replace function public._mfa_code_hash(p_user uuid, p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.encode(
    extensions.digest(
      p_user::text || ':' || pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')),
      'sha256'
    ),
    'hex'
  );
$$;

revoke all on function public._mfa_code_hash(uuid, text) from public, anon, authenticated;

create or replace function public.generate_mfa_recovery_codes()
returns text[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_alfabeto constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_user uuid := (select auth.uid());
  v_codes text[] := array[]::text[];
  v_code text;
  v_bytes bytea;
  i int;
  j int;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para gerar códigos de recuperação.' using errcode = '42501';
  end if;
  if public.session_aal() <> 'aal2' or not public.has_verified_mfa(v_user) then
    raise exception 'Confirme a verificação em duas etapas antes de gerar códigos de recuperação.'
      using errcode = '42501';
  end if;

  delete from public.mfa_recovery_codes where user_id = v_user;

  for i in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for j in 0..9 loop
      -- 256 é múltiplo de 32: o resto não enviesa o alfabeto.
      v_code := v_code || substr(c_alfabeto, (get_byte(v_bytes, j) % 32) + 1, 1);
    end loop;
    v_codes := v_codes || (substr(v_code, 1, 5) || '-' || substr(v_code, 6, 5));
    insert into public.mfa_recovery_codes (user_id, code_hash)
    values (v_user, public._mfa_code_hash(v_user, v_code));
  end loop;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('mfa_recovery_codes', null, 'MFA_CODIGOS_GERADOS', v_user, jsonb_build_object('quantidade', 10));

  return v_codes;
end;
$$;

revoke all on function public.generate_mfa_recovery_codes() from public, anon;
grant execute on function public.generate_mfa_recovery_codes() to authenticated;

-- Usa um código de recuperação na sessão aal1 (depois da senha): o código vale uma vez e remove
-- os fatores da conta; a pessoa entra e cadastra o aplicativo de novo. Devolve false para código
-- errado (sem exceção, para que a tentativa recusada fique registrada).
create or replace function public.use_mfa_recovery_code(p_code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para usar um código de recuperação.' using errcode = '42501';
  end if;

  if (
    select count(*)
    from public.audit_log a
    where a.actor_id = v_user
      and a.action = 'MFA_CODIGO_RECUPERACAO_RECUSADO'
      and a.created_at > pg_catalog.now() - interval '15 minutes'
  ) >= 10 then
    raise exception 'Muitas tentativas com códigos de recuperação. Espere 15 minutos e tente de novo.';
  end if;

  update public.mfa_recovery_codes c
     set used_at = pg_catalog.now()
   where c.id = (
     select c2.id
     from public.mfa_recovery_codes c2
     where c2.user_id = v_user
       and c2.used_at is null
       and c2.code_hash = public._mfa_code_hash(v_user, p_code)
     limit 1
   )
  returning c.id into v_id;

  if v_id is null then
    insert into public.audit_log (table_name, record_id, action, actor_id)
    values ('mfa_recovery_codes', null, 'MFA_CODIGO_RECUPERACAO_RECUSADO', v_user);
    return false;
  end if;

  insert into public.audit_log (table_name, record_id, action, actor_id)
  values ('mfa_recovery_codes', v_id, 'MFA_CODIGO_RECUPERACAO_USADO', v_user);

  -- O gatilho de auditoria registra MFA_REMOVIDO e apaga os códigos restantes.
  delete from auth.mfa_factors where user_id = v_user;

  return true;
end;
$$;

revoke all on function public.use_mfa_recovery_code(text) from public, anon;
grant execute on function public.use_mfa_recovery_code(text) to authenticated;

-- Ativação e remoção de fator (pelo Supabase Auth ou por use_mfa_recovery_code) vão para audit_log.
-- Nunca lança exceção: um erro aqui quebraria o cadastro do fator no Auth.
create or replace function public.audit_mfa_factor_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status::text is distinct from 'verified' and new.status::text = 'verified' then
      insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
      values ('mfa_factors', new.id, 'MFA_ATIVADO', new.user_id,
              jsonb_build_object('tipo', new.factor_type::text));
    end if;
    return new;
  end if;

  if old.status::text = 'verified' then
    insert into public.audit_log (table_name, record_id, action, actor_id, old_data)
    values ('mfa_factors', old.id, 'MFA_REMOVIDO', old.user_id,
            jsonb_build_object('tipo', old.factor_type::text));
    if not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = old.user_id and f.status::text = 'verified' and f.id <> old.id
    ) then
      delete from public.mfa_recovery_codes where user_id = old.user_id;
    end if;
  end if;
  return old;
exception when others then
  if tg_op = 'UPDATE' then
    return new;
  end if;
  return old;
end;
$$;

revoke all on function public.audit_mfa_factor_change() from public, anon, authenticated;

create trigger trg_audit_mfa_factors
  after update or delete on auth.mfa_factors
  for each row execute function public.audit_mfa_factor_change();

-- Situação de 2FA da pessoa logada, para a interface decidir entre seguir, pedir o código ou
-- exigir o cadastro do aplicativo.
create or replace function public.my_mfa_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_coord boolean;
  v_admin boolean;
  v_grace timestamptz;
  v_aal text := public.session_aal();
  v_motivos text[] := array[]::text[];
  v_obrigatorio_agora boolean;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  v_coord := exists (
    select 1 from public.laboratories l
    where v_user in (l.coordinator_id, l.vice_coordinator_id)
  );

  select pa.mfa_grace_until into v_grace
  from public.platform_admins pa
  where pa.user_id = v_user;
  v_admin := found;

  if v_coord then
    v_motivos := v_motivos || 'COORDENACAO'::text;
  end if;
  if v_admin then
    v_motivos := v_motivos || 'ADMINISTRACAO'::text;
  end if;

  v_obrigatorio_agora := v_coord or (v_admin and pg_catalog.now() >= v_grace);

  return jsonb_build_object(
    'aal', v_aal,
    'has_verified_factor', public.has_verified_mfa(v_user),
    'required', v_coord or v_admin,
    'reasons', to_jsonb(v_motivos),
    'grace_until', case when v_admin and not v_coord then v_grace end,
    'blocked', v_obrigatorio_agora and v_aal <> 'aal2',
    'recovery_codes_left', (
      select count(*)::int from public.mfa_recovery_codes c
      where c.user_id = v_user and c.used_at is null
    )
  );
end;
$$;

revoke all on function public.my_mfa_status() from public, anon;
grant execute on function public.my_mfa_status() to authenticated;

-- ============================================================================
-- A1/A2/A3 (base). Quem pode ver dados e arquivos do perfil de outra pessoa
-- ============================================================================
-- Coordenação/vice (com aal2) de um laboratório em que a pessoa tem ou teve vínculo.
create or replace function public.coordinates_member(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.session_aal() = 'aal2'
    and exists (
      select 1
      from public.laboratories l
      join public.umbrella_projects up on up.lab_id = l.id
      join public.memberships m on m.project_id = up.id
      where m.user_id = p_user
        and (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
    );
$$;

revoke all on function public.coordinates_member(uuid) from public, anon;
grant execute on function public.coordinates_member(uuid) to authenticated;

-- Foto e currículos: o dono; quem compartilha laboratório ativo com ele (o orientador designado
-- é membro ativo do mesmo projeto e entra aqui); e a coordenação, também para ex-membros.
create or replace function public.can_view_profile_media(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_owner is not null
    and (select auth.uid()) is not null
    and (
      p_owner = (select auth.uid())
      or public.coordinates_member(p_owner)
      or exists (
        select 1
        from public.laboratories l
        where (
          (select auth.uid()) in (l.coordinator_id, l.vice_coordinator_id)
          or exists (
            select 1
            from public.umbrella_projects up
            join public.memberships m on m.project_id = up.id
            where up.lab_id = l.id
              and m.user_id = (select auth.uid())
              and m.status = 'ACTIVE'::public.membership_status
          )
        )
        and (
          p_owner in (l.coordinator_id, l.vice_coordinator_id)
          or exists (
            select 1
            from public.umbrella_projects up
            join public.memberships m on m.project_id = up.id
            where up.lab_id = l.id
              and m.user_id = p_owner
              and m.status = 'ACTIVE'::public.membership_status
          )
        )
      )
    );
$$;

revoke all on function public.can_view_profile_media(uuid) from public, anon;
grant execute on function public.can_view_profile_media(uuid) to authenticated;

create or replace function public.storage_profile_owner_id(p_name text)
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
  if v_folders is null or array_length(v_folders, 1) <> 1 then
    return null;
  end if;
  return v_folders[1]::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

revoke all on function public.storage_profile_owner_id(text) from public, anon;
grant execute on function public.storage_profile_owner_id(text) to authenticated;

-- ============================================================================
-- A1. Matrícula e órgão de vínculo
-- ============================================================================
create table public.profile_private (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  matricula text,
  matricula_orgao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profile_private is
  'Dados do perfil visíveis só ao dono e à coordenação/vice do laboratório (Fase 2A, A1).';

create or replace function public.enforce_profile_private_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.profile_id is distinct from old.profile_id then
    raise exception 'Não é permitido alterar o dono destes dados.';
  end if;

  new.matricula := nullif(btrim(coalesce(new.matricula, '')), '');
  if new.matricula is not null and new.matricula !~ '^[A-Za-z0-9./-]{3,30}$' then
    raise exception 'A matrícula deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou barra.';
  end if;

  new.matricula_orgao := nullif(regexp_replace(btrim(coalesce(new.matricula_orgao, '')), '\s+', ' ', 'g'), '');
  if new.matricula_orgao is not null
     and (char_length(new.matricula_orgao) not between 2 and 120
          or new.matricula_orgao ~ '[[:cntrl:]]') then
    raise exception 'O órgão de vínculo deve ter de 2 a 120 caracteres.';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.enforce_profile_private_rules() from public, anon, authenticated;

create trigger trg_profile_private_rules
  before insert or update on public.profile_private
  for each row execute function public.enforce_profile_private_rules();

alter table public.profile_private enable row level security;
revoke all on public.profile_private from public, anon;
grant select, insert, update, delete on public.profile_private to authenticated;

create policy profile_private_select on public.profile_private
  for select to authenticated
  using (profile_id = (select auth.uid()) or public.coordinates_member(profile_id));

create policy profile_private_insert on public.profile_private
  for insert to authenticated
  with check (profile_id = (select auth.uid()));

create policy profile_private_update on public.profile_private
  for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

create policy profile_private_delete on public.profile_private
  for delete to authenticated
  using (profile_id = (select auth.uid()));

-- ============================================================================
-- A2. Foto de perfil
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', false, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

alter table public.profiles
  add column avatar_updated_at timestamptz;

comment on column public.profiles.lattes_url is
  'OBSOLETA desde a Fase 2A: use profile_curricula (kind = LATTES). Mantida até o próximo bloco.';

-- Mesma regra de 20261204000002 (B), mais: avatar_updated_at só muda por set_my_avatar().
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

  if current_user in ('authenticated', 'anon')
     and new.avatar_updated_at is distinct from old.avatar_updated_at then
    raise exception 'A foto do perfil só pode ser trocada pela ação de enviar foto.';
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

create or replace function public.set_my_avatar(p_present boolean)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_when timestamptz;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para trocar a foto.' using errcode = '42501';
  end if;

  if p_present then
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'avatares' and o.name = v_user::text || '/avatar.webp'
    ) then
      raise exception 'A foto não foi encontrada. Envie a imagem de novo.';
    end if;
    v_when := pg_catalog.now();
  else
    v_when := null;
  end if;

  update public.profiles set avatar_updated_at = v_when where id = v_user;
  return v_when;
end;
$$;

revoke all on function public.set_my_avatar(boolean) from public, anon;
grant execute on function public.set_my_avatar(boolean) to authenticated;

create policy avatares_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatares'
    and public.can_view_profile_media(public.storage_profile_owner_id(name))
  );

create policy avatares_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatares'
    and name = (select auth.uid())::text || '/avatar.webp'
  );

create policy avatares_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatares'
    and name = (select auth.uid())::text || '/avatar.webp'
  )
  with check (
    bucket_id = 'avatares'
    and name = (select auth.uid())::text || '/avatar.webp'
  );

create policy avatares_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatares'
    and name = (select auth.uid())::text || '/avatar.webp'
  );

-- ============================================================================
-- A3. Currículos (links e PDF)
-- ============================================================================
create type public.curriculum_kind as enum (
  'LATTES',
  'ORCID',
  'VITAE',
  'GOOGLE_SCHOLAR',
  'RESEARCHGATE',
  'OTHER'
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curriculos', 'curriculos', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

create table public.profile_curricula (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind public.curriculum_kind not null,
  url text,
  file_path text,
  label text,
  created_at timestamptz not null default now(),
  constraint profile_curricula_url_or_file_chk check (url is not null or file_path is not null),
  constraint profile_curricula_label_len_chk check (label is null or char_length(label) <= 80)
);

create index idx_profile_curricula_profile on public.profile_curricula (profile_id, created_at);
create unique index uq_profile_curricula_link_por_tipo
  on public.profile_curricula (profile_id, kind)
  where url is not null and kind in ('LATTES', 'ORCID');

-- Dígito verificador do ORCID (ISO 7064 11,2).
create or replace function public.orcid_checksum_ok(p_id text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text := replace(coalesce(p_id, ''), '-', '');
  v_total int := 0;
  v_result int;
  i int;
begin
  if v_digits !~ '^[0-9]{15}[0-9X]$' then
    return false;
  end if;
  for i in 1..15 loop
    v_total := (v_total + substr(v_digits, i, 1)::int) * 2;
  end loop;
  v_result := (12 - (v_total % 11)) % 11;
  return substr(v_digits, 16, 1) = case when v_result = 10 then 'X' else v_result::text end;
end;
$$;

revoke all on function public.orcid_checksum_ok(text) from public, anon;
grant execute on function public.orcid_checksum_ok(text) to authenticated;

create or replace function public.enforce_profile_curricula_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_orcid text;
begin
  if tg_op = 'UPDATE'
     and (new.profile_id is distinct from old.profile_id
          or new.id is distinct from old.id
          or new.file_path is distinct from old.file_path) then
    raise exception 'Não é permitido trocar o dono ou o arquivo de um currículo; remova e adicione de novo.';
  end if;

  new.url := nullif(btrim(coalesce(new.url, '')), '');
  new.file_path := nullif(btrim(coalesce(new.file_path, '')), '');
  new.label := nullif(btrim(coalesce(new.label, '')), '');

  if new.url is null and new.file_path is null then
    raise exception 'Informe um link ou envie um PDF.';
  end if;

  if new.url is not null then
    if char_length(new.url) > 500 then
      raise exception 'O link pode ter no máximo 500 caracteres.';
    end if;
    if new.kind = 'LATTES' then
      if new.url !~ '^https?://lattes\.cnpq\.br/\S+$' then
        raise exception 'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.';
      end if;
    elsif new.kind = 'ORCID' then
      v_orcid := substring(new.url from '^(?:https?://(?:www\.)?orcid\.org/)?([0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9Xx])/?$');
      if v_orcid is null then
        raise exception 'O ORCID deve ter o formato 0000-0000-0000-000X.';
      end if;
      v_orcid := upper(v_orcid);
      if not public.orcid_checksum_ok(v_orcid) then
        raise exception 'O ORCID informado não confere com o dígito verificador. Confira os números.';
      end if;
      new.url := 'https://orcid.org/' || v_orcid;
    elsif new.url !~ '^https://\S+$' then
      raise exception 'O link deve começar com https://.';
    end if;
  end if;

  if tg_op = 'INSERT' and new.file_path is not null then
    if new.file_path <> new.profile_id::text || '/' || new.id::text || '.pdf' then
      raise exception 'Caminho do PDF fora do permitido para este currículo.';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'curriculos' and o.name = new.file_path
    ) then
      raise exception 'O PDF não foi encontrado. Envie o arquivo de novo.';
    end if;
  end if;

  if tg_op = 'INSERT'
     and (select count(*) from public.profile_curricula c where c.profile_id = new.profile_id) >= 10 then
    raise exception 'Você pode ter no máximo 10 currículos no perfil.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_profile_curricula_rules() from public, anon, authenticated;

create trigger trg_profile_curricula_rules
  before insert or update on public.profile_curricula
  for each row execute function public.enforce_profile_curricula_rules();

alter table public.profile_curricula enable row level security;
revoke all on public.profile_curricula from public, anon;
grant select, insert, update, delete on public.profile_curricula to authenticated;

create policy profile_curricula_select on public.profile_curricula
  for select to authenticated
  using (public.can_view_profile_media(profile_id));

create policy profile_curricula_insert on public.profile_curricula
  for insert to authenticated
  with check (profile_id = (select auth.uid()));

create policy profile_curricula_update on public.profile_curricula
  for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

create policy profile_curricula_delete on public.profile_curricula
  for delete to authenticated
  using (profile_id = (select auth.uid()));

create policy curriculos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'curriculos'
    and public.can_view_profile_media(public.storage_profile_owner_id(name))
  );

create policy curriculos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'curriculos'
    and public.storage_profile_owner_id(name) = (select auth.uid())
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
  );

create policy curriculos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'curriculos'
    and public.storage_profile_owner_id(name) = (select auth.uid())
  );

-- Migração do Lattes: links válidos viram LATTES; links https fora do padrão viram OTHER;
-- o resto continua só na coluna antiga (mantida), sem perda. Idempotente: não duplica.
create or replace function public._migrar_lattes_para_curriculos()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_lattes int;
  v_outros int;
begin
  insert into public.profile_curricula (profile_id, kind, url)
  select p.id, 'LATTES'::public.curriculum_kind, p.lattes_url
  from public.profiles p
  where p.lattes_url ~ '^https?://lattes\.cnpq\.br/\S+$'
    and char_length(p.lattes_url) <= 500
    and not exists (
      select 1 from public.profile_curricula c
      where c.profile_id = p.id and c.kind = 'LATTES'::public.curriculum_kind and c.url is not null
    );
  get diagnostics v_lattes = row_count;

  insert into public.profile_curricula (profile_id, kind, url, label)
  select p.id, 'OTHER'::public.curriculum_kind, p.lattes_url, 'Link antigo do Lattes'
  from public.profiles p
  where p.lattes_url is not null
    and p.lattes_url !~ '^https?://lattes\.cnpq\.br/\S+$'
    and p.lattes_url ~ '^https://\S+$'
    and char_length(p.lattes_url) <= 500
    and not exists (
      select 1 from public.profile_curricula c
      where c.profile_id = p.id and c.url = p.lattes_url
    );
  get diagnostics v_outros = row_count;

  return v_lattes + v_outros;
end;
$$;

revoke all on function public._migrar_lattes_para_curriculos() from public, anon, authenticated;

select public._migrar_lattes_para_curriculos();

-- ============================================================================
-- A5. Termos de uso e privacidade: versão 2027-01 (dados opcionais do perfil e 2FA)
-- ============================================================================
-- Quem aceitou 2026-12 volta à tela de aceite no próximo acesso (decisão do usuário, 06/12/2026).
create or replace function public.current_terms_version()
returns text
language sql
immutable
set search_path = ''
as $$
  select '2027-01'::text;
$$;
