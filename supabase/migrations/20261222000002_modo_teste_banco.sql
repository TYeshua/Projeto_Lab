-- Modo teste — T1 (banco). Um laboratório de teste por pessoa, com a Coordenação de teste e a
-- Bolsista de teste (contas sintéticas, reais no banco) e quatro pessoas fictícias. A função
-- modo-teste (T2) cria as contas no Auth e chama as funções internas daqui; a tela vem no T3.
--
-- Ajustes do responsável (docs/prompts/PROMPT-MODO-TESTE.md): uso pequeno; a entrada pede uma
-- senha que fica só no secret da função; as contas de teste podem ir para outros laboratórios
-- (sem barreira); sem limites de convite.
--
--  - sandboxes (sem acesso direto; my_sandbox() para a dona e para as personas).
--  - laboratories.is_sandbox e profiles.is_synthetic, protegidas: só o servidor marca.
--  - session_aal(): conta sintética, em sessão direta do app, vale aal2 (o token de assistente de
--    IA segue a regra de antes). my_mfa_status(): a segunda etapa não é obrigatória para ela.
--  - E-mail: aviso para a Coordenação ou a Bolsista de teste vai para a dona do teste, com
--    "[Teste · como …]"; pessoas fictícias não recebem; aviso de laboratório de teste para conta
--    real leva "[Teste]". Nada sai durante o preenchimento.
--  - Painel da plataforma: sem laboratórios e contas de teste, só com a contagem de testes ativos.
--  - _sandbox_seed: dados com cerca de 90 dias de história, relativos ao dia da criação.
--  - Limpeza em duas etapas (lista de arquivos e apagar no banco), sem deixar conteúdo no
--    audit_log: só as contagens.

-- ============================================================================
-- 1. Marcações e tabela
-- ============================================================================
alter table public.laboratories add column is_sandbox boolean not null default false;
alter table public.profiles add column is_synthetic boolean not null default false;

comment on column public.laboratories.is_sandbox is 'Modo teste: laboratório de teste (apagado no prazo).';
comment on column public.profiles.is_synthetic is 'Modo teste: conta sintética (persona ou pessoa fictícia).';

create table public.sandboxes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  lab_id uuid references public.laboratories(id) on delete set null,
  coord_user_id uuid,
  researcher_user_id uuid,
  extra_user_ids uuid[] not null default '{}',
  timezone text not null default 'America/Belem',
  retention_days int not null default 7,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  warned_at timestamptz,
  deleted_at timestamptz,
  status text not null default 'CRIANDO',
  constraint sandboxes_retention_chk check (retention_days in (3, 7, 15, 30)),
  constraint sandboxes_status_chk check (status in ('CRIANDO', 'ATIVO', 'APAGANDO', 'APAGADO')),
  constraint sandboxes_prazo_chk check (expires_at <= created_at + interval '60 days')
);
create unique index sandboxes_um_por_pessoa on public.sandboxes (owner_id)
  where status in ('CRIANDO', 'ATIVO', 'APAGANDO');
create index idx_sandboxes_vencimento on public.sandboxes (expires_at) where status = 'ATIVO';
alter table public.sandboxes enable row level security;
revoke all on public.sandboxes from public, anon, authenticated;

-- As marcações só mudam pelo servidor (senão alguém se marcaria como sintético e escaparia da 2FA).
create or replace function public._proteger_marca_sintetica()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and new.is_synthetic is distinct from old.is_synthetic then
    raise exception 'Esta marcação só muda pelo Modo teste.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public._proteger_marca_sintetica() from public, anon, authenticated;

create or replace function public._proteger_marca_de_laboratorio_de_teste()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and new.is_sandbox is distinct from old.is_sandbox then
    raise exception 'Esta marcação só muda pelo Modo teste.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public._proteger_marca_de_laboratorio_de_teste() from public, anon, authenticated;

create trigger trg_profiles_marca_de_teste
  before update on public.profiles
  for each row execute function public._proteger_marca_sintetica();
create trigger trg_laboratories_marca_de_teste
  before update on public.laboratories
  for each row execute function public._proteger_marca_de_laboratorio_de_teste();

-- Persona da conta: 'coordenacao', 'bolsista' ou null.
create or replace function public._persona_de_teste(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.coord_user_id = p_user then 'coordenacao'
    when s.researcher_user_id = p_user then 'bolsista'
  end
  from public.sandboxes s
  where p_user in (s.coord_user_id, s.researcher_user_id) and s.status in ('CRIANDO', 'ATIVO', 'APAGANDO')
  limit 1;
$$;
revoke all on function public._persona_de_teste(uuid) from public, anon, authenticated;

-- ============================================================================
-- 2. Segunda etapa
-- ============================================================================
-- Casos de aal2:
--  1. Token com aal2 (código digitado nesta sessão).
--  2. Token do servidor OAuth (client_id) vinculado a um consentimento dado em aal2 (IA-3b).
--  3. Sessão DIRETA do app (sem client_id) elevada por um aparelho confiável dentro do prazo (H0).
--  4. Sessão DIRETA do app de uma conta sintética do Modo teste (só se chega a ela pela sessão
--     real da dona do teste e pela senha do Modo teste).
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
    when (select auth.jwt()) ->> 'client_id' is null
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.is_synthetic
      ) then 'aal2'
    else 'aal1'
  end;
$$;

-- Situação de 2FA: para a conta sintética, a segunda etapa não é obrigatória.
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
  v_sintetica boolean;
begin
  if v_user is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;

  v_sintetica := exists (select 1 from public.profiles p where p.id = v_user and p.is_synthetic);
  v_coord := not v_sintetica and exists (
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
    'trusted_device', v_aal = 'aal2' and not v_codigo and not v_sintetica
      and (select auth.jwt()) ->> 'client_id' is null,
    'has_verified_factor', public.has_verified_mfa(v_user),
    'required', v_coord or v_admin,
    'reasons', to_jsonb(v_motivos),
    'grace_until', case when v_admin and not v_coord then v_grace end,
    'blocked', v_obrigatorio_agora and v_aal <> 'aal2',
    'recovery_codes_left', (
      select count(*)::int from public.mfa_recovery_codes c
      where c.user_id = v_user and c.used_at is null
    ),
    'synthetic', v_sintetica
  );
end;
$$;

-- ============================================================================
-- 3. Auditoria: o preenchimento e a limpeza do teste não deixam conteúdo no histórico
-- ============================================================================
create or replace function public.record_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Modo teste: preencher e apagar não registram o conteúdo (a limpeza grava só as contagens).
  if coalesce(current_setting('lab.modo_teste', true), '') in ('semeando', 'apagando') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  insert into public.audit_log (
    table_name,
    record_id,
    action,
    actor_id,
    old_data,
    new_data
  ) values (
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    tg_op,
    (select auth.uid()),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- plan_versions continua imutável para todos, inclusive o dono do banco. Única exceção: a
-- limpeza do Modo teste apagando as versões de um plano de laboratório de teste.
create or replace function public.prevent_plan_versions_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and coalesce(current_setting('lab.modo_teste', true), '') = 'apagando'
     and exists (
       select 1
       from public.work_plans wp
       join public.umbrella_projects up on up.id = wp.project_id
       join public.laboratories l on l.id = up.lab_id
       where wp.id = old.plan_id and l.is_sandbox
     ) then
    return old;
  end if;
  raise exception 'plan_versions é imutável';
end;
$$;

-- ============================================================================
-- 4. E-mail
-- ============================================================================
create or replace function public._email_enfileirar_aviso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_mode public.email_mode;
  v_grupo text := new.kind::text || ':' || new.ref_table || ':' || new.ref_id;
  v_id bigint;
begin
  -- Modo teste: nada sai enquanto o laboratório de teste é preenchido ou apagado, e as pessoas
  -- fictícias (sintéticas que não são a Coordenação nem a Bolsista de teste) não recebem e-mail.
  if coalesce(current_setting('lab.modo_teste', true), '') in ('semeando', 'apagando') then
    return null;
  end if;
  if exists (select 1 from public.profiles p where p.id = new.user_id and p.is_synthetic)
     and public._persona_de_teste(new.user_id) is null then
    return null;
  end if;

  select u.email into v_email from auth.users u where u.id = new.user_id;
  if v_email is null or public._email_de_robo(v_email) then
    return null;
  end if;
  select p.mode into v_mode from public.email_preferences p
   where p.user_id = new.user_id and p.kind = new.kind;
  v_mode := coalesce(v_mode, public._email_mode_padrao(new.kind::text));
  if v_mode = 'SO_NO_APP'::public.email_mode then
    return null;
  end if;

  if v_mode = 'NA_HORA'::public.email_mode then
    update public.email_outbox o
       set merged_count = o.merged_count + 1,
           subject = left(new.title, 200),
           body_text = left(coalesce(nullif(new.body, ''), new.title), 4000),
           notification_id = new.id
     where o.id = (
       select x.id from public.email_outbox x
       where x.user_id = new.user_id and x.group_key = v_grupo and x.status = 'PENDENTE'
         and x.attempts = 0 and x.created_at > pg_catalog.now() - interval '10 minutes'
       order by x.id desc limit 1
     )
    returning o.id into v_id;
    if v_id is not null then
      return null;
    end if;
  end if;

  insert into public.email_outbox (user_id, notification_id, kind, mode, subject, body_text, link, group_key)
  values (new.user_id, new.id, new.kind::text, v_mode, left(new.title, 200),
          left(coalesce(nullif(new.body, ''), new.title), 4000),
          public._email_link(new.ref_table, new.ref_id), v_grupo);

  if v_mode = 'NA_HORA'::public.email_mode then
    perform public._email_cutucar();
  end if;
  return null;
exception when others then
  return null;
end;
$$;

-- Reserva: e-mail da Coordenação ou da Bolsista de teste vai para a dona do teste; aviso de
-- laboratório de teste leva "[Teste]" e a linha de ambiente de teste.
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
    select l.name, l.logo_path, l.is_sandbox into lab_nome, lab_logo_path, v_teste
      from public.notifications n join public.laboratories l on l.id = n.lab_id
     where n.id = r.notification_id;

    -- Persona do Modo teste: o e-mail vai para a dona do teste.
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
      select p.full_name into v_dona_nome
        from public.sandboxes s join public.profiles p on p.id = s.owner_id
       where s.lab_id = (select n.lab_id from public.notifications n where n.id = r.notification_id)
          or r.user_id in (s.coord_user_id, s.researcher_user_id)
       limit 1;
      body_text := left('Este aviso vem de um ambiente de teste do lab-manager'
        || coalesce(', de ' || v_dona_nome, '') || '.' || E'\n\n' || body_text, 4000);
    end if;
    return next;
  end loop;
end;
$$;
revoke all on function public.email_claim(integer, integer) from public, anon, authenticated;
grant execute on function public.email_claim(integer, integer) to service_role;

-- ============================================================================
-- 5. Painel da plataforma: sem laboratórios e contas de teste, com a contagem de testes ativos
-- ============================================================================
alter function public.platform_overview() rename to _platform_overview_completo;
revoke all on function public._platform_overview_completo() from public, anon, authenticated;

create or replace function public.platform_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb := public._platform_overview_completo();
begin
  return jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          v,
          '{laboratorios}',
          coalesce((
            select jsonb_agg(x)
            from jsonb_array_elements(v -> 'laboratorios') x
            where not exists (
              select 1 from public.laboratories l
              where l.id = (x ->> 'id')::uuid and l.is_sandbox
            )
          ), '[]'::jsonb)
        ),
        '{totais,usuarios}',
        to_jsonb((select count(*) from public.profiles p where not p.is_synthetic))
      ),
      '{totais,laboratorios}',
      to_jsonb((select count(*) from public.laboratories l where not l.is_sandbox))
    ),
    '{totais,laboratorios_de_teste}',
    to_jsonb((select count(*) from public.sandboxes s where s.status = 'ATIVO'))
  );
end;
$$;
revoke all on function public.platform_overview() from public, anon;
grant execute on function public.platform_overview() to authenticated;

-- ============================================================================
-- 6. Leitura e prazo (para a dona e para as personas)
-- ============================================================================
create or replace function public.my_sandbox()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id,
    'status', s.status,
    'eu_sou', case
      when s.owner_id = (select auth.uid()) then 'dona'
      when s.coord_user_id = (select auth.uid()) then 'coordenacao'
      else 'bolsista'
    end,
    'lab_id', s.lab_id,
    'lab_nome', (select l.name from public.laboratories l where l.id = s.lab_id),
    'coordenacao', jsonb_build_object('id', s.coord_user_id,
      'nome', (select p.full_name from public.profiles p where p.id = s.coord_user_id)),
    'bolsista', jsonb_build_object('id', s.researcher_user_id,
      'nome', (select p.full_name from public.profiles p where p.id = s.researcher_user_id)),
    'dona_id', s.owner_id,
    'criado_em', s.created_at,
    'apaga_em', s.expires_at,
    'prazo_maximo', s.created_at + interval '60 days',
    'retencao_dias', s.retention_days
  )
  from public.sandboxes s
  where (select auth.jwt()) ->> 'client_id' is null
    and (select auth.uid()) in (s.owner_id, s.coord_user_id, s.researcher_user_id)
    and s.status in ('CRIANDO', 'ATIVO', 'APAGANDO')
  order by s.created_at desc
  limit 1;
$$;

-- A dona muda o prazo: conta a partir da criação, nunca antes de 1 hora e nunca além de 60 dias.
create or replace function public.set_sandbox_retention(p_days int)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_s public.sandboxes;
begin
  if p_days not in (3, 7, 15, 30) then
    raise exception 'Escolha 3, 7, 15 ou 30 dias.' using errcode = '22023';
  end if;
  select * into v_s from public.sandboxes
   where owner_id = (select auth.uid()) and status = 'ATIVO' for update;
  if v_s.id is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Você não tem um laboratório de teste ativo.' using errcode = '42501';
  end if;
  update public.sandboxes
     set retention_days = p_days,
         expires_at = least(greatest(created_at + make_interval(days => p_days),
                                     pg_catalog.now() + interval '1 hour'),
                            created_at + interval '60 days'),
         warned_at = null
   where id = v_s.id
  returning expires_at into v_s.expires_at;
  return v_s.expires_at;
end;
$$;

-- "Manter por mais 7 dias", até 60 dias desde a criação.
create or replace function public.extend_sandbox()
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_s public.sandboxes;
begin
  select * into v_s from public.sandboxes
   where owner_id = (select auth.uid()) and status = 'ATIVO' for update;
  if v_s.id is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Você não tem um laboratório de teste ativo.' using errcode = '42501';
  end if;
  if v_s.expires_at >= v_s.created_at + interval '60 days' then
    raise exception 'O laboratório de teste já está no prazo máximo de 60 dias.' using errcode = '22023';
  end if;
  update public.sandboxes
     set expires_at = least(greatest(expires_at, pg_catalog.now()) + interval '7 days',
                            created_at + interval '60 days'),
         warned_at = null
   where id = v_s.id
  returning expires_at into v_s.expires_at;
  return v_s.expires_at;
end;
$$;

revoke all on function public.my_sandbox() from public, anon;
revoke all on function public.set_sandbox_retention(int) from public, anon;
revoke all on function public.extend_sandbox() from public, anon;
grant execute on function public.my_sandbox() to authenticated;
grant execute on function public.set_sandbox_retention(int) to authenticated;
grant execute on function public.extend_sandbox() to authenticated;

-- ============================================================================
-- 7. Criar (chamado pela função modo-teste, com o service role)
-- ============================================================================
-- Passo 1: reserva o laboratório de teste da pessoa (um por vez).
create or replace function public._sandbox_begin(p_owner uuid, p_retention int, p_timezone text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_fuso text := coalesce(nullif(btrim(p_timezone), ''), 'America/Belem');
begin
  if not exists (select 1 from public.profiles p where p.id = p_owner and not p.is_synthetic) then
    raise exception 'Só uma conta real liga o Modo teste.' using errcode = '42501';
  end if;
  if p_retention not in (3, 7, 15, 30) then
    raise exception 'Escolha 3, 7, 15 ou 30 dias.' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_fuso) then
    v_fuso := 'America/Belem';
  end if;
  insert into public.sandboxes (owner_id, retention_days, expires_at, timezone)
  values (p_owner, p_retention, pg_catalog.now() + make_interval(days => p_retention), v_fuso)
  returning id into v_id;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('sandboxes', v_id, 'MODO_TESTE_CRIADO', p_owner, jsonb_build_object('dias', p_retention));
  return v_id;
exception when unique_violation then
  raise exception 'Você já tem um laboratório de teste.' using errcode = '23505';
end;
$$;

-- Passo 2: com as contas já criadas no Auth, preenche tudo. Devolve os caminhos das imagens de
-- evidência, que a função envia ao Storage.
create or replace function public._sandbox_seed(
  p_sandbox uuid,
  p_coord uuid,
  p_researcher uuid,
  p_extras uuid[]
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_s public.sandboxes;
  v_fuso text;
  v_hoje date;
  v_dona text;
  v_lab uuid;
  v_p1 uuid;
  v_p2 uuid;
  v_b2 uuid := p_extras[1];
  v_ori uuid := p_extras[2];
  v_col uuid := p_extras[3];
  v_egr uuid := p_extras[4];
  v_plano uuid;
  v_plano2 uuid;
  v_rascunho uuid;
  v_convite uuid;
  v_o1 uuid; v_o2 uuid; v_o3 uuid;
  v_e1 uuid; v_e2 uuid; v_e3 uuid;
  v_macro uuid; v_et1 uuid; v_et2 uuid; v_et3 uuid; v_sub uuid; v_pub uuid;
  v_a2 uuid;
  v_slot record;
  v_rel uuid;
  v_n int := 0;
  v_passados int;
  v_evidencias jsonb := '[]'::jsonb;
  v_caminho text;
  v_balde_proj uuid;
  v_balde_proj_and uuid;
  v_balde_lab uuid;
  v_tarefa uuid;
  v_dem uuid;
  v_ev uuid;
  v_conv uuid;
  v_msg uuid;
  v_prazo_atual record;
begin
  select * into v_s from public.sandboxes where id = p_sandbox for update;
  if v_s.id is null or v_s.status <> 'CRIANDO' then
    raise exception 'Laboratório de teste não encontrado para preencher.';
  end if;
  if array_length(p_extras, 1) is distinct from 4 then
    raise exception 'São quatro pessoas fictícias.';
  end if;

  perform set_config('lab.modo_teste', 'semeando', true);
  v_fuso := v_s.timezone;
  v_hoje := (pg_catalog.now() at time zone v_fuso)::date;
  select coalesce(nullif(btrim(p.full_name), ''), 'quem testa') into v_dona
    from public.profiles p where p.id = v_s.owner_id;

  -- Contas: nomes, nível, termos aceitos e a marcação de sintética.
  update public.profiles p
     set full_name = x.nome,
         academic_level = x.nivel::public.academic_level,
         is_synthetic = true,
         terms_version = public.current_terms_version(),
         terms_accepted_at = pg_catalog.now()
    from (values
      (p_coord, 'Coordenação de teste', 'DOUTORADO'),
      (p_researcher, 'Bolsista de teste', 'IC'),
      (v_b2, 'Rafael Moura', 'MESTRADO'),
      (v_ori, 'Dra. Luísa Campos', 'DOUTORADO'),
      (v_col, 'Tiago Nunes', 'OUTRO'),
      (v_egr, 'Beatriz Lima', 'IC')
    ) as x(id, nome, nivel)
   where p.id = x.id;

  -- 1. Laboratório e projetos
  insert into public.laboratories (name, institution, coordinator_id, timezone, is_sandbox, allow_external_ai)
  values (left('Laboratório de teste de ' || v_dona, 120), 'Ambiente de teste do lab-manager', p_coord,
          v_fuso, true, true)
  returning id into v_lab;

  insert into public.umbrella_projects (lab_id, code, title, active)
  values (v_lab, 'TESTE-01', 'Sensores de baixo custo para a qualidade da água', true)
  returning id into v_p1;
  insert into public.umbrella_projects (lab_id, code, title, active)
  values (v_lab, 'TESTE-02', 'Análise de dados de campo', true)
  returning id into v_p2;

  insert into public.memberships (project_id, user_id, role, status, created_at) values
    (v_p1, p_researcher, 'RESEARCHER', 'ACTIVE', pg_catalog.now() - interval '95 days'),
    (v_p1, v_ori, 'REVIEWER', 'ACTIVE', pg_catalog.now() - interval '100 days'),
    (v_p2, v_ori, 'REVIEWER', 'ACTIVE', pg_catalog.now() - interval '100 days'),
    (v_p2, v_b2, 'RESEARCHER', 'ACTIVE', pg_catalog.now() - interval '70 days'),
    (v_p1, v_col, 'COLLABORATOR', 'ACTIVE', pg_catalog.now() - interval '40 days');
  insert into public.memberships (project_id, user_id, role, status, created_at, left_at, left_reason, left_notes)
  values (v_p1, v_egr, 'RESEARCHER', 'REMOVED', pg_catalog.now() - interval '400 days',
          v_hoje - 30, 'CONCLUSAO', 'Concluiu a iniciação científica.');

  insert into public.mentorships (project_id, mentor_id, mentee_id, created_by) values
    (v_p1, v_ori, p_researcher, p_coord),
    (v_p2, v_ori, v_b2, p_coord);

  -- 2. Plano da Bolsista de teste (homologado)
  insert into public.work_plans (
    project_id, researcher_id, title, status, call_notice, grant_type, grant_modality, knowledge_area,
    start_date, end_date, summary, introduction, justification, general_objective,
    report_frequency, due_weekday, require_image, created_at
  ) values (
    v_p1, p_researcher, 'Rede de sensores de baixo custo para monitorar a água de igarapés',
    'APPROVED', 'Edital PIBIC 2026', 'PIBIC/CNPq', 'IC_PIBIC', 'Engenharias · Engenharia Ambiental',
    v_hoje - 90, v_hoje + 150,
    'Montar e testar uma rede de sensores de pH, turbidez e temperatura com componentes de baixo custo, e comparar as leituras com as de um laboratório certificado.',
    'Igarapés urbanos recebem esgoto e lixo, e o monitoramento costuma depender de coletas caras e esparsas.',
    'Sensores baratos permitem leituras contínuas e podem ser mantidos pela comunidade e pelas escolas.',
    'Desenvolver e validar um protótipo de rede de sensores para monitorar a qualidade da água.',
    'WEEKLY', 5, false, pg_catalog.now() - interval '95 days'
  ) returning id into v_plano;

  insert into public.plan_objectives (plan_id, type, description, position) values
    (v_plano, 'SPECIFIC_OBJECTIVE', 'Montar o protótipo com sensores de pH, turbidez e temperatura.', 1)
    returning id into v_o1;
  insert into public.plan_objectives (plan_id, type, description, position) values
    (v_plano, 'SPECIFIC_OBJECTIVE', 'Calibrar os sensores com amostras de referência.', 2)
    returning id into v_o2;
  insert into public.plan_objectives (plan_id, type, description, position) values
    (v_plano, 'SPECIFIC_OBJECTIVE', 'Comparar as leituras de campo com análises de laboratório.', 3)
    returning id into v_o3;
  insert into public.plan_objectives (plan_id, type, description, position) values
    (v_plano, 'EXPECTED_RESULT', 'Protótipo funcionando em dois pontos de coleta.', 4),
    (v_plano, 'EXPECTED_RESULT', 'Resumo apresentado no seminário de iniciação científica.', 5);

  insert into public.methodology_steps (plan_id, objective_id, title, description, position)
  values (v_plano, v_o1, 'Montagem do protótipo', 'Escolha dos componentes, montagem e testes de bancada.', 1)
  returning id into v_e1;
  insert into public.methodology_steps (plan_id, objective_id, title, description, position)
  values (v_plano, v_o2, 'Calibração', 'Curvas de calibração com soluções-padrão.', 2)
  returning id into v_e2;
  insert into public.methodology_steps (plan_id, objective_id, title, description, position)
  values (v_plano, v_o3, 'Campanha de campo', 'Leituras semanais em dois pontos e coleta de amostras.', 3)
  returning id into v_e3;

  insert into public.plan_references (plan_id, citation, position) values
    (v_plano, 'APHA. Standard Methods for the Examination of Water and Wastewater. 23. ed. Washington: APHA, 2017.', 1),
    (v_plano, 'BRASIL. Resolução CONAMA nº 357, de 17 de março de 2005.', 2);

  -- Gantt: um macro com três etapas (uma com subetapa) e a publicação com um marco.
  insert into public.schedule_activities (plan_id, step_id, title, category, level, start_month, end_month,
                                          start_date, end_date, position)
  values (v_plano, null, 'Desenvolvimento do protótipo', 'METHODOLOGY', 'MACRO', 1, 6,
          v_hoje - 90, v_hoje + 90, 1)
  returning id into v_macro;
  insert into public.schedule_activities (plan_id, parent_id, step_id, title, category, level, start_month,
                                          end_month, start_date, end_date, position)
  values (v_plano, v_macro, v_e1, 'Montagem e testes de bancada', 'METHODOLOGY', 'ETAPA', 1, 2,
          v_hoje - 90, v_hoje - 35, 1)
  returning id into v_et1;
  insert into public.schedule_activities (plan_id, parent_id, step_id, title, category, level, start_month,
                                          end_month, start_date, end_date, position)
  values (v_plano, v_macro, v_e2, 'Calibração dos sensores', 'METHODOLOGY', 'ETAPA', 2, 4,
          v_hoje - 40, v_hoje + 20, 2)
  returning id into v_et2;
  insert into public.schedule_activities (plan_id, parent_id, step_id, title, category, level, start_month,
                                          end_month, start_date, end_date, position)
  values (v_plano, v_et2, v_e2, 'Curva de calibração do pH', 'METHODOLOGY', 'SUBETAPA', 2, 3,
          v_hoje - 40, v_hoje - 5, 1)
  returning id into v_sub;
  insert into public.schedule_activities (plan_id, parent_id, step_id, title, category, level, start_month,
                                          end_month, start_date, end_date, position)
  values (v_plano, v_macro, v_e3, 'Campanha de campo', 'METHODOLOGY', 'ETAPA', 4, 6,
          v_hoje + 10, v_hoje + 90, 3)
  returning id into v_et3;
  insert into public.schedule_activities (plan_id, step_id, title, category, level, start_month, end_month,
                                          start_date, end_date, position)
  values (v_plano, null, 'Resumo para o seminário de IC', 'PUBLICATION', 'MACRO', 7, 8,
          v_hoje + 100, v_hoje + 140, 2)
  returning id into v_pub;
  insert into public.schedule_activities (plan_id, parent_id, title, category, level, start_month, end_month,
                                          start_date, end_date, position, is_milestone)
  values (v_plano, v_pub, 'Entrega do resumo', 'PUBLICATION', 'ETAPA', 8, 8,
          v_hoje + 140, v_hoje + 140, 1, true);

  insert into public.plan_versions (plan_id, version_number, snapshot, approved_by)
  values (v_plano, 1, public.build_plan_snapshot(v_plano), p_coord);

  insert into public.scholarships (plan_id, profile_id, agency, modality, start_date, end_date, status, created_by)
  values (v_plano, p_researcher, 'CNPQ', 'IC_PIBIC', v_hoje - 90, v_hoje + 150, 'ATIVA', p_coord);

  -- Prazos semanais e relatórios: os antigos validados (três com imagem), o penúltimo com ajuste
  -- pedido, o último enviado aguardando revisão e o da semana em aberto.
  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select v_plano, s.period_start, s.period_end, s.due_date
    from public.generate_plan_slots(v_hoje - 90, v_hoje + 150, 'WEEKLY', 5::smallint) s;

  select count(*) into v_passados from public.report_slots
   where plan_id = v_plano and due_date < v_hoje;

  for v_slot in
    select rs.* from public.report_slots rs
     where rs.plan_id = v_plano and rs.due_date < v_hoje
     order by rs.due_date
  loop
    v_n := v_n + 1;
    insert into public.periodic_reports (slot_id, plan_id, researcher_id, did_text, blocked_text, next_text,
                                         status, submitted_at)
    values (
      v_slot.id, v_plano, p_researcher,
      case
        when v_n <= 4 then 'Montei a placa e testei os sensores de temperatura e turbidez na bancada.'
        when v_n <= 8 then 'Preparei as soluções-padrão e levantei pontos da curva de calibração do pH.'
        else 'Repeti as leituras de calibração e organizei a planilha de resultados.'
      end,
      case when v_n % 4 = 0 then 'O sensor de turbidez oscila com a luz ambiente.' end,
      'Continuar a calibração e registrar as leituras.',
      'SUBMITTED',
      ((v_slot.due_date - 1)::timestamp + time '18:00') at time zone v_fuso
    ) returning id into v_rel;

    insert into public.report_activities (report_id, activity_id, reported_progress)
    values (v_rel, case when v_n <= 6 then v_et1 else v_sub end,
            least(100, v_n * 9));

    if v_n <= v_passados - 2 then
      insert into public.report_reviews (report_id, reviewer_id, action, comment, created_at)
      values (v_rel, case when v_n % 2 = 0 then v_ori else p_coord end, 'VALIDATE',
              'Bom avanço. Siga com o plano.', ((v_slot.due_date + 2)::timestamp + time '10:00') at time zone v_fuso);
      if v_n in (2, 5, 8) then
        v_caminho := v_plano || '/' || v_slot.id || '/' || gen_random_uuid() || '.png';
        insert into public.report_evidences (report_id, type, storage_path, caption, mime_type)
        values (v_rel, 'IMAGE', v_caminho, 'Registro da bancada', 'image/png');
        v_evidencias := v_evidencias || to_jsonb(v_caminho);
      end if;
    elsif v_n = v_passados - 1 then
      insert into public.report_reviews (report_id, reviewer_id, action, comment, created_at)
      values (v_rel, p_coord, 'REQUEST_ADJUSTMENT',
              'Faltou dizer quantas leituras foram feitas e em que temperatura. Complete, por favor.',
              ((v_slot.due_date + 2)::timestamp + time '10:00') at time zone v_fuso);
    end if;
  end loop;

  -- 3. Bolsista fictício com atrasos (Projeto 2): só os relatórios antigos foram enviados.
  insert into public.work_plans (
    project_id, researcher_id, title, status, call_notice, grant_modality, knowledge_area, start_date,
    end_date, summary, introduction, justification, general_objective, report_frequency, due_weekday,
    created_at
  ) values (
    v_p2, v_b2, 'Séries históricas de chuva e vazão na bacia do Guamá', 'APPROVED', 'Edital PROPESP 2026',
    'MESTRADO', 'Engenharias · Recursos Hídricos', v_hoje - 70, v_hoje + 290,
    'Organizar e analisar séries de chuva e vazão para apoiar o monitoramento.',
    'Os dados existem, mas estão espalhados e com falhas.',
    'Séries limpas ajudam a interpretar as leituras dos sensores do Projeto 1.',
    'Consolidar uma base de dados hidrológicos da bacia.',
    'WEEKLY', 3, pg_catalog.now() - interval '72 days'
  ) returning id into v_plano2;
  insert into public.plan_objectives (plan_id, type, description, position)
  values (v_plano2, 'SPECIFIC_OBJECTIVE', 'Reunir as séries históricas disponíveis.', 1);
  insert into public.schedule_activities (plan_id, title, category, level, start_month, end_month,
                                          start_date, end_date, position)
  values (v_plano2, 'Levantamento e limpeza das séries', 'METHODOLOGY', 'MACRO', 1, 4,
          v_hoje - 70, v_hoje + 50, 1)
  returning id into v_a2;
  insert into public.plan_versions (plan_id, version_number, snapshot, approved_by)
  values (v_plano2, 1, public.build_plan_snapshot(v_plano2), p_coord);
  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select v_plano2, s.period_start, s.period_end, s.due_date
    from public.generate_plan_slots(v_hoje - 70, v_hoje + 290, 'WEEKLY', 3::smallint) s;
  v_n := 0;
  for v_slot in
    select rs.* from public.report_slots rs
     where rs.plan_id = v_plano2 and rs.due_date < v_hoje - 28
     order by rs.due_date
  loop
    v_n := v_n + 1;
    insert into public.periodic_reports (slot_id, plan_id, researcher_id, did_text, next_text, status, submitted_at)
    values (v_slot.id, v_plano2, v_b2, 'Baixei as séries da ANA e comecei a marcar as falhas.',
            'Continuar a limpeza das séries.', 'SUBMITTED',
            ((v_slot.due_date)::timestamp + time '20:00') at time zone v_fuso)
    returning id into v_rel;
    insert into public.report_activities (report_id, activity_id, reported_progress)
    values (v_rel, v_a2, least(100, v_n * 7));
    insert into public.report_reviews (report_id, reviewer_id, action, comment)
    values (v_rel, v_ori, 'VALIDATE', 'Ok.');
  end loop;

  -- 4. Plano em rascunho feito pela coordenação, com convite pessoal ainda não usado.
  insert into public.invites (project_id, code, role, expires_at, max_uses, created_by)
  values (v_p2, (
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',
                               1 + floor(random() * 57)::int, 1), '')
        from generate_series(1, 12)
    ), 'RESEARCHER', pg_catalog.now() + interval '30 days', 1, p_coord)
  returning id into v_convite;
  insert into public.work_plans (project_id, researcher_id, pending_invite_id, created_by, title, status,
                                 summary, general_objective, created_at)
  values (v_p2, null, v_convite, p_coord, 'Plano para a nova bolsista de dados', 'DRAFT',
          'Rascunho preparado pela coordenação para quem vai entrar pelo convite.',
          'Apoiar a organização dos dados do laboratório.', pg_catalog.now() - interval '3 days')
  returning id into v_rascunho;
  update public.invites set plan_id = v_rascunho where id = v_convite;

  -- 5. Tarefas: quadro do Projeto 1 e do laboratório.
  insert into public.task_buckets (lab_id, project_id, name, position) values
    (v_lab, v_p1, 'A fazer', 1) returning id into v_balde_proj;
  insert into public.task_buckets (lab_id, project_id, name, position) values
    (v_lab, v_p1, 'Em andamento', 2) returning id into v_balde_proj_and;
  insert into public.task_buckets (lab_id, project_id, name, position) values (v_lab, v_p1, 'Concluídas', 3);
  insert into public.task_buckets (lab_id, project_id, name, position) values
    (v_lab, null, 'A fazer', 1) returning id into v_balde_lab;
  insert into public.task_buckets (lab_id, project_id, name, position) values
    (v_lab, null, 'Em andamento', 2), (v_lab, null, 'Concluídas', 3);

  insert into public.tasks (lab_id, project_id, bucket_id, title, notes, status, priority, start_date, due_date,
                            position, created_by)
  values (v_lab, v_p1, v_balde_proj_and, 'Calibrar o sensor de pH com as soluções-padrão',
          'Usar as soluções de pH 4, 7 e 10.', 'EM_ANDAMENTO', 'IMPORTANTE', v_hoje - 3, v_hoje + 4, 1, p_coord)
  returning id into v_tarefa;
  insert into public.task_assignees (task_id, profile_id, assigned_by) values (v_tarefa, p_researcher, p_coord);

  insert into public.tasks (lab_id, project_id, bucket_id, title, status, priority, due_date, position, created_by)
  values (v_lab, v_p1, v_balde_proj, 'Comprar cabos à prova d''água', 'NAO_INICIADA', 'MEDIA', v_hoje + 10, 2,
          p_coord)
  returning id into v_tarefa;
  insert into public.task_assignees (task_id, profile_id, assigned_by) values (v_tarefa, v_col, p_coord);

  insert into public.tasks (lab_id, project_id, bucket_id, title, status, priority, due_date, position, created_by)
  values (v_lab, null, v_balde_lab, 'Organizar o seminário do laboratório', 'NAO_INICIADA', 'MEDIA',
          v_hoje + 14, 1, p_coord)
  returning id into v_tarefa;
  insert into public.task_assignees (task_id, profile_id, assigned_by) values (v_tarefa, v_b2, p_coord);

  -- 6. Demandas, reuniões e aviso.
  insert into public.lab_demands (lab_id, project_id, created_by, title, description, priority, status, due_date)
  values (v_lab, v_p1, p_coord, 'Enviar as fotos da bancada para o relatório do projeto',
          'Duas ou três fotos, sem pessoas.', 'HIGH', 'OPEN', v_hoje + 2)
  returning id into v_dem;
  insert into public.lab_demand_assignees (demand_id, user_id) values (v_dem, p_researcher);
  insert into public.lab_demands (lab_id, project_id, created_by, title, priority, status, due_date)
  values (v_lab, v_p2, p_coord, 'Atualizar a planilha de séries históricas', 'NORMAL', 'IN_PROGRESS', v_hoje + 12)
  returning id into v_dem;
  insert into public.lab_demand_assignees (demand_id, user_id) values (v_dem, v_b2);

  insert into public.agenda_events (lab_id, project_id, created_by, kind, title, description, starts_at, ends_at,
                                    location, call_provider, send_invites)
  values (v_lab, v_p1, p_coord, 'MEETING', 'Reunião de acompanhamento', 'Andamento da calibração.',
          ((v_hoje - 7)::timestamp + time '14:00') at time zone v_fuso,
          ((v_hoje - 7)::timestamp + time '15:00') at time zone v_fuso,
          'Sala do laboratório', 'NONE', false)
  returning id into v_ev;
  insert into public.agenda_event_participants (event_id, user_id) values (v_ev, p_coord), (v_ev, p_researcher);
  insert into public.agenda_events (lab_id, project_id, created_by, kind, title, description, starts_at, ends_at,
                                    location, call_provider, send_invites)
  values (v_lab, v_p1, p_coord, 'MEETING', 'Planejar a campanha de campo', 'Definir os pontos e o calendário.',
          ((v_hoje + 3)::timestamp + time '10:00') at time zone v_fuso,
          ((v_hoje + 3)::timestamp + time '11:00') at time zone v_fuso,
          'Sala do laboratório', 'NONE', false)
  returning id into v_ev;
  insert into public.agenda_event_participants (event_id, user_id) values (v_ev, p_coord), (v_ev, p_researcher);

  insert into public.lab_announcements (lab_id, created_by, title, body, severity, reference_date)
  values (v_lab, p_coord, 'Seminário interno na próxima semana',
          'Cada bolsista apresenta 10 minutos sobre o andamento do plano.', 'IMPORTANT', v_hoje + 7);

  -- 7. Conversa entre as duas contas (a última mensagem, da coordenação, ainda não foi lida).
  insert into public.conversations (lab_id, pair_key, created_by, created_at, last_message_at)
  values (v_lab, least(p_coord::text, p_researcher::text) || ':' || greatest(p_coord::text, p_researcher::text),
          p_researcher, pg_catalog.now() - interval '2 days', pg_catalog.now() - interval '3 hours')
  returning id into v_conv;
  insert into public.conversation_members (conversation_id, user_id) values (v_conv, p_coord), (v_conv, p_researcher);
  insert into public.messages (conversation_id, author_id, body, created_at) values
    (v_conv, p_researcher, 'Professora, a curva do pH ficou boa nos pontos 4 e 7, mas o 10 oscila.',
     pg_catalog.now() - interval '2 days'),
    (v_conv, p_coord, 'Confira a temperatura da solução. Ela muda a leitura.', pg_catalog.now() - interval '2 days' + interval '1 hour'),
    (v_conv, p_researcher, 'Vou repetir amanhã com o banho-maria.', pg_catalog.now() - interval '1 day');
  insert into public.messages (conversation_id, author_id, body, created_at)
  values (v_conv, p_coord, 'Combinado. Traga os números na reunião de quinta.', pg_catalog.now() - interval '3 hours')
  returning id into v_msg;
  insert into public.message_reads (conversation_id, user_id, last_read_at) values
    (v_conv, p_coord, pg_catalog.now() - interval '3 hours'),
    (v_conv, p_researcher, pg_catalog.now() - interval '1 day');
  perform public._avisar_mensagem(v_conv, v_msg, p_coord);

  -- 8. Aviso do relatório da semana para a Bolsista de teste.
  select rs.id, rs.due_date into v_prazo_atual from public.report_slots rs
   where rs.plan_id = v_plano and rs.due_date >= v_hoje order by rs.due_date limit 1;
  if v_prazo_atual.id is not null then
    perform public._notify(p_researcher, v_lab, 'RELATORIO_VENCENDO'::public.notification_kind, 'report_slots',
      v_prazo_atual.id, 'O relatório vence em ' || (v_prazo_atual.due_date - v_hoje) || ' dia(s)',
      'Plano: Rede de sensores de baixo custo. Prazo: ' || to_char(v_prazo_atual.due_date, 'DD/MM/YYYY') || '.',
      'RELATORIO_VENCENDO:' || v_prazo_atual.id || ':teste');
  end if;

  update public.sandboxes
     set lab_id = v_lab, coord_user_id = p_coord, researcher_user_id = p_researcher, extra_user_ids = p_extras,
         status = 'ATIVO'
   where id = p_sandbox;

  perform set_config('lab.modo_teste', '', true);
  return jsonb_build_object('lab_id', v_lab, 'evidencias', v_evidencias);
end;
$$;

-- ============================================================================
-- 8. Apagar (chamado pela função modo-teste, com o service role)
-- ============================================================================
-- Testes para apagar agora: os vencidos e os que pediram para apagar (ou ficaram pela metade).
create or replace function public._sandboxes_para_apagar()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.sandboxes s
  where (s.status = 'ATIVO' and s.expires_at <= pg_catalog.now())
     or s.status = 'APAGANDO'
     or (s.status = 'CRIANDO' and s.created_at < pg_catalog.now() - interval '1 hour');
$$;

-- Passo 1: marca APAGANDO e devolve o que a função apaga fora do banco: arquivos do Storage e as
-- contas no Auth. Pode ser chamada de novo (retoma).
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
begin
  select * into v_s from public.sandboxes where id = p_sandbox for update;
  if v_s.id is null or v_s.status = 'APAGADO' then
    return jsonb_build_object('arquivos', '[]'::jsonb, 'usuarios', '[]'::jsonb);
  end if;
  update public.sandboxes set status = 'APAGANDO' where id = p_sandbox;

  v_usuarios := array_remove(array[v_s.coord_user_id, v_s.researcher_user_id] || v_s.extra_user_ids, null);
  select coalesce(array_agg(wp.id), '{}') into v_planos
    from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
   where up.lab_id = v_s.lab_id;

  return jsonb_build_object(
    'usuarios', to_jsonb(v_usuarios),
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

-- Passo 2: apaga no banco, em ordem, sem registrar conteúdo. Avisa quem é real e participava do
-- laboratório de teste (sem tocar em nada dessas pessoas fora dele). Devolve as contas que a
-- função tira do Auth.
create or replace function public._sandbox_purge_db(p_sandbox uuid)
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
  v_relatorios uuid[];
  v_ids uuid[];
  v_reais uuid[];
  v_contagem jsonb;
begin
  select * into v_s from public.sandboxes where id = p_sandbox for update;
  if v_s.id is null or v_s.status = 'APAGADO' then
    return jsonb_build_object('usuarios', '[]'::jsonb);
  end if;
  perform set_config('lab.modo_teste', 'apagando', true);
  v_usuarios := array_remove(array[v_s.coord_user_id, v_s.researcher_user_id] || v_s.extra_user_ids, null);

  if v_s.lab_id is not null then
    select coalesce(array_agg(wp.id), '{}') into v_planos
      from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
     where up.lab_id = v_s.lab_id;
    select coalesce(array_agg(pr.id), '{}') into v_relatorios
      from public.periodic_reports pr where pr.plan_id = any(v_planos);

    -- Pessoas reais convidadas (fora as contas do teste): recebem um aviso fora do laboratório.
    select coalesce(array_agg(distinct m.user_id), '{}') into v_reais
      from public.memberships m join public.umbrella_projects up on up.id = m.project_id
      join public.profiles p on p.id = m.user_id
     where up.lab_id = v_s.lab_id and not p.is_synthetic;

    v_contagem := jsonb_build_object(
      'planos', coalesce(array_length(v_planos, 1), 0),
      'relatorios', coalesce(array_length(v_relatorios, 1), 0),
      'pessoas_reais_avisadas', coalesce(array_length(v_reais, 1), 0),
      'mensagens', (select count(*) from public.messages ms join public.conversations c on c.id = ms.conversation_id
                    where c.lab_id = v_s.lab_id)
    );

    -- Ids para tirar do histórico (o histórico não guarda conteúdo do teste).
    v_ids := v_planos || v_relatorios
      || coalesce((select array_agg(m.id) from public.memberships m join public.umbrella_projects up
                    on up.id = m.project_id where up.lab_id = v_s.lab_id), '{}')
      || coalesce((select array_agg(r.id) from public.report_reviews r where r.report_id = any(v_relatorios)), '{}')
      || coalesce((select array_agg(ms.id) from public.mentorships ms join public.umbrella_projects up
                    on up.id = ms.project_id where up.lab_id = v_s.lab_id), '{}')
      || coalesce((select array_agg(sc.id) from public.scholarships sc where sc.plan_id = any(v_planos)), '{}')
      || coalesce((select array_agg(t.id) from public.tasks t where t.lab_id = v_s.lab_id), '{}')
      || coalesce((select array_agg(v.id) from public.plan_versions v where v.plan_id = any(v_planos)), '{}')
      || array[v_s.lab_id];

    -- Ordem: o que aponta para planos e prazos sem cascata vem antes.
    delete from public.periodic_reports where id = any(v_relatorios);
    delete from public.plan_versions where plan_id = any(v_planos);
    delete from public.laboratories where id = v_s.lab_id;

    delete from public.audit_log where record_id = any(v_ids);

    -- Aviso para quem é real (sem laboratório: ele já não existe).
    insert into public.notifications (user_id, lab_id, kind, ref_table, ref_id, title, body, dedupe_key)
    select u, null, 'MODO_TESTE'::public.notification_kind, 'sandboxes', p_sandbox,
           'O laboratório de teste foi apagado',
           'Você tinha entrado num laboratório de teste do lab-manager. Ele foi apagado; nada seu fora dele mudou.',
           'MODO_TESTE_APAGADO:' || p_sandbox
      from unnest(v_reais) u
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  delete from public.audit_log where actor_id = any(v_usuarios) and table_name <> 'sandboxes';

  update public.sandboxes set status = 'APAGADO', deleted_at = pg_catalog.now(), lab_id = null
   where id = p_sandbox;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('sandboxes', p_sandbox, 'MODO_TESTE_APAGADO', v_s.owner_id, coalesce(v_contagem, '{}'::jsonb));

  perform set_config('lab.modo_teste', '', true);
  return jsonb_build_object('usuarios', to_jsonb(v_usuarios), 'contagem', v_contagem);
end;
$$;

revoke all on function public._sandbox_begin(uuid, int, text) from public, anon, authenticated;
revoke all on function public._sandbox_seed(uuid, uuid, uuid, uuid[]) from public, anon, authenticated;
revoke all on function public._sandboxes_para_apagar() from public, anon, authenticated;
revoke all on function public._sandbox_purge_list(uuid) from public, anon, authenticated;
revoke all on function public._sandbox_purge_db(uuid) from public, anon, authenticated;
grant execute on function public._sandbox_begin(uuid, int, text) to service_role;
grant execute on function public._sandbox_seed(uuid, uuid, uuid, uuid[]) to service_role;
grant execute on function public._sandboxes_para_apagar() to service_role;
grant execute on function public._sandbox_purge_list(uuid) to service_role;
grant execute on function public._sandbox_purge_db(uuid) to service_role;
