-- Fase 2B — H4: mensagens diretas (conversa 1:1 dentro de um laboratório).
--
--  - conversations (uma por par de pessoas e laboratório), conversation_members, messages
--    (texto puro até 4.000 caracteres, anexo opcional em PDF ou imagem até 5 MiB no bucket
--    "mensagens") e message_reads (até quando cada pessoa leu a conversa).
--  - Escrita só por RPC. Leitura só por quem está na conversa e ainda participa do laboratório;
--    a coordenação NÃO lê conversas de que não participa, e o assistente de IA (client_id) não lê
--    nenhuma (decisão 3 e item 5 das paradas).
--  - Quem conversa com quem (decisão 4): coordenação, vice e orientação (revisor ativo ou
--    orientador num projeto do laboratório) falam com qualquer pessoa do laboratório, e qualquer
--    pessoa fala com elas. Pesquisador com pesquisador (e colaborador) só com o interruptor do
--    laboratório ligado; ele vem desligado.
--  - Cada mensagem recebida atualiza o aviso "Mensagem de Fulano" da conversa. O aviso (e, pelo
--    H5, o e-mail na hora) nasce na primeira mensagem não lida; as seguintes só atualizam a
--    contagem, até a pessoa abrir a conversa. Assim uma conversa animada não esgota o limite de
--    300 e-mails por dia do Brevo. O aviso e o e-mail não levam o texto da mensagem.
--  - Quem sai do laboratório ou tem a conta excluída aparece como "Ex-membro"; as mensagens
--    ficam enquanto o laboratório existir (retenção a decidir, no backlog).
--  - Tempo real: messages entra na publicação do Supabase Realtime, que respeita a RLS.

-- ============================================================================
-- 1. Interruptor do laboratório
-- ============================================================================
alter table public.laboratories
  add column allow_peer_messages boolean not null default false;
comment on column public.laboratories.allow_peer_messages is
  'Fase 2B (H4): pesquisadores e colaboradores trocam mensagens entre si neste laboratório.';

-- ============================================================================
-- 2. Tabelas
-- ============================================================================
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  lab_id uuid not null references public.laboratories(id) on delete cascade,
  -- Par ordenado "menor:maior" dos dois ids: acha a conversa 1:1 que já existe.
  pair_key text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  constraint conversations_pair_unique unique (lab_id, pair_key)
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index idx_conversation_members_user on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null default '',
  attachment_path text unique,
  attachment_name text,
  attachment_mime text,
  attachment_size integer,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint messages_body_chk check (char_length(body) <= 4000),
  constraint messages_conteudo_chk check (
    deleted_at is not null or btrim(body) <> '' or attachment_path is not null),
  constraint messages_anexo_chk check (
    (attachment_path is null) = (attachment_name is null)
    and (attachment_path is null) = (attachment_mime is null)
    and (attachment_path is null) = (attachment_size is null)),
  constraint messages_anexo_mime_chk check (
    attachment_mime is null
    or attachment_mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  constraint messages_anexo_tamanho_chk check (
    attachment_size is null or attachment_size between 1 and 5242880),
  constraint messages_anexo_nome_chk check (
    attachment_name is null or char_length(attachment_name) between 1 and 120)
);
create index idx_messages_conversation on public.messages (conversation_id, created_at desc);
create index idx_messages_author on public.messages (author_id, created_at desc);

create table public.message_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
revoke all on public.conversations, public.conversation_members, public.messages,
  public.message_reads from public, anon, authenticated;

-- ============================================================================
-- 3. Quem conversa com quem
-- ============================================================================

-- Coordenação, vice, revisor ativo ou orientador num projeto do laboratório.
create or replace function public._fala_com_todos(p_lab uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.laboratories l
    where l.id = p_lab and p_user in (l.coordinator_id, l.vice_coordinator_id)
  ) or exists (
    select 1 from public.memberships m
    join public.umbrella_projects up on up.id = m.project_id
    where up.lab_id = p_lab and m.user_id = p_user
      and m.status = 'ACTIVE'::public.membership_status
      and m.role = 'REVIEWER'::public.member_role
  ) or exists (
    select 1 from public.mentorships ms
    join public.umbrella_projects up on up.id = ms.project_id
    join public.memberships m on m.project_id = ms.project_id and m.user_id = ms.mentor_id
    where up.lab_id = p_lab and ms.mentor_id = p_user
      and m.status = 'ACTIVE'::public.membership_status
  );
$$;

create or replace function public._podem_conversar(p_lab uuid, p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_a is not null and p_b is not null and p_a <> p_b
    and public._is_lab_person(p_lab, p_a)
    and public._is_lab_person(p_lab, p_b)
    and (
      public._fala_com_todos(p_lab, p_a)
      or public._fala_com_todos(p_lab, p_b)
      or coalesce((select l.allow_peer_messages from public.laboratories l where l.id = p_lab), false)
    );
$$;

-- Está na conversa e ainda participa do laboratório dela (fora o assistente de IA).
create or replace function public.is_conversation_member(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.jwt()) ->> 'client_id' is null
    and exists (
      select 1
      from public.conversation_members cm
      join public.conversations c on c.id = cm.conversation_id
      where cm.conversation_id = p_conversation
        and cm.user_id = (select auth.uid())
        and public._is_lab_person(c.lab_id, cm.user_id)
    );
$$;

-- A outra pessoa da conversa (nula se a conta dela foi excluída).
create or replace function public._outra_pessoa(p_conversation uuid, p_eu uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cm.user_id from public.conversation_members cm
  where cm.conversation_id = p_conversation and cm.user_id <> p_eu
  limit 1;
$$;

-- Nome como aparece na conversa: "Ex-membro" para quem saiu do laboratório ou excluiu a conta.
create or replace function public._nome_na_conversa(p_lab uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user is null or not public._is_lab_person(p_lab, p_user) then 'Ex-membro'
    else coalesce((select p.full_name from public.profiles p where p.id = p_user), 'Ex-membro')
  end;
$$;

create or replace function public._papel_na_conversa(p_lab uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.laboratories l where l.id = p_lab and l.coordinator_id = p_user)
      then 'Coordenação'
    when exists (select 1 from public.laboratories l where l.id = p_lab and l.vice_coordinator_id = p_user)
      then 'Vice-coordenação'
    when public._fala_com_todos(p_lab, p_user) then 'Orientação e revisão'
    when exists (
      select 1 from public.memberships m join public.umbrella_projects up on up.id = m.project_id
      where up.lab_id = p_lab and m.user_id = p_user and m.status = 'ACTIVE'::public.membership_status
        and m.role = 'RESEARCHER'::public.member_role
    ) then 'Pesquisador(a)'
    else 'Colaboração'
  end;
$$;

revoke all on function public._fala_com_todos(uuid, uuid) from public, anon, authenticated;
revoke all on function public._podem_conversar(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public._outra_pessoa(uuid, uuid) from public, anon, authenticated;
revoke all on function public._nome_na_conversa(uuid, uuid) from public, anon, authenticated;
revoke all on function public._papel_na_conversa(uuid, uuid) from public, anon, authenticated;
revoke all on function public.is_conversation_member(uuid) from public, anon;
grant execute on function public.is_conversation_member(uuid) to authenticated;

-- Leitura direta só para o Realtime avisar a tela (a lista completa vem por RPC).
grant select on public.messages to authenticated;
create policy messages_select on public.messages
  for select to authenticated
  using (public.is_conversation_member(conversation_id));

-- ============================================================================
-- 4. Anexos: bucket "mensagens", caminho <conversa>/<quem enviou>/<uuid>.<ext>
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mensagens', 'mensagens', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.storage_message_conversation(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$' then
    return null;
  end if;
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create or replace function public.storage_message_uploader(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$' then
    return null;
  end if;
  return split_part(p_name, '/', 2)::uuid;
exception when others then
  return null;
end;
$$;

-- Ainda pode mandar mensagem nesta conversa (as regras de quem conversa com quem valem agora).
create or replace function public.can_send_message(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_conversation_member(p_conversation)
    and public._podem_conversar(
      (select c.lab_id from public.conversations c where c.id = p_conversation),
      (select auth.uid()),
      public._outra_pessoa(p_conversation, (select auth.uid())));
$$;

revoke all on function public.storage_message_conversation(text) from public, anon;
revoke all on function public.storage_message_uploader(text) from public, anon;
revoke all on function public.can_send_message(uuid) from public, anon;
grant execute on function public.storage_message_conversation(text) to authenticated;
grant execute on function public.storage_message_uploader(text) to authenticated;
grant execute on function public.can_send_message(uuid) to authenticated;

create policy mensagens_select on storage.objects for select to authenticated
  using (bucket_id = 'mensagens'
         and public.is_conversation_member(public.storage_message_conversation(name)));
create policy mensagens_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'mensagens'
              and public.storage_message_uploader(name) = (select auth.uid())
              and public.can_send_message(public.storage_message_conversation(name)));
create policy mensagens_delete on storage.objects for delete to authenticated
  using (bucket_id = 'mensagens'
         and public.storage_message_uploader(name) = (select auth.uid()));

-- ============================================================================
-- 5. RPCs
-- ============================================================================

-- Pessoas com quem posso conversar (em todos os meus laboratórios, ou só em um).
create or replace function public.my_message_contacts(p_lab uuid default null)
returns table (user_id uuid, full_name text, lab_id uuid, lab_name text, papel text)
language sql
stable
security definer
set search_path = ''
as $$
  with eu as (
    select (select auth.uid()) as id
    where (select auth.jwt()) ->> 'client_id' is null
  ),
  meus as (
    select l.id, l.name from public.laboratories l, eu
    where (p_lab is null or l.id = p_lab) and public._is_lab_person(l.id, eu.id)
  ),
  pessoas as (
    select m.id as lab_id, m.name as lab_name, x.uid
    from meus m
    cross join lateral (
      select l.coordinator_id as uid from public.laboratories l where l.id = m.id
      union
      select l.vice_coordinator_id from public.laboratories l
       where l.id = m.id and l.vice_coordinator_id is not null
      union
      select mb.user_id from public.memberships mb
      join public.umbrella_projects up on up.id = mb.project_id
      where up.lab_id = m.id and mb.status = 'ACTIVE'::public.membership_status
    ) x
  )
  select p.uid, pr.full_name, p.lab_id, p.lab_name, public._papel_na_conversa(p.lab_id, p.uid)
  from pessoas p
  join public.profiles pr on pr.id = p.uid
  cross join eu
  where p.uid <> eu.id and public._podem_conversar(p.lab_id, eu.id, p.uid)
  order by p.lab_name, pr.full_name;
$$;

-- Abre (ou acha) a conversa 1:1 com a pessoa, naquele laboratório.
create or replace function public.start_conversation(p_lab uuid, p_other uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_par text;
  v_id uuid;
begin
  if v_eu is null or (select auth.jwt()) ->> 'client_id' is not null then
    raise exception 'Mensagens só pelo app.' using errcode = '42501';
  end if;
  if not public._podem_conversar(p_lab, v_eu, p_other) then
    raise exception 'Você não pode mandar mensagem para esta pessoa neste laboratório.'
      using errcode = '42501';
  end if;
  v_par := least(v_eu::text, p_other::text) || ':' || greatest(v_eu::text, p_other::text);
  select c.id into v_id from public.conversations c where c.lab_id = p_lab and c.pair_key = v_par;
  if v_id is null then
    insert into public.conversations (lab_id, pair_key, created_by)
    values (p_lab, v_par, v_eu)
    on conflict (lab_id, pair_key) do nothing
    returning id into v_id;
    if v_id is null then
      select c.id into v_id from public.conversations c where c.lab_id = p_lab and c.pair_key = v_par;
    end if;
  end if;
  insert into public.conversation_members (conversation_id, user_id)
  values (v_id, v_eu), (v_id, p_other)
  on conflict do nothing;
  return v_id;
end;
$$;

-- Aviso "Mensagem de Fulano": nasce na primeira mensagem não lida e só se atualiza depois.
create or replace function public._avisar_mensagem(p_conversation uuid, p_message uuid, p_autor uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_lab uuid;
  v_outra uuid := public._outra_pessoa(p_conversation, p_autor);
  v_nome text;
  v_lido timestamptz;
  v_novas integer;
  v_titulo text;
  v_corpo text;
begin
  if v_outra is null then
    return;
  end if;
  select c.lab_id into v_lab from public.conversations c where c.id = p_conversation;
  select p.full_name into v_nome from public.profiles p where p.id = p_autor;
  select r.last_read_at into v_lido from public.message_reads r
   where r.conversation_id = p_conversation and r.user_id = v_outra;
  select count(*) into v_novas from public.messages m
   where m.conversation_id = p_conversation and m.author_id is distinct from v_outra
     and m.deleted_at is null and m.created_at > coalesce(v_lido, '-infinity'::timestamptz);
  v_titulo := 'Mensagem de ' || coalesce(v_nome, 'alguém do laboratório');
  v_corpo := case when v_novas > 1 then v_novas || ' mensagens novas. ' else '' end
          || 'Abra a conversa no lab-manager para ler.';
  update public.notifications n
     set title = left(v_titulo, 200), body = v_corpo, created_at = now()
   where n.user_id = v_outra and n.kind = 'MENSAGEM'::public.notification_kind
     and n.ref_table = 'conversations' and n.ref_id = p_conversation and n.read_at is null;
  if not found then
    perform public._notify(v_outra, v_lab, 'MENSAGEM'::public.notification_kind, 'conversations',
      p_conversation, v_titulo, v_corpo, 'MENSAGEM:' || p_message);
  end if;
end;
$$;
revoke all on function public._avisar_mensagem(uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.send_message(
  p_conversation uuid,
  p_body text,
  p_attachment_path text default null,
  p_attachment_name text default null,
  p_attachment_mime text default null,
  p_attachment_size integer default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_nome text := nullif(btrim(coalesce(p_attachment_name, '')), '');
  v_id uuid;
begin
  if v_eu is null or not public.is_conversation_member(p_conversation) then
    raise exception 'Conversa não encontrada.' using errcode = '42501';
  end if;
  if not public.can_send_message(p_conversation) then
    raise exception 'Vocês não podem mais trocar mensagens neste laboratório.' using errcode = '42501';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'A mensagem pode ter até 4.000 caracteres.' using errcode = '22023';
  end if;
  if p_attachment_path is null and v_body = '' then
    raise exception 'Escreva a mensagem.' using errcode = '22023';
  end if;
  if p_attachment_path is not null then
    if public.storage_message_conversation(p_attachment_path) is distinct from p_conversation
       or public.storage_message_uploader(p_attachment_path) is distinct from v_eu then
      raise exception 'Caminho do anexo fora do permitido.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from storage.objects o where o.bucket_id = 'mensagens' and o.name = p_attachment_path
    ) then
      raise exception 'O arquivo não foi encontrado. Envie de novo.' using errcode = '22023';
    end if;
    if v_nome is null or p_attachment_mime is null or p_attachment_size is null then
      raise exception 'Anexo incompleto.' using errcode = '22023';
    end if;
  end if;
  -- Freio contra envio em massa.
  if (select count(*) from public.messages m
       where m.author_id = v_eu and m.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Muitas mensagens seguidas. Espere um minuto.' using errcode = '22023';
  end if;

  insert into public.messages (conversation_id, author_id, body, attachment_path, attachment_name,
                               attachment_mime, attachment_size)
  values (p_conversation, v_eu, v_body, p_attachment_path,
          case when p_attachment_path is null then null else left(v_nome, 120) end,
          case when p_attachment_path is null then null else p_attachment_mime end,
          case when p_attachment_path is null then null else p_attachment_size end)
  returning id into v_id;

  update public.conversations set last_message_at = now() where id = p_conversation;
  insert into public.message_reads (conversation_id, user_id, last_read_at)
  values (p_conversation, v_eu, now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;

  perform public._avisar_mensagem(p_conversation, v_id, v_eu);
  return v_id;
end;
$$;

create or replace function public.edit_message(p_message uuid, p_body text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.messages;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into v_m from public.messages where id = p_message;
  if v_m.id is null or v_m.author_id is distinct from (select auth.uid())
     or not public.is_conversation_member(v_m.conversation_id) then
    raise exception 'Só quem escreveu edita a mensagem.' using errcode = '42501';
  end if;
  if v_m.deleted_at is not null then
    raise exception 'A mensagem foi apagada.' using errcode = '22023';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'A mensagem pode ter até 4.000 caracteres.' using errcode = '22023';
  end if;
  if v_body = '' and v_m.attachment_path is null then
    raise exception 'Escreva a mensagem.' using errcode = '22023';
  end if;
  update public.messages set body = v_body, edited_at = now() where id = p_message;
end;
$$;

-- Apaga a mensagem (fica "Mensagem apagada"). Devolve o caminho do anexo, que o app remove.
create or replace function public.delete_message(p_message uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.messages;
begin
  select * into v_m from public.messages where id = p_message;
  if v_m.id is null or v_m.author_id is distinct from (select auth.uid())
     or not public.is_conversation_member(v_m.conversation_id) then
    raise exception 'Só quem escreveu apaga a mensagem.' using errcode = '42501';
  end if;
  update public.messages
     set body = '', attachment_path = null, attachment_name = null, attachment_mime = null,
         attachment_size = null, deleted_at = coalesce(deleted_at, now())
   where id = p_message;
  return v_m.attachment_path;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_conversation_member(p_conversation) then
    raise exception 'Conversa não encontrada.' using errcode = '42501';
  end if;
  insert into public.message_reads (conversation_id, user_id, last_read_at)
  values (p_conversation, (select auth.uid()), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
  update public.notifications n
     set read_at = now()
   where n.user_id = (select auth.uid()) and n.kind = 'MENSAGEM'::public.notification_kind
     and n.ref_table = 'conversations' and n.ref_id = p_conversation and n.read_at is null;
end;
$$;

-- Minhas conversas, da mais recente para a mais antiga, com a contagem de não lidas.
create or replace function public.my_conversations()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x order by x.quando desc), '[]'::jsonb)
  from (
    select
      c.id,
      c.lab_id,
      l.name as lab_name,
      o.uid as outra_id,
      public._nome_na_conversa(c.lab_id, o.uid) as outra_nome,
      coalesce(c.last_message_at, c.created_at) as quando,
      u.body as ultima_texto,
      u.attachment_name as ultima_anexo,
      (u.deleted_at is not null) as ultima_apagada,
      (u.author_id = (select auth.uid())) as ultima_minha,
      (select count(*) from public.messages m
        where m.conversation_id = c.id and m.author_id is distinct from (select auth.uid())
          and m.deleted_at is null
          and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz))::int as nao_lidas,
      public.can_send_message(c.id) as pode_enviar
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    join public.laboratories l on l.id = c.lab_id
    left join public.message_reads r on r.conversation_id = c.id and r.user_id = cm.user_id
    left join lateral (select public._outra_pessoa(c.id, cm.user_id) as uid) o on true
    left join lateral (
      select m.body, m.attachment_name, m.deleted_at, m.author_id
      from public.messages m where m.conversation_id = c.id
      order by m.created_at desc limit 1
    ) u on true
    where cm.user_id = (select auth.uid())
      and public.is_conversation_member(c.id)
      and (c.last_message_at is not null or c.created_by = (select auth.uid()))
  ) x;
$$;

-- Uma conversa: cabeçalho e mensagens (as 50 mais recentes, ou as anteriores a p_before).
create or replace function public.conversation_messages(
  p_conversation uuid,
  p_before timestamptz default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_c public.conversations;
  v_outra uuid;
  v_msgs jsonb;
begin
  if not public.is_conversation_member(p_conversation) then
    raise exception 'Conversa não encontrada.' using errcode = '42501';
  end if;
  select * into v_c from public.conversations where id = p_conversation;
  v_outra := public._outra_pessoa(p_conversation, v_eu);
  select coalesce(jsonb_agg(y.x order by y.criada), '[]'::jsonb) into v_msgs
  from (
    select m.created_at as criada, jsonb_build_object(
      'id', m.id,
      'minha', m.author_id = v_eu,
      'autor', public._nome_na_conversa(v_c.lab_id, m.author_id),
      'texto', m.body,
      'criada_em', m.created_at,
      'editada_em', m.edited_at,
      'apagada', m.deleted_at is not null,
      'anexo', case when m.attachment_path is null then null else jsonb_build_object(
        'caminho', m.attachment_path, 'nome', m.attachment_name, 'tipo', m.attachment_mime,
        'tamanho', m.attachment_size) end
    ) as x
    from public.messages m
    where m.conversation_id = p_conversation
      and (p_before is null or m.created_at < p_before)
    order by m.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) y;
  return jsonb_build_object(
    'id', v_c.id,
    'lab_id', v_c.lab_id,
    'lab_nome', (select l.name from public.laboratories l where l.id = v_c.lab_id),
    'outra_id', v_outra,
    'outra_nome', public._nome_na_conversa(v_c.lab_id, v_outra),
    'outra_papel', case when public._is_lab_person(v_c.lab_id, v_outra)
                        then public._papel_na_conversa(v_c.lab_id, v_outra) end,
    'outra_leu_em', (select r.last_read_at from public.message_reads r
                      where r.conversation_id = p_conversation and r.user_id = v_outra),
    'pode_enviar', public.can_send_message(p_conversation),
    'mensagens', v_msgs
  );
end;
$$;

create or replace function public.my_unread_messages_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((
    select count(*) from public.messages m
    where m.conversation_id = cm.conversation_id
      and m.author_id is distinct from cm.user_id
      and m.deleted_at is null
      and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
  )), 0)::int
  from public.conversation_members cm
  left join public.message_reads r
    on r.conversation_id = cm.conversation_id and r.user_id = cm.user_id
  where cm.user_id = (select auth.uid())
    and public.is_conversation_member(cm.conversation_id);
$$;

-- Interruptor "pesquisadores conversam entre si" (coordenação e vice, com aal2).
create or replace function public.set_lab_peer_messages(p_lab uuid, p_allow boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.jwt()) ->> 'client_id' is not null or not public.is_lab_coordinator(p_lab) then
    raise exception 'Só a coordenação do laboratório muda esta opção.' using errcode = '42501';
  end if;
  update public.laboratories set allow_peer_messages = coalesce(p_allow, false) where id = p_lab;
  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('laboratories', p_lab, 'MENSAGENS_ENTRE_PESQUISADORES', (select auth.uid()),
          jsonb_build_object('permitido', coalesce(p_allow, false)));
end;
$$;

revoke all on function public.my_message_contacts(uuid) from public, anon;
revoke all on function public.start_conversation(uuid, uuid) from public, anon;
revoke all on function public.send_message(uuid, text, text, text, text, integer) from public, anon;
revoke all on function public.edit_message(uuid, text) from public, anon;
revoke all on function public.delete_message(uuid) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.my_conversations() from public, anon;
revoke all on function public.conversation_messages(uuid, timestamptz, integer) from public, anon;
revoke all on function public.my_unread_messages_count() from public, anon;
revoke all on function public.set_lab_peer_messages(uuid, boolean) from public, anon;
grant execute on function public.my_message_contacts(uuid) to authenticated;
grant execute on function public.start_conversation(uuid, uuid) to authenticated;
grant execute on function public.send_message(uuid, text, text, text, text, integer) to authenticated;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.my_conversations() to authenticated;
grant execute on function public.conversation_messages(uuid, timestamptz, integer) to authenticated;
grant execute on function public.my_unread_messages_count() to authenticated;
grant execute on function public.set_lab_peer_messages(uuid, boolean) to authenticated;

-- ============================================================================
-- 6. Links dos avisos e do e-mail para a conversa; o assistente de IA não vê avisos de mensagem
-- ============================================================================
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
        else null
      end as link
    from public.notifications n
    where n.user_id = (select auth.uid())
    order by n.created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ) x;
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
    else null
  end, '/notificacoes');
$$;
revoke all on function public._email_link(text, uuid) from public, anon, authenticated;

-- minhas_notificacoes do assistente: sem os avisos de mensagem (a IA não lê mensagens).
create or replace function public.ai_my_notifications()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
begin
  select coalesce(jsonb_agg(x order by x ->> 'data' desc), '[]'::jsonb) into v_itens
  from (
    select jsonb_build_object('tipo', n.kind, 'titulo', n.title, 'detalhe', n.body, 'data', n.created_at) as x
    from public.notifications n
    where n.user_id = (select auth.uid())
      and n.read_at is null
      and n.kind <> 'MENSAGEM'::public.notification_kind
      and n.lab_id in (select public._ai_labs())
    order by n.created_at desc
    limit 50
  ) y(x);
  perform public._ai_registrar('minhas_notificacoes', jsonb_array_length(v_itens));
  return jsonb_build_object('itens', v_itens);
end;
$$;

-- ============================================================================
-- 7. Tempo real
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
