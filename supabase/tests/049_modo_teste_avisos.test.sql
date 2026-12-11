-- Modo teste — T4: aviso de vencimento (uma vez por prazo, com e-mail na hora e link para o Modo
-- teste), eventos do Google cancelados na limpeza sem avisos e [Teste] nos convites por e-mail.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', 'aal1', 'session_id', gen_random_uuid())::text, true);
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

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change,
  email_change_token_new, recovery_token)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(), '{}',
       '{}', now(), now(), '', '', '', ''
from (values
  ('5b000000-0000-4000-8000-000000000001'::uuid, 'coordenacao.y@teste.invalid'),
  ('5b000000-0000-4000-8000-000000000002'::uuid, 'bolsista.y@teste.invalid'),
  ('5b000000-0000-4000-8000-000000000003'::uuid, 'ficticio1.y@teste.invalid'),
  ('5b000000-0000-4000-8000-000000000004'::uuid, 'ficticio2.y@teste.invalid'),
  ('5b000000-0000-4000-8000-000000000005'::uuid, 'ficticio3.y@teste.invalid'),
  ('5b000000-0000-4000-8000-000000000006'::uuid, 'ficticio4.y@teste.invalid')
) as x(id, email);

create temp table tmp_v (nome text primary key, valor text);
grant all on tmp_v to authenticated, service_role;
create temp table tmp_claim (id bigint, to_email text, kind text, subject text, body_text text,
  link text, merged_count int, unsubscribe_token text, lab_nome text, lab_logo_path text);
grant all on tmp_claim to service_role;

set local role service_role;
insert into tmp_v select 'teste', public._sandbox_begin('00000000-0000-0000-0000-000000000004', 7, 'America/Belem');
insert into tmp_v select 'seed', public._sandbox_seed((select valor from tmp_v where nome = 'teste')::uuid,
  '5b000000-0000-4000-8000-000000000001', '5b000000-0000-4000-8000-000000000002',
  array['5b000000-0000-4000-8000-000000000003', '5b000000-0000-4000-8000-000000000004',
        '5b000000-0000-4000-8000-000000000005', '5b000000-0000-4000-8000-000000000006']::uuid[])::text;
reset role;
insert into tmp_v select 'lab', (select valor from tmp_v where nome = 'seed')::jsonb ->> 'lab_id';

-- ============================================================================
-- Aviso de vencimento
-- ============================================================================
set local role service_role;
insert into tmp_v select 'longe', public._sandboxes_avisar_vencimento()::text;
reset role;
select is((select valor from tmp_v where nome = 'longe'), '0', 'T-MT4-01: longe do prazo, nenhum aviso');

update public.sandboxes set expires_at = now() + interval '20 hours'
 where id = (select valor from tmp_v where nome = 'teste')::uuid;
set local role service_role;
insert into tmp_v select 'avisou', public._sandboxes_avisar_vencimento()::text;
insert into tmp_v select 'de_novo', public._sandboxes_avisar_vencimento()::text;
reset role;
select is((select valor from tmp_v where nome = 'avisou'), '1', 'T-MT4-02: a um dia do prazo, a dona é avisada');
select is((select valor from tmp_v where nome = 'de_novo'), '0', 'T-MT4-03: uma vez por prazo');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'MODO_TESTE' and body like '%Manter por mais 7 dias%'), 'T-MT4-04: o aviso diz como adiar');
select is((select mode::text || ' ' || link from public.email_outbox
  where user_id = '00000000-0000-0000-0000-000000000004' and kind = 'MODO_TESTE'),
  'NA_HORA /perfil#modo-teste', 'T-MT4-05: e-mail na hora, com o link para o Modo teste');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is((select link from jsonb_to_recordset(public.my_notifications()) as n(kind text, link text)
  where kind = 'MODO_TESTE'), '/perfil#modo-teste', 'T-MT4-06: o aviso no app leva ao Modo teste');
select lives_ok($$ select public.extend_sandbox() $$, 'T-MT4-07: "Manter por mais 7 dias"');
select pg_temp.sair();
select is((select warned_at from public.sandboxes where id = (select valor from tmp_v where nome = 'teste')::uuid),
  null, 'T-MT4-08: adiar zera o aviso, para avisar de novo no novo prazo');

-- ============================================================================
-- [Teste] nos convites
-- ============================================================================
insert into tmp_v select 'codigo', (select i.code from public.invites i join public.umbrella_projects up
  on up.id = i.project_id where up.lab_id = (select valor from tmp_v where nome = 'lab')::uuid limit 1);

insert into tmp_v select 'dona_nome', (select full_name from public.profiles where id = '00000000-0000-0000-0000-000000000004');
select pg_temp.entrar('5b000000-0000-4000-8000-000000000001');
select is(public.prepare_invite_email((select valor from tmp_v where nome = 'codigo'), 1) ->> 'teste_de',
  (select valor from tmp_v where nome = 'dona_nome'),
  'T-MT4-09: o convite pelo Gmail sabe que é de um laboratório de teste');
select pg_temp.sair();

insert into public.email_outbox (to_email, kind, mode, subject, body_text, link, group_key)
values ('convidado@exemplo.com', 'CONVITE', 'NA_HORA', 'Convite para o plano de trabalho', 'Crie sua conta.',
        '/convite/' || (select valor from tmp_v where nome = 'codigo'), 'CONVITE:t4');
set local role service_role;
insert into tmp_claim select * from public.email_claim(50);
reset role;
select ok((select subject like '[Teste] %' and body_text like 'Este aviso vem de um ambiente de teste%'
  from tmp_claim where to_email = 'convidado@exemplo.com'), 'T-MT4-10: o convite pelo Brevo leva [Teste]');

-- ============================================================================
-- Limpeza: eventos do Google cancelados sem avisos
-- ============================================================================
insert into public.agenda_event_mirrors (event_id, provider, external_id, status)
select e.id, 'GOOGLE', 'evento-google-1', 'SINCRONIZADO'
  from public.agenda_events e
 where e.lab_id = (select valor from tmp_v where nome = 'lab')::uuid and e.starts_at > now();
insert into tmp_v select 'emails_antes', (select count(*) from public.email_outbox)::text;

set local role service_role;
insert into tmp_v select 'lista', public._sandbox_purge_list((select valor from tmp_v where nome = 'teste')::uuid)::text;
reset role;
select is(((select valor from tmp_v where nome = 'lista')::jsonb ->> 'eventos_google')::int, 1,
  'T-MT4-11: o evento que estava no Google é cancelado para o agenda-sync cancelar lá');
select ok((select bool_and(cancelled) from public.agenda_events e
  where e.lab_id = (select valor from tmp_v where nome = 'lab')::uuid and e.starts_at > now()),
  'T-MT4-12: o evento fica cancelado');
select is((select count(*) from public.email_outbox)::text, (select valor from tmp_v where nome = 'emails_antes'),
  'T-MT4-13: cancelar na limpeza não manda e-mail a ninguém');
select is(jsonb_array_length((select valor from tmp_v where nome = 'lista')::jsonb -> 'usuarios'), 6,
  'T-MT4-14: a lista traz as contas, para a função revogar o Google delas');

select * from finish();
rollback;
