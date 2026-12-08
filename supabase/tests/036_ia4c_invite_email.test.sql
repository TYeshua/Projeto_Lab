-- Fase 2A — IA-4c: convite por e-mail (preparo no banco; o envio é pela função conexoes-oauth).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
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

-- Seed: 01 coordena o lab 10..01 (projeto 20..01; 04 pesquisador).
insert into public.invites (id, project_id, code, role, expires_at, created_by)
values ('36000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
        'ConviteTeste23', 'RESEARCHER', now() + interval '7 days', '00000000-0000-0000-0000-000000000001'),
       ('36000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
        'ConviteVencido', 'RESEARCHER', now() - interval '1 day', '00000000-0000-0000-0000-000000000001');
create temp table tmp_v (valor jsonb);
grant select, insert on tmp_v to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.prepare_invite_email('ConviteTeste23', 1) $$, '42501', null,
  'T-2A-IA4c-01: pesquisador não envia convite do projeto');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok($$ select public.prepare_invite_email('ConviteTeste23', 1) $$, '42501', null,
  'T-2A-IA4c-02: coordenação sem a segunda etapa também não');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
insert into tmp_v values (public.prepare_invite_email('ConviteTeste23', 3));
select throws_ok($$ select public.prepare_invite_email('ConviteVencido', 1) $$, 'P0001',
  'Este convite já não vale (vencido, revogado ou esgotado). Gere um convite novo.',
  'T-2A-IA4c-03: convite vencido não é enviado');
select throws_ok($$ select public.prepare_invite_email('ConviteTeste23', 21) $$, 'P0001',
  'Envie para 1 a 20 e-mails de cada vez.', 'T-2A-IA4c-04: no máximo 20 por vez');
select pg_temp.sair();

select is(
  (select array_agg(k order by k) from tmp_v, jsonb_object_keys(valor) k),
  array['code', 'expires_at', 'inviter_name', 'lab_name', 'project_code', 'project_title', 'role', 'timezone'],
  'T-2A-IA4c-05: devolve só o que vai no texto do e-mail'
);
select is(
  (select new_data from public.audit_log where action = 'CONVITE_POR_EMAIL'),
  '{"quantidade": 3}'::jsonb,
  'T-2A-IA4c-06: o registro guarda a quantidade, nunca os e-mails'
);

-- Limite diário de 100
insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
values ('invites', '36000000-0000-0000-0000-000000000001', 'CONVITE_POR_EMAIL',
        '00000000-0000-0000-0000-000000000001', '{"quantidade": 96}');
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.prepare_invite_email('ConviteTeste23', 2) $$, 'P0001',
  'Limite de 100 convites por e-mail por dia atingido. Tente amanhã.',
  'T-2A-IA4c-07: limite de 100 por dia');
select lives_ok($$ select public.prepare_invite_email('ConviteTeste23', 1) $$,
  'T-2A-IA4c-08: dentro do limite, envia');
select pg_temp.sair();

select * from finish();
rollback;
