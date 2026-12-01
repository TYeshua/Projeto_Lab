create table if not exists public.heartbeat (
  id        bigint generated always as identity primary key,
  origem    text        not null,
  criado_em timestamptz not null default now()
);
alter table public.heartbeat enable row level security;

create or replace function public.registrar_heartbeat(p_origem text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.heartbeat (origem) values (p_origem);
  delete from public.heartbeat where criado_em < now() - interval '30 days';
$$;

revoke all on function public.registrar_heartbeat(text) from public, anon, authenticated;
