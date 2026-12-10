-- Fase 2B — H0: aparelho confiável ("Não pedir o código neste aparelho por 30 dias").
--
-- Ao confirmar o código do aplicativo na tela de verificação, o app gera um segredo de 32 bytes,
-- guarda no aparelho e registra aqui só o hash (register_trusted_device). Num novo login com
-- senha ou Google nesse aparelho, a sessão nasce aal1; o app chama trust_session_from_device com
-- o segredo, e o session_id do token passa a valer aal2 em session_aal() (o mesmo padrão de
-- ai_trusted_consents). Só sessões DIRETAS do app (sem client_id): o assistente de IA nunca usa
-- aparelho confiável.
--
-- Ações sensíveis da própria 2FA continuam pedindo o código digitado (JWT aal2): gerar códigos
-- de recuperação, registrar um aparelho e autorizar um assistente. Remover o 2FA, trocar a senha
-- ou usar um código de recuperação apaga todos os aparelhos confiáveis da pessoa.

create table public.trusted_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_hash text not null unique,
  label text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  trusted_until timestamptz not null default now() + interval '30 days',
  constraint trusted_devices_hash_chk check (device_hash ~ '^[0-9a-f]{64}$'),
  constraint trusted_devices_label_chk check (char_length(label) between 1 and 120)
);
create index idx_trusted_devices_user on public.trusted_devices (user_id);
alter table public.trusted_devices enable row level security;
revoke all on public.trusted_devices from public, anon, authenticated;

-- Sessões (session_id do token) que um aparelho confiável elevou. Cai junto com o aparelho.
create table public.trusted_sessions (
  session_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid not null references public.trusted_devices(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint trusted_sessions_session_chk check (char_length(session_id) between 1 and 200)
);
create index idx_trusted_sessions_device on public.trusted_sessions (device_id);
create index idx_trusted_sessions_user on public.trusted_sessions (user_id);
alter table public.trusted_sessions enable row level security;
revoke all on public.trusted_sessions from public, anon, authenticated;

-- Hash do segredo do aparelho, preso à pessoa (o mesmo segredo não serve para outra conta).
create or replace function public._trusted_device_hash(p_user uuid, p_secret text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.encode(
    extensions.digest(p_user::text || ':' || coalesce(p_secret, ''), 'sha256'), 'hex');
$$;
revoke all on function public._trusted_device_hash(uuid, text) from public, anon, authenticated;

-- Nível de garantia da sessão (redefinida uma vez aqui; casos cobertos em 039_h0).
--  1. Token com aal2 (código digitado nesta sessão).
--  2. Token do servidor OAuth (client_id) vinculado a um consentimento dado em aal2 (IA-3b).
--  3. Sessão DIRETA do app (sem client_id) elevada por um aparelho confiável dentro do prazo.
create or replace function public.session_aal()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2' then 'aal2'
    when (select auth.jwt()) ->> 'client_id' is not null
      and (select auth.jwt()) ->> 'session_id' is not null
      and exists (
        select 1 from public.ai_trusted_consents c
        where c.session_id = (select auth.jwt()) ->> 'session_id'
          and c.user_id = (select auth.uid())
          and c.client_id = (select auth.jwt()) ->> 'client_id'
          and c.trusted_until > pg_catalog.now()
      ) then 'aal2'
    when (select auth.jwt()) ->> 'client_id' is null
      and (select auth.jwt()) ->> 'session_id' is not null
      and exists (
        select 1
        from public.trusted_sessions s
        join public.trusted_devices d on d.id = s.device_id
        where s.session_id = (select auth.jwt()) ->> 'session_id'
          and s.user_id = (select auth.uid())
          and d.user_id = (select auth.uid())
          and d.trusted_until > pg_catalog.now()
      ) then 'aal2'
    else 'aal1'
  end;
$$;

revoke all on function public.session_aal() from public, anon;
grant execute on function public.session_aal() to authenticated;

-- Apaga todos os aparelhos confiáveis da pessoa (e as sessões elevadas por eles).
create or replace function public._revoke_trusted_devices(p_user uuid, p_motivo text)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_qtd int;
begin
  delete from public.trusted_devices where user_id = p_user;
  get diagnostics v_qtd = row_count;
  if v_qtd > 0 then
    insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
    values ('trusted_devices', null, 'APARELHOS_CONFIAVEIS_REMOVIDOS', p_user,
            jsonb_build_object('quantidade', v_qtd, 'motivo', p_motivo));
  end if;
  return v_qtd;
end;
$$;
revoke all on function public._revoke_trusted_devices(uuid, text) from public, anon, authenticated;

-- Tela de verificação, logo depois do código: registra este aparelho por 30 dias. Exige o código
-- digitado NESTA sessão (token aal2), numa sessão direta do app.
create or replace function public.register_trusted_device(p_secret text, p_label text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_sessao text := (select auth.jwt()) ->> 'session_id';
  v_label text := left(btrim(coalesce(p_label, '')), 120);
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  if (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'O aparelho só é registrado pela tela do app.' using errcode = '42501';
  end if;
  if coalesce((select auth.jwt()) ->> 'aal', 'aal1') <> 'aal2'
     or not public.has_verified_mfa(v_user) then
    raise exception 'Confirme o código do aplicativo antes de confiar neste aparelho.'
      using errcode = '42501';
  end if;
  if p_secret is null or char_length(p_secret) not between 40 and 200 then
    raise exception 'Segredo do aparelho inválido.';
  end if;
  if v_label = '' then
    v_label := 'Aparelho';
  end if;

  -- Vencidos saem; acima de 20 aparelhos, sai o usado há mais tempo.
  delete from public.trusted_devices
   where user_id = v_user and trusted_until <= pg_catalog.now();
  delete from public.trusted_devices
   where id in (
     select d.id from public.trusted_devices d
     where d.user_id = v_user
     order by d.last_used_at desc
     offset 19
   );

  insert into public.trusted_devices (user_id, device_hash, label)
  values (v_user, public._trusted_device_hash(v_user, p_secret), v_label)
  on conflict (device_hash) do update
    set label = excluded.label,
        last_used_at = pg_catalog.now(),
        trusted_until = pg_catalog.now() + interval '30 days'
  returning id into v_id;

  if v_sessao is not null then
    insert into public.trusted_sessions (session_id, user_id, device_id)
    values (v_sessao, v_user, v_id)
    on conflict (session_id) do nothing;
  end if;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('trusted_devices', v_id, 'APARELHO_CONFIAVEL_ADICIONADO', v_user,
          jsonb_build_object('rotulo', v_label));
  return v_id;
end;
$$;

-- Novo login nesse aparelho (senha ou Google): confere o segredo e eleva a sessão atual.
-- Devolve false (sem exceção) para segredo errado, vencido, removido ou de outra pessoa.
create or replace function public.trust_session_from_device(p_secret text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_sessao text := (select auth.jwt()) ->> 'session_id';
  v_id uuid;
  v_nova boolean;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  -- O assistente de IA (token OAuth) nunca usa aparelho confiável.
  if (select auth.jwt()) ->> 'client_id' is not null or v_sessao is null then
    return false;
  end if;
  if p_secret is null or char_length(p_secret) not between 40 and 200
     or not public.has_verified_mfa(v_user) then
    return false;
  end if;

  select d.id into v_id
    from public.trusted_devices d
   where d.device_hash = public._trusted_device_hash(v_user, p_secret)
     and d.user_id = v_user
     and d.trusted_until > pg_catalog.now();
  if v_id is null then
    return false;
  end if;

  if exists (
    select 1 from public.trusted_sessions s
    where s.session_id = v_sessao and s.user_id <> v_user
  ) then
    return false;
  end if;

  insert into public.trusted_sessions (session_id, user_id, device_id)
  values (v_sessao, v_user, v_id)
  on conflict (session_id) do update set device_id = excluded.device_id
  returning (xmax = 0) into v_nova;

  update public.trusted_devices set last_used_at = pg_catalog.now() where id = v_id;

  if v_nova then
    insert into public.audit_log (table_name, record_id, action, actor_id)
    values ('trusted_devices', v_id, 'SESSAO_CONFIADA_PELO_APARELHO', v_user);
  end if;
  return true;
end;
$$;

-- "Segurança": aparelhos confiáveis da pessoa, com o deste aparelho marcado.
create or replace function public.list_my_trusted_devices()
returns table (
  id uuid,
  label text,
  created_at timestamptz,
  last_used_at timestamptz,
  trusted_until timestamptz,
  this_device boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  return query
    select d.id, d.label, d.created_at, d.last_used_at, d.trusted_until,
           exists (
             select 1 from public.trusted_sessions s
             where s.device_id = d.id and s.session_id = (select auth.jwt()) ->> 'session_id'
           )
      from public.trusted_devices d
     where d.user_id = v_user and d.trusted_until > pg_catalog.now()
     order by d.last_used_at desc;
end;
$$;

create or replace function public.remove_trusted_device(p_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_label text;
begin
  if v_user is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  delete from public.trusted_devices
   where id = p_id and user_id = v_user
  returning label into v_label;
  if v_label is null then
    return false;
  end if;
  insert into public.audit_log (table_name, record_id, action, actor_id, old_data)
  values ('trusted_devices', p_id, 'APARELHO_CONFIAVEL_REMOVIDO', v_user,
          jsonb_build_object('rotulo', v_label));
  return true;
end;
$$;

create or replace function public.remove_all_trusted_devices()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  return public._revoke_trusted_devices(v_user, 'PEDIDO_DA_PESSOA');
end;
$$;

revoke all on function public.register_trusted_device(text, text) from public, anon;
revoke all on function public.trust_session_from_device(text) from public, anon;
revoke all on function public.list_my_trusted_devices() from public, anon;
revoke all on function public.remove_trusted_device(uuid) from public, anon;
revoke all on function public.remove_all_trusted_devices() from public, anon;
grant execute on function public.register_trusted_device(text, text) to authenticated;
grant execute on function public.trust_session_from_device(text) to authenticated;
grant execute on function public.list_my_trusted_devices() to authenticated;
grant execute on function public.remove_trusted_device(uuid) to authenticated;
grant execute on function public.remove_all_trusted_devices() to authenticated;

-- Ativação e remoção de fator vão para audit_log (2A). Sem fator verificado, somem também os
-- códigos de recuperação e, agora, os aparelhos confiáveis (cobre "Desativar", "Trocar de
-- aplicativo" e o uso de um código de recuperação, que apaga os fatores). Nunca lança exceção.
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
      perform public._revoke_trusted_devices(old.user_id, 'MFA_REMOVIDO');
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

-- Trocar a senha (pelo perfil ou pela recuperação) apaga os aparelhos confiáveis.
create or replace function public.revoke_trusted_devices_on_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    perform public._revoke_trusted_devices(new.id, 'SENHA_TROCADA');
  end if;
  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.revoke_trusted_devices_on_password_change() from public, anon, authenticated;

create trigger trg_trusted_devices_password
  after update of encrypted_password on auth.users
  for each row execute function public.revoke_trusted_devices_on_password_change();

-- Códigos de recuperação novos exigem o código digitado nesta sessão (não basta o aparelho
-- confiável): com eles, alguém com o aparelho e a senha manteria o acesso depois de removido.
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
  if coalesce((select auth.jwt()) ->> 'aal', 'aal1') <> 'aal2'
     or not public.has_verified_mfa(v_user) then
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

-- Situação de 2FA: ganha code_verified (código digitado nesta sessão) e trusted_device (sessão
-- elevada por aparelho confiável), para a interface pedir o código nas ações que o exigem.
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
  v_codigo boolean := coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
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
    'code_verified', v_codigo,
    'trusted_device', v_aal = 'aal2' and not v_codigo
      and (select auth.jwt()) ->> 'client_id' is null,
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

-- H0.3: quem entra pela primeira vez com o Google traz o nome (`full_name` ou `name`). Nível
-- acadêmico e aceite do termo continuam pedidos no primeiro acesso (1C A1 e B4): o Google não
-- manda esses campos, então eles ficam nulos aqui.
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
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data->>'name'), ''),
      new.email,
      'Usuário'
    ), 200),
    v_level,
    v_terms,
    v_terms_at
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
