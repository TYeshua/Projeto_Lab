-- Fase 2A — IA-4b: avisos de reunião aos participantes e situação do envio ao Google.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
end;
$$;

create function pg_temp.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

-- Seed: 01 coordena o lab 10..01 (projeto 20..01 com 04 e 05).
update public.laboratories set timezone = 'America/Belem';
create temp table tmp_v (nome text, valor jsonb);
grant select, insert on tmp_v to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values ('evento', to_jsonb(public.create_agenda_event(
  '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', null, 'MEETING',
  'Alinhamento do plano', null, '2027-01-12 17:00+00', null, null, 'https://meet.exemplo/x',
  array['00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001']::uuid[])));
select pg_temp.sair();

select is(
  (select array_agg(user_id::text) from public.notifications where kind = 'REUNIAO_MARCADA'),
  array['00000000-0000-0000-0000-000000000004'],
  'T-2A-IA4b-01: o convidado recebe o aviso; quem marcou, não'
);
select is(
  (select title || ' | ' || body from public.notifications where kind = 'REUNIAO_MARCADA'),
  'Profa. Helena Albuquerque marcou uma reunião com você: Alinhamento do plano | 12/01/2027 às 14:00 (America/Belem), com link da chamada',
  'T-2A-IA4b-02: título e horário no fuso do laboratório'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_v values ('notif_04', public.my_notifications(10));
select pg_temp.sair();
select is(
  (select valor -> 0 ->> 'link' from tmp_v where nome = 'notif_04'),
  '/agenda?dia=2027-01-12',
  'T-2A-IA4b-03: a notificação leva ao dia da reunião na Agenda'
);

-- Cancelar avisa os convidados
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select public.cancel_agenda_event((select (valor #>> '{}')::uuid from tmp_v where nome = 'evento'));
select pg_temp.sair();
select is(
  (select array_agg(user_id::text) from public.notifications where kind = 'REUNIAO_CANCELADA'),
  array['00000000-0000-0000-0000-000000000004'],
  'T-2A-IA4b-04: cancelar avisa o convidado'
);

-- Situação do envio: só para quem marcou
insert into public.agenda_event_mirrors (event_id, provider, external_id, status)
values ((select (valor #>> '{}')::uuid from tmp_v where nome = 'evento'), 'GOOGLE', 'abc', 'SINCRONIZADO');
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  public.my_events_sync_status(array[(select (valor #>> '{}')::uuid from tmp_v where nome = 'evento')]),
  jsonb_build_object((select valor #>> '{}' from tmp_v where nome = 'evento'), 'SINCRONIZADO'),
  'T-2A-IA4b-05: quem marcou vê a situação do envio'
);
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(
  public.my_events_sync_status(array[(select (valor #>> '{}')::uuid from tmp_v where nome = 'evento')]),
  '{}'::jsonb,
  'T-2A-IA4b-06: o convidado não vê a situação do envio de outra pessoa'
);
select pg_temp.sair();

select * from finish();
rollback;
