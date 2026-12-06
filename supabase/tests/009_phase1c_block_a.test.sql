-- Fase 1C — Bloco A: níveis acadêmicos, convites em escala, gestão de membros por RPC,
-- sair do projeto, geração de prazos no servidor, fuso do laboratório e isolamento entre 3 labs.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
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

create function pg_temp.criar_usuario(p_id uuid, p_email text, p_nome text, p_nivel text default null)
returns void language plpgsql as $$
declare
  v_meta jsonb := jsonb_build_object('full_name', p_nome);
begin
  if p_nivel is not null then
    v_meta := v_meta || jsonb_build_object('academic_level', p_nivel);
  end if;
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
    p_email, '', now(), '{}', v_meta, now(), now(), '', '', '', ''
  );
end;
$$;

-- ============================================================================
-- T-DB-1C-A1: academic_level só é alterado pelo próprio usuário + handle_new_user + Lattes
-- ============================================================================
select pg_temp.criar_usuario('1c000000-0000-0000-0000-000000000001', 'a1.ic@lab.local', 'Aluna IC', 'IC');
select pg_temp.criar_usuario('1c000000-0000-0000-0000-000000000002', 'a1.mest@lab.local', 'Aluno Mestrado', null);

select is(
  (select academic_level::text from public.profiles where id = '1c000000-0000-0000-0000-000000000001'),
  'IC',
  'T-DB-1C-A1a: handle_new_user grava academic_level vindo de raw_user_meta_data'
);

-- Coordenadora do Lab A tenta alterar o nível de outro usuário: RLS filtra (0 linhas alteradas)
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
update public.profiles
   set academic_level = 'DOUTORADO'
 where id = '1c000000-0000-0000-0000-000000000001';
select pg_temp.sair();

select is(
  (select academic_level::text from public.profiles where id = '1c000000-0000-0000-0000-000000000001'),
  'IC',
  'T-DB-1C-A1b: coordenação não consegue alterar o nível acadêmico de outra pessoa'
);

-- O próprio usuário altera seu nível e Lattes válido
select pg_temp.entrar('1c000000-0000-0000-0000-000000000002');
select lives_ok(
  $$ update public.profiles
        set academic_level = 'MESTRADO',
            lattes_url = 'https://lattes.cnpq.br/1234567890123456'
      where id = '1c000000-0000-0000-0000-000000000002' $$,
  'T-DB-1C-A1c: o próprio usuário atualiza seu nível acadêmico e Lattes válido'
);
select throws_ok(
  $$ update public.profiles
        set lattes_url = 'https://example.com/falso'
      where id = '1c000000-0000-0000-0000-000000000002' $$,
  'P0001',
  'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.',
  'T-DB-1C-A1d: link do Lattes fora de lattes.cnpq.br é recusado'
);
select pg_temp.sair();

select is(
  (select academic_level::text from public.profiles where id = '1c000000-0000-0000-0000-000000000002'),
  'MESTRADO',
  'T-DB-1C-A1e: nível gravado corretamente pelo próprio usuário'
);

-- ============================================================================
-- T-DB-1C-A2: convite auto_approve, revogar, max_uses=500 e approve_pending_members
-- ============================================================================
select pg_temp.criar_usuario('1c000000-0000-0000-0000-000000000003', 'a2.auto@lab.local', 'Entrada Direta', 'DOUTORADO');
select pg_temp.criar_usuario('1c000000-0000-0000-0000-000000000004', 'a2.pend1@lab.local', 'Pendente 1', 'IC');
select pg_temp.criar_usuario('1c000000-0000-0000-0000-000000000005', 'a2.pend2@lab.local', 'Pendente 2', 'POSDOC');
select pg_temp.criar_usuario('1c000000-0000-0000-0000-000000000006', 'a2.rev@lab.local', 'Tentativa Revogado', 'OUTRO');

-- Cria segundo projeto no Lab A para testar escopo de approve_pending_members
insert into public.umbrella_projects (id, lab_id, code, title)
values ('2c000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'PRO-A2', 'Segundo Projeto A');

create temp table tmp_inv (
  auto_code text,
  pend_code text,
  proj2_code text,
  rev_id uuid,
  rev_code text
);
insert into tmp_inv default values;
grant select, update on tmp_inv to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 501, true) $$,
  'P0001', 'O número de usos do convite deve ser de 1 a 500.',
  'T-DB-1C-A2a: max_uses > 500 é recusado'
);

update tmp_inv
   set auto_code = (public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 500, true)).code,
       pend_code = (public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 20, false)).code,
       proj2_code = (public.create_invite('2c000000-0000-0000-0000-000000000002', 'RESEARCHER', 7, 20, false)).code;

with r as (
  select id, code from public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 10, true)
)
update tmp_inv set rev_id = r.id, rev_code = r.code from r;

-- Revisor (não é coordenação nem vice) não revoga nem aprova pendentes
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select throws_ok(
  $$ select public.revoke_invite((select rev_id from tmp_inv)) $$,
  '42501', null, 'T-DB-1C-A2b: revisor não revoga convite'
);
select throws_ok(
  $$ select public.approve_pending_members('20000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'T-DB-1C-A2c: revisor não aprova pendentes em lote'
);

-- Coordenadora revoga o convite
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ select public.revoke_invite((select rev_id from tmp_inv)) $$,
  'T-DB-1C-A2d: coordenação revoga convite sem apagar'
);

-- Usuária entra pelo convite auto_approve → ACTIVE direto
select pg_temp.entrar('1c000000-0000-0000-0000-000000000003');
select is(
  (public.accept_invite((select auto_code from tmp_inv)))->>'status',
  'ACTIVE',
  'T-DB-1C-A2e: convite com auto_approve=true cria participação ACTIVE'
);

-- Usuária entra pelo convite sem auto_approve → PENDING
select pg_temp.entrar('1c000000-0000-0000-0000-000000000004');
select is(
  (public.accept_invite((select pend_code from tmp_inv)))->>'status',
  'PENDING',
  'T-DB-1C-A2f: convite com auto_approve=false cria participação PENDING'
);

-- Outro usuário entra pendente no projeto 2
select pg_temp.entrar('1c000000-0000-0000-0000-000000000005');
select is(
  (public.accept_invite((select proj2_code from tmp_inv)))->>'status',
  'PENDING',
  'T-DB-1C-A2g: convite no projeto 2 cria participação PENDING lá'
);

-- Convite revogado retorna mensagem genérica
select pg_temp.entrar('1c000000-0000-0000-0000-000000000006');
select throws_ok(
  $$ select public.accept_invite((select rev_code from tmp_inv)) $$,
  'P0001', 'Convite inválido ou expirado.',
  'T-DB-1C-A2h: convite revogado é recusado com mensagem genérica'
);

-- approve_pending_members no projeto 1 aprova só projeto 1
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  public.approve_pending_members('20000000-0000-0000-0000-000000000001'),
  1,
  'T-DB-1C-A2i: approve_pending_members aprova apenas os pendentes do projeto alvo'
);
select pg_temp.sair();

select is(
  (select status::text from public.memberships
   where project_id = '2c000000-0000-0000-0000-000000000002'
     and user_id = '1c000000-0000-0000-0000-000000000005'),
  'PENDING',
  'T-DB-1C-A2j: pendente do projeto 2 continua PENDING'
);

-- ============================================================================
-- T-DB-1C-A3: remove_member, set_member_role, reactivate_member e bloqueio de UPDATE direto
-- ============================================================================
-- Pesquisadora A1 (0000...0004) tem plano 4000...0001; colocamos em APPROVED para testar bloqueio
update public.work_plans
   set status = 'APPROVED', report_frequency = 'WEEKLY', due_weekday = 4
 where id = '40000000-0000-0000-0000-000000000001';

-- Orientação envolvendo 1c00...0003 (mentor) -> 1c00...0004 (mentee)
insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
values (
  '20000000-0000-0000-0000-000000000001',
  '1c000000-0000-0000-0000-000000000003',
  '1c000000-0000-0000-0000-000000000004',
  '00000000-0000-0000-0000-000000000001'
);

create temp table tmp_mem as
select
  (select id from public.memberships where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-000000000004') as m_a1,
  (select id from public.memberships where project_id = '20000000-0000-0000-0000-000000000001' and user_id = '1c000000-0000-0000-0000-000000000003') as m_sem_plano;
grant select on tmp_mem to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ update public.memberships set role = 'REVIEWER' where id = (select m_sem_plano from tmp_mem) $$,
  '42501', null,
  'T-DB-1C-A3a: UPDATE direto em memberships é recusado (revogado)'
);

select is(
  (public.remove_member((select m_a1 from tmp_mem), (now() at time zone 'America/Belem')::date, 'CONCLUSAO'))->>'ok',
  'false',
  'T-DB-1C-A3b: remove_member recusa quando há plano APPROVED'
);
select is(
  jsonb_array_length((public.remove_member((select m_a1 from tmp_mem), (now() at time zone 'America/Belem')::date, 'CONCLUSAO'))->'planos_ativos'),
  1,
  'T-DB-1C-A3c: remove_member devolve a lista de planos ativos'
);

select lives_ok(
  $$ select public.set_member_role((select m_sem_plano from tmp_mem), 'REVIEWER') $$,
  'T-DB-1C-A3d: set_member_role alterna papel para REVIEWER'
);

select is(
  (public.remove_member((select m_sem_plano from tmp_mem), (now() at time zone 'America/Belem')::date, 'CONCLUSAO'))->>'ok',
  'true',
  'T-DB-1C-A3e: remove_member remove membro sem plano ativo'
);

select pg_temp.sair();
select is(
  (select count(*)::int from public.mentorships where mentor_id = '1c000000-0000-0000-0000-000000000003'),
  0,
  'T-DB-1C-A3f: remove_member encerra orientações em que a pessoa era orientadora'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$ select public.reactivate_member((select m_sem_plano from tmp_mem)) $$,
  'T-DB-1C-A3g: reactivate_member devolve membro para ACTIVE'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-1C-A4: leave_project
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.leave_project('20000000-0000-0000-0000-000000000001') $$,
  'P0001', 'Peça à coordenação para encerrar seu plano antes de sair.',
  'T-DB-1C-A4a: leave_project recusa quando há plano APPROVED'
);

select pg_temp.entrar('1c000000-0000-0000-0000-000000000003');
select lives_ok(
  $$ select public.leave_project('20000000-0000-0000-0000-000000000001') $$,
  'T-DB-1C-A4b: leave_project permite sair sem plano ativo'
);
select pg_temp.sair();

select is(
  (select status::text from public.memberships where id = (select m_sem_plano from tmp_mem)),
  'REMOVED',
  'T-DB-1C-A4c: leave_project marca vínculo como REMOVED'
);

-- ============================================================================
-- T-DB-1C-A5: assinatura antiga de approve_plan removida + geração no servidor + preview_plan_slots
-- ============================================================================
select is(
  (select count(*)::int from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'approve_plan' and p.pronargs = 6),
  0,
  'T-DB-1C-A5a: assinatura antiga de approve_plan (6 argumentos com p_slots) não existe mais'
);

select is(
  (select count(*)::int from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'approve_plan' and p.pronargs = 5),
  1,
  'T-DB-1C-A5b: nova assinatura de approve_plan (5 argumentos) existe'
);

update public.work_plans
   set status = 'SUBMITTED',
       start_date = '2026-09-01',
       end_date = '2026-10-31',
       report_frequency = null,
       due_weekday = null,
       due_day_of_month = null
 where id = '40000000-0000-0000-0000-000000000002';

-- Pesquisador não chama preview_plan_slots
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ select * from public.preview_plan_slots('40000000-0000-0000-0000-000000000002', 'MONTHLY', 10::smallint) $$,
  '42501', null,
  'T-DB-1C-A5c: dono não chama preview_plan_slots'
);

-- Coordenadora chama preview_plan_slots e approve_plan (slots no servidor)
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.preview_plan_slots('40000000-0000-0000-0000-000000000002', 'MONTHLY', 10::smallint)),
  2,
  'T-DB-1C-A5d: preview_plan_slots devolve os 2 prazos mensais esperados'
);
select is(
  (public.approve_plan('40000000-0000-0000-0000-000000000002', 'MONTHLY', null, 10::smallint, false))->>'slots',
  '2',
  'T-DB-1C-A5e: approve_plan gera os slots no servidor'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-1C-A6: fuso horário do laboratório, plan_today e envio às 22h de Belém no dia do prazo
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ update public.laboratories set timezone = 'Terra/Narnia' where id = '10000000-0000-0000-0000-000000000001' $$,
  'P0001', 'Fuso horário inválido.',
  'T-DB-1C-A6a: fuso inválido é recusado'
);
select lives_ok(
  $$ update public.laboratories set timezone = 'America/Manaus' where id = '10000000-0000-0000-0000-000000000001' $$,
  'T-DB-1C-A6b: coordenação altera fuso para fuso válido'
);

-- Pesquisador tenta alterar fuso: RLS não permite (0 linhas)
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
update public.laboratories set timezone = 'America/Sao_Paulo' where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.sair();
select is(
  (select timezone from public.laboratories where id = '10000000-0000-0000-0000-000000000001'),
  'America/Manaus',
  'T-DB-1C-A6c: pesquisador não altera o fuso do laboratório'
);

-- plan_today muda com o fuso (Etc/GMT+12 = UTC-12 vs Pacific/Kiritimati = UTC+14 => 26h de diferença, sempre datas distintas)
update public.laboratories set timezone = 'Etc/GMT+12' where id = '10000000-0000-0000-0000-000000000001';
create temp table tmp_today as select public.plan_today('40000000-0000-0000-0000-000000000001') as d1;
update public.laboratories set timezone = 'Pacific/Kiritimati' where id = '10000000-0000-0000-0000-000000000001';
select ok(
  public.plan_today('40000000-0000-0000-0000-000000000001') <> (select d1 from tmp_today),
  'T-DB-1C-A6d: plan_today muda conforme o fuso do laboratório'
);

-- Envio às 22h de Belém no dia do prazo (2026-10-10 22:00-03 = 2026-10-11 01:00+00) conta como no prazo
update public.laboratories set timezone = 'America/Belem' where id = '10000000-0000-0000-0000-000000000001';
select is(
  public.plan_date_at('40000000-0000-0000-0000-000000000001', timestamptz '2026-10-11 01:00:00+00'),
  date '2026-10-10',
  'T-DB-1C-A6e: 22h de Belém (01h UTC do dia seguinte) corresponde à data local do dia do prazo'
);

insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('5c000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '2026-10-05', '2026-10-11', '2026-10-10');
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status, submitted_at)
values (
  '6c000000-0000-0000-0000-000000000001',
  '5c000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000004',
  'Entregue às 22h de Belém.',
  'SUBMITTED',
  timestamptz '2026-10-11 01:00:00+00'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (select (item->>'is_late')::boolean
   from jsonb_array_elements((public.review_queue_page(p_only_late => false))->'items') item
   where item->>'id' = '6c000000-0000-0000-0000-000000000001'),
  false,
  'T-DB-1C-A6f: review_queue_page considera envio às 22h de Belém no dia do prazo como no prazo'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-1C-A7: Isolamento rigoroso entre 3 laboratórios (tabela de casos)
-- ============================================================================
create temp table tmp_labs (
  lab_num int primary key,
  lab_id uuid not null,
  proj_id uuid not null,
  plan_id uuid not null,
  slot_id uuid not null,
  report_id uuid not null,
  invite_id uuid not null,
  member_id uuid not null,
  image_path text not null
);

create temp table tmp_atores (
  ator_id uuid primary key,
  ator_lab int not null,
  rotulo text not null
);

do $$
declare
  v_lab int;
  v_lab_id uuid;
  v_proj_id uuid;
  v_plan_id uuid;
  v_slot_id uuid;
  v_rep_id uuid;
  v_inv_id uuid;
  v_mem_id uuid;
  v_coord uuid;
  v_vice uuid;
  v_rev uuid;
  v_mentor uuid;
  v_res_ic uuid;
  v_res_mest uuid;
  v_res_dout uuid;
  v_res_outro uuid;
  v_img text;
begin
  for v_lab in 1..3 loop
    v_lab_id := format('1c100000-0000-0000-0000-00000000000%s', v_lab)::uuid;
    v_proj_id := format('1c200000-0000-0000-0000-00000000000%s', v_lab)::uuid;
    v_plan_id := format('1c300000-0000-0000-0000-00000000000%s', v_lab)::uuid;
    v_slot_id := format('1c400000-0000-0000-0000-00000000000%s', v_lab)::uuid;
    v_rep_id := format('1c500000-0000-0000-0000-00000000000%s', v_lab)::uuid;
    v_inv_id := format('1c600000-0000-0000-0000-00000000000%s', v_lab)::uuid;
    v_mem_id := format('1c700000-0000-0000-0000-00000000000%s', v_lab)::uuid;

    v_coord := format('1c0%s0000-0000-0000-0000-000000000001', v_lab)::uuid;
    v_vice := format('1c0%s0000-0000-0000-0000-000000000002', v_lab)::uuid;
    v_rev := format('1c0%s0000-0000-0000-0000-000000000003', v_lab)::uuid;
    v_mentor := format('1c0%s0000-0000-0000-0000-000000000004', v_lab)::uuid;
    v_res_ic := format('1c0%s0000-0000-0000-0000-000000000005', v_lab)::uuid;
    v_res_mest := format('1c0%s0000-0000-0000-0000-000000000006', v_lab)::uuid;
    v_res_dout := format('1c0%s0000-0000-0000-0000-000000000007', v_lab)::uuid;
    v_res_outro := format('1c0%s0000-0000-0000-0000-000000000008', v_lab)::uuid;

    perform pg_temp.criar_usuario(v_coord, format('coord.l%s@lab.local', v_lab), format('Coord L%s', v_lab), 'POSDOC');
    perform pg_temp.criar_usuario(v_vice, format('vice.l%s@lab.local', v_lab), format('Vice L%s', v_lab), 'DOUTORADO');
    perform pg_temp.criar_usuario(v_rev, format('rev.l%s@lab.local', v_lab), format('Revisor L%s', v_lab), 'DOUTORADO');
    perform pg_temp.criar_usuario(v_mentor, format('mentor.l%s@lab.local', v_lab), format('Mentor L%s', v_lab), 'POSDOC');
    perform pg_temp.criar_usuario(v_res_ic, format('ic.l%s@lab.local', v_lab), format('IC L%s', v_lab), 'IC');
    perform pg_temp.criar_usuario(v_res_mest, format('mest.l%s@lab.local', v_lab), format('Mest L%s', v_lab), 'MESTRADO');
    perform pg_temp.criar_usuario(v_res_dout, format('dout.l%s@lab.local', v_lab), format('Dout L%s', v_lab), 'DOUTORADO');
    perform pg_temp.criar_usuario(v_res_outro, format('outro.l%s@lab.local', v_lab), format('Outro L%s', v_lab), 'OUTRO');

    insert into public.laboratories (id, name, coordinator_id, vice_coordinator_id)
    values (v_lab_id, format('Laboratório Isolado %s', v_lab), v_coord, v_vice);

    insert into public.umbrella_projects (id, lab_id, code, title)
    values (v_proj_id, v_lab_id, format('ISO-%s', v_lab), format('Projeto Isolado %s', v_lab));

    insert into public.memberships (id, project_id, user_id, role, status) values
      (v_mem_id, v_proj_id, v_res_ic, 'RESEARCHER', 'ACTIVE'),
      (gen_random_uuid(), v_proj_id, v_rev, 'REVIEWER', 'ACTIVE'),
      (gen_random_uuid(), v_proj_id, v_mentor, 'RESEARCHER', 'ACTIVE'),
      (gen_random_uuid(), v_proj_id, v_res_mest, 'RESEARCHER', 'ACTIVE'),
      (gen_random_uuid(), v_proj_id, v_res_dout, 'RESEARCHER', 'ACTIVE'),
      (gen_random_uuid(), v_proj_id, v_res_outro, 'RESEARCHER', 'ACTIVE');

    insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
    values (v_proj_id, v_mentor, v_res_ic, v_coord);

    insert into public.invites (id, project_id, code, role, expires_at, max_uses, created_by)
    values (v_inv_id, v_proj_id, format('LabTst%sAbc234', v_lab + 1), 'RESEARCHER', now() + interval '7 days', 10, v_coord);

    insert into public.work_plans (
      id, project_id, researcher_id, title, status, start_date, end_date,
      report_frequency, due_weekday, require_image
    ) values (
      v_plan_id, v_proj_id, v_res_ic, format('Plano Isolado L%s', v_lab), 'APPROVED',
      current_date - 14, current_date + 30, 'WEEKLY', 4, false
    );

    insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
    values (v_slot_id, v_plan_id, current_date - 7, current_date - 1, current_date - 2);

    insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status)
    values (v_rep_id, v_slot_id, v_plan_id, v_res_ic, format('Relatório confidencial L%s', v_lab), 'SUBMITTED');

    v_img := v_plan_id::text || '/' || v_slot_id::text || '/foto.webp';
    insert into storage.objects (bucket_id, name, owner)
    values ('evidencias', v_img, v_res_ic);

    insert into tmp_labs values (v_lab, v_lab_id, v_proj_id, v_plan_id, v_slot_id, v_rep_id, v_inv_id, v_mem_id, v_img);

    insert into tmp_atores values
      (v_coord, v_lab, format('L%s-coord', v_lab)),
      (v_vice, v_lab, format('L%s-vice', v_lab)),
      (v_rev, v_lab, format('L%s-revisor', v_lab)),
      (v_mentor, v_lab, format('L%s-orientador-posdoc', v_lab)),
      (v_res_ic, v_lab, format('L%s-ic', v_lab)),
      (v_res_mest, v_lab, format('L%s-mestrado', v_lab)),
      (v_res_dout, v_lab, format('L%s-doutorado', v_lab)),
      (v_res_outro, v_lab, format('L%s-outro', v_lab));
  end loop;
end;
$$;

-- Tabela de casos: todos os 24 atores (8 papéis/níveis × 3 labs) × 2 laboratórios alheios = 48 pares
create temp table tmp_casos_isolamento as
select
  a.ator_id,
  a.rotulo,
  a.ator_lab,
  l.lab_num as alvo_lab,
  l.proj_id,
  l.plan_id,
  l.slot_id,
  l.report_id,
  l.invite_id,
  l.member_id,
  l.image_path
from tmp_atores a
join tmp_labs l on l.lab_num <> a.ator_lab
order by a.ator_lab, a.rotulo, l.lab_num;

create temp table tmp_falhas_isolamento (
  caso text not null,
  detalhe text not null
);

do $$
declare
  c record;
  v_cnt int;
  v_ok boolean;
begin
  for c in select * from tmp_casos_isolamento loop
    perform pg_temp.entrar(c.ator_id);

    -- Leituras que devem ser 0 / false
    select count(*)::int into v_cnt from public.work_plans where id = c.plan_id;
    if v_cnt <> 0 then
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'leu work_plans');
    end if;

    select count(*)::int into v_cnt from public.periodic_reports where id = c.report_id;
    if v_cnt <> 0 then
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'leu periodic_reports');
    end if;

    select count(*)::int into v_cnt from public.invites where id = c.invite_id;
    if v_cnt <> 0 then
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'leu invites');
    end if;

    select count(*)::int into v_cnt from public.memberships where id = c.member_id;
    if v_cnt <> 0 then
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'leu memberships');
    end if;

    select count(*)::int into v_cnt
    from storage.objects
    where bucket_id = 'evidencias' and name = c.image_path;
    if v_cnt <> 0 then
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'leu imagem do bucket');
    end if;

    v_ok := public.can_insert_evidence_object(c.plan_id::text || '/' || c.slot_id::text || '/invasor.webp');
    if v_ok then
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'enviou imagem no bucket alheio');
    end if;

    -- Escritas que devem lançar exceção
    begin
      perform public.set_plan_status(c.plan_id, 'SUSPENDED', 'Invasão');
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'alterou plano alheio');
    exception when others then null;
    end;

    begin
      perform public.create_invite(c.proj_id, 'RESEARCHER', 7, 5, false);
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'criou convite alheio');
    exception when others then null;
    end;

    begin
      perform public.revoke_invite(c.invite_id);
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'revogou convite alheio');
    exception when others then null;
    end;

    begin
      perform public.remove_member(c.member_id, (now() at time zone 'America/Belem')::date, 'CONCLUSAO');
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'removeu membro alheio');
    exception when others then null;
    end;

    begin
      insert into public.report_reviews (report_id, reviewer_id, action, comment)
      values (c.report_id, c.ator_id, 'VALIDATE', 'Invasão');
      insert into tmp_falhas_isolamento values (c.rotulo || '->L' || c.alvo_lab, 'revisou relatório alheio');
    exception when others then null;
    end;

    perform pg_temp.sair();
  end loop;
end;
$$;

select is(
  (select count(*)::int from tmp_casos_isolamento),
  48,
  'T-DB-1C-A7a: tabela de casos cobre os 48 pares ator × laboratório alheio (3 labs × 8 papéis/níveis)'
);

select is(
  (select count(*)::int from tmp_falhas_isolamento),
  0,
  'T-DB-1C-A7b: zero vazamentos de leitura ou escrita entre os 3 laboratórios (planos, relatórios, imagens, convites e membros)'
);

select pg_temp.sair();
select * from finish(true);
rollback;
