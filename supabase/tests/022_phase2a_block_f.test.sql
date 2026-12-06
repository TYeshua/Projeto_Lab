-- Fase 2A — Bloco F: saída com data e motivo, histórico na reativação, vínculos antigos,
-- consentimento de contato e banco de egressos.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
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

create function pg_temp.hoje() returns date language sql as $$
  select (now() at time zone 'America/Belem')::date
$$;
grant execute on function pg_temp.hoje() to authenticated;

-- Seed: 01 coordena o Lab A; 02 coordena o Lab B; 03 revisor ativo (vínculo 30..01);
-- 04 pesquisadora ativa (30..02, plano DRAFT); 05 pesquisador ativo (30..03, plano DRAFT).
-- 03 orienta 04 no Projeto A.
insert into public.mentorships (project_id, mentor_id, mentee_id)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
        '00000000-0000-0000-0000-000000000004');

-- ============================================================================
-- T-DB-2A-F1: saída exige data e motivo e guarda quem orientava
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select public.remove_member('30000000-0000-0000-0000-000000000002', null, 'CONCLUSAO') $$,
  'P0001',
  'Informe a data e o motivo da saída.',
  'T-DB-2A-F1a: saída sem data é recusada'
);
select throws_ok(
  $$ select public.remove_member('30000000-0000-0000-0000-000000000002', pg_temp.hoje() + 1, 'CONCLUSAO') $$,
  'P0001',
  'A data de saída não pode ser no futuro.',
  'T-DB-2A-F1b: saída no futuro é recusada'
);
select throws_ok(
  $$ select public.remove_member('30000000-0000-0000-0000-000000000002', '2000-01-01', 'CONCLUSAO') $$,
  'P0001',
  'A data de saída não pode ser anterior à entrada no projeto.',
  'T-DB-2A-F1c: saída antes da entrada é recusada'
);
select is(
  (public.remove_member('30000000-0000-0000-0000-000000000002', pg_temp.hoje(), 'CONCLUSAO',
     '  Defendeu o TCC.  ')) ->> 'ok',
  'true',
  'T-DB-2A-F1d: saída com data e motivo'
);
select pg_temp.sair();

select results_eq(
  $$ select status::text, left_at, left_reason::text, left_notes, left_mentor_names
       from public.memberships where id = '30000000-0000-0000-0000-000000000002' $$,
  $$ values ('REMOVED', pg_temp.hoje(), 'CONCLUSAO', 'Defendeu o TCC.', array['Dr. Marcos Vieira']) $$,
  'T-DB-2A-F1e: o vínculo guarda data, motivo, observação e o nome de quem orientava'
);
select is(
  (select count(*)::int from public.mentorships where mentee_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-F1f: as orientações são encerradas na saída'
);

-- ============================================================================
-- T-DB-2A-F2: reativar guarda a saída anterior; sair de novo não apaga o histórico
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ select public.reactivate_member('30000000-0000-0000-0000-000000000002') $$,
  'T-DB-2A-F2a: a coordenação reativa a pessoa'
);
select results_eq(
  $$ select status::text, left_at, left_reason::text from public.memberships
      where id = '30000000-0000-0000-0000-000000000002' $$,
  $$ values ('ACTIVE', null::date, null::text) $$,
  'T-DB-2A-F2b: o vínculo ativo fica sem dados de saída'
);
select results_eq(
  $$ select left_at, left_reason::text, left_notes from public.membership_history
      where membership_id = '30000000-0000-0000-0000-000000000002' $$,
  $$ values (pg_temp.hoje(), 'CONCLUSAO', 'Defendeu o TCC.') $$,
  'T-DB-2A-F2c: a saída anterior fica no histórico'
);
select is(
  (public.remove_member('30000000-0000-0000-0000-000000000002', pg_temp.hoje(), 'TRANSFERENCIA')) ->> 'ok',
  'true',
  'T-DB-2A-F2d: sair de novo, com outro motivo'
);
select is(
  (select count(*)::int from public.membership_history
    where membership_id = '30000000-0000-0000-0000-000000000002'),
  1,
  'T-DB-2A-F2e: o histórico continua com a primeira saída'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from public.membership_history),
  0,
  'T-DB-2A-F2f: o histórico não é visível para quem não coordena'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-F3: saída pelo próprio perfil
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select lives_ok(
  $$ select public.leave_project('20000000-0000-0000-0000-000000000001') $$,
  'T-DB-2A-F3a: o pesquisador sai do projeto'
);
select pg_temp.sair();
select results_eq(
  $$ select left_at, left_reason::text, left_notes from public.memberships
      where id = '30000000-0000-0000-0000-000000000003' $$,
  $$ values (pg_temp.hoje(), 'OUTRO', 'Saiu pelo próprio perfil.') $$,
  'T-DB-2A-F3b: a saída pelo perfil fica registrada'
);

-- Pedido pendente que desiste não vira egresso.
insert into public.memberships (id, project_id, user_id, role, status)
values ('2f000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002',
        '00000000-0000-0000-0000-000000000004', 'RESEARCHER', 'PENDING');
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ select public.leave_project('20000000-0000-0000-0000-000000000002') $$,
  'T-DB-2A-F3c: quem ainda estava pendente pode desistir'
);
select pg_temp.sair();
select is(
  (select left_at from public.memberships where id = '2f000000-0000-0000-0000-000000000001'),
  null,
  'T-DB-2A-F3d: desistência de pedido pendente não tem data de saída'
);

-- ============================================================================
-- T-DB-2A-F4: vínculos antigos (antes do Bloco F)
-- ============================================================================
insert into public.memberships (id, project_id, user_id, role, status)
values
  ('2f000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000005', 'RESEARCHER', 'ACTIVE'),
  ('2f000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000003', 'RESEARCHER', 'PENDING');
update public.memberships set status = 'REMOVED'
 where id in ('2f000000-0000-0000-0000-0000000000a1', '2f000000-0000-0000-0000-0000000000a2');
select is(public._preencher_saidas_antigas(), 1, 'T-DB-2A-F4a: só o vínculo que chegou a ficar ativo recebe data');
select isnt(
  (select left_at from public.memberships where id = '2f000000-0000-0000-0000-0000000000a1'),
  null,
  'T-DB-2A-F4b: ex-membro ativo ganha a data de saída'
);
select is(
  (select left_at from public.memberships where id = '2f000000-0000-0000-0000-0000000000a2'),
  null,
  'T-DB-2A-F4c: pedido recusado não vira egresso'
);
select is(public._preencher_saidas_antigas(), 0, 'T-DB-2A-F4d: rodar de novo não muda nada');

-- ============================================================================
-- T-DB-2A-F5: banco de egressos, contato com consentimento e exportação
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.lab_alumni('10000000-0000-0000-0000-000000000001')),
  2,
  'T-DB-2A-F5a: o Lab A tem 2 egressos (a pesquisadora que concluiu e o que saiu pelo perfil)'
);
select is(
  (select contact_email from public.lab_alumni('10000000-0000-0000-0000-000000000001')
    where profile_id = '00000000-0000-0000-0000-000000000004'),
  null,
  'T-DB-2A-F5b: sem consentimento, o contato não aparece'
);
select is(
  (select previous_exits from public.lab_alumni('10000000-0000-0000-0000-000000000001')
    where profile_id = '00000000-0000-0000-0000-000000000004'),
  1,
  'T-DB-2A-F5c: a ficha conta a saída anterior'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into public.profile_private (profile_id, alumni_contact_consent)
values ('00000000-0000-0000-0000-000000000004', true)
on conflict (profile_id) do update set alumni_contact_consent = true;
select throws_ok(
  $$ select * from public.lab_alumni('10000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'T-DB-2A-F5d: quem não coordena não abre o banco de egressos'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select isnt(
  (select contact_email from public.lab_alumni('10000000-0000-0000-0000-000000000001')
    where profile_id = '00000000-0000-0000-0000-000000000004'),
  null,
  'T-DB-2A-F5e: com consentimento, o e-mail aparece para a coordenação'
);
select is(
  jsonb_array_length(public.export_lab_alumni('10000000-0000-0000-0000-000000000001')),
  2,
  'T-DB-2A-F5f: a exportação devolve as mesmas linhas'
);
select pg_temp.sair();

select is(
  (select (new_data ->> 'linhas')::int from public.audit_log
    where action = 'EGRESSOS_EXPORTADOS' and actor_id = '00000000-0000-0000-0000-000000000001'),
  2,
  'T-DB-2A-F5g: a exportação fica em audit_log'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select results_eq(
  $$ select project_id from public.lab_alumni('10000000-0000-0000-0000-000000000002') $$,
  $$ values ('20000000-0000-0000-0000-000000000002'::uuid) $$,
  'T-DB-2A-F5h: o Lab B vê só o próprio egresso, nunca os do Lab A'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok(
  $$ select * from public.lab_alumni('10000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'T-DB-2A-F5i: sem a segunda etapa, a coordenação não abre o banco de egressos'
);
select pg_temp.sair();

select * from finish();
rollback;
