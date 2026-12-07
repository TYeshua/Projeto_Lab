-- Fase 2A — IA-3b: a autorização dada com a verificação em duas etapas vale para o assistente.
--
-- O servidor OAuth do Supabase entrega ao assistente um token `aal1`, mesmo quando a pessoa
-- autorizou com a sessão em `aal2` (teste real com o Claude, 07/12/2026). Como a gestão só
-- age com `aal2` (Bloco A da 2A), a coordenação não conseguia nada pelo assistente.
--
-- Decisão do responsável ("confiar na autorização"):
--  1. A tela /oauth/consentir, numa sessão DIRETA do app em `aal2`, registra o consentimento
--     (ai_register_consent) logo antes de aprovar.
--  2. A função mcp, a cada requisição, chama ai_bind_session: a PRIMEIRA sessão OAuth do
--     mesmo assistente (client_id) nos 10 minutos seguintes fica vinculada àquele registro.
--     Cada registro vincula uma única sessão.
--  3. session_aal() passa a responder `aal2` para essa sessão OAuth por até 30 dias.
-- Quem tem só a senha não cria o registro (exige `aal2` numa sessão direta) e, sem ele, não há
-- o que vincular. Revogar o assistente no perfil encerra a sessão OAuth.

create table public.ai_trusted_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_id text not null,
  approved_at timestamptz not null default now(),
  session_id text,
  bound_at timestamptz,
  trusted_until timestamptz not null default now() + interval '30 days',
  constraint ai_trusted_consents_client_chk check (char_length(client_id) between 1 and 200)
);
create unique index ai_trusted_consents_session_uq on public.ai_trusted_consents (session_id)
  where session_id is not null;
create index idx_ai_trusted_consents_user_client on public.ai_trusted_consents (user_id, client_id);
alter table public.ai_trusted_consents enable row level security;
revoke all on public.ai_trusted_consents from public, anon, authenticated;

-- Nível de garantia da sessão. Para tokens do servidor OAuth (com client_id), vale `aal2`
-- quando a sessão foi vinculada a um consentimento dado em `aal2` e ainda dentro do prazo.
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
    else 'aal1'
  end;
$$;

revoke all on function public.session_aal() from public, anon;
grant execute on function public.session_aal() to authenticated;

-- Tela de consentimento: registra a autorização dada em `aal2`. Sem `aal2`, não registra nada
-- (quem não tem a verificação em duas etapas não precisa disso).
create or replace function public.ai_register_consent(p_client_id text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  if (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'O consentimento só é registrado pela tela do app.' using errcode = '42501';
  end if;
  if coalesce((select auth.jwt()) ->> 'aal', 'aal1') <> 'aal2' then
    return false;
  end if;
  if p_client_id is null or char_length(p_client_id) not between 1 and 200 then
    raise exception 'Assistente inválido.';
  end if;
  delete from public.ai_trusted_consents
   where user_id = v_user and session_id is null
     and approved_at < pg_catalog.now() - interval '10 minutes';
  insert into public.ai_trusted_consents (user_id, client_id) values (v_user, p_client_id);
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('mcp', v_user, 'AI_CONSENT_AAL2', v_user, jsonb_build_object('client_id', p_client_id));
  return true;
end;
$$;

-- Função mcp: vincula a sessão OAuth atual ao consentimento recente do mesmo assistente.
create or replace function public.ai_bind_session()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_client text := (select auth.jwt()) ->> 'client_id';
  v_sessao text := (select auth.jwt()) ->> 'session_id';
  v_id uuid;
begin
  if v_user is null or v_client is null or v_sessao is null then
    return false;
  end if;
  if exists (
    select 1 from public.ai_trusted_consents c
    where c.session_id = v_sessao and c.user_id = v_user and c.client_id = v_client
  ) then
    return true;
  end if;
  select c.id into v_id
    from public.ai_trusted_consents c
   where c.user_id = v_user and c.client_id = v_client and c.session_id is null
     and c.approved_at > pg_catalog.now() - interval '10 minutes'
   order by c.approved_at desc
   limit 1
   for update skip locked;
  if v_id is null then
    return false;
  end if;
  begin
    update public.ai_trusted_consents
       set session_id = v_sessao, bound_at = pg_catalog.now()
     where id = v_id;
  exception when unique_violation then
    -- Outra requisição da mesma sessão vinculou primeiro.
    null;
  end;
  return true;
end;
$$;

revoke all on function public.ai_register_consent(text) from public, anon;
revoke all on function public.ai_bind_session() from public, anon;
grant execute on function public.ai_register_consent(text) to authenticated;
grant execute on function public.ai_bind_session() to authenticated;
