-- Fase 2A — Bloco D: relatório geral do plano.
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

-- Plano de 04 (seed, 40..01) homologado, vigência 01/09/2026 a 31/08/2027.
update public.work_plans
   set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31'
 where id = '40000000-0000-0000-0000-000000000001';
insert into public.plan_versions (plan_id, version_number, snapshot, approved_by, approved_at)
values ('40000000-0000-0000-0000-000000000001', 1, '{}'::jsonb,
        '00000000-0000-0000-0000-000000000001', '2026-09-01 12:00-03'),
       ('40000000-0000-0000-0000-000000000001', 2, '{}'::jsonb,
        '00000000-0000-0000-0000-000000000001', '2026-09-20 12:00-03');
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('2d000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        'Revisão da literatura', 'METHODOLOGY', 1, 2, 90);
insert into public.mentorships (project_id, mentor_id, mentee_id)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003',
        '00000000-0000-0000-0000-000000000004');

-- Três prazos: um validado (enviado na versão 1), um pendente, um com ajuste pedido.
insert into public.report_slots (id, plan_id, period_start, period_end, due_date) values
  ('2d000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000001', '2026-09-07', '2026-09-13', '2026-09-12'),
  ('2d000000-0000-0000-0000-000000000052', '40000000-0000-0000-0000-000000000001', '2026-09-14', '2026-09-20', '2026-09-19'),
  ('2d000000-0000-0000-0000-000000000053', '40000000-0000-0000-0000-000000000001', '2026-09-21', '2026-09-27', '2026-09-26'),
  ('2d000000-0000-0000-0000-000000000054', '40000000-0000-0000-0000-000000000001', '2026-09-28', '2026-10-04', '2026-10-03');
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status, submitted_at) values
  ('2d000000-0000-0000-0000-0000000000e1', '2d000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000004', 'Li os artigos centrais.', 'SUBMITTED', '2026-09-12 18:00-03'),
  ('2d000000-0000-0000-0000-0000000000e2', '2d000000-0000-0000-0000-000000000052', '40000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000004', 'Rascunho pendente.', 'SUBMITTED', '2026-09-19 18:00-03'),
  ('2d000000-0000-0000-0000-0000000000e3', '2d000000-0000-0000-0000-000000000053', '40000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000004', 'Precisa de ajuste.', 'SUBMITTED', '2026-09-26 18:00-03');
insert into public.report_activities (report_id, activity_id, reported_progress) values
  ('2d000000-0000-0000-0000-0000000000e1', '2d000000-0000-0000-0000-0000000000a1', 40),
  ('2d000000-0000-0000-0000-0000000000e2', '2d000000-0000-0000-0000-0000000000a1', 90);
insert into public.report_evidences (report_id, type, url, caption)
values ('2d000000-0000-0000-0000-0000000000e1', 'EXTERNAL_LINK', 'https://exemplo.example/artigo', 'Artigo lido');
insert into public.report_reviews (report_id, reviewer_id, action, comment, created_at) values
  ('2d000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000003', 'VALIDATE', 'Boa leitura.', '2026-09-14 10:00-03'),
  ('2d000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-000000000003', 'REQUEST_ADJUSTMENT', 'Detalhe o método.', '2026-09-28 10:00-03');

-- Bolsa ativa com valor.
insert into public.scholarships (id, plan_id, profile_id, agency, modality, start_date, end_date)
values ('2d000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000004', 'CNPQ', 'IC_PIBIC', '2026-09-01', '2027-08-31');
insert into public.scholarship_values (scholarship_id, monthly_amount_cents)
values ('2d000000-0000-0000-0000-0000000000b1', 70000);

create temp table tmp_rel (dados jsonb);
grant select, insert on tmp_rel to authenticated;

-- ============================================================================
-- T-DB-2A-D1: o bolsista gera o relatório do próprio plano
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_rel select public.plan_general_report('40000000-0000-0000-0000-000000000001', '2026-10-05');
select pg_temp.sair();

select is(
  (select dados -> 'contagem' from tmp_rel),
  '{"validados": 1, "pendentes": 1, "em_ajuste": 1, "sem_envio": 1, "prazos_vencidos": 4}'::jsonb,
  'T-DB-2A-D1a: contagem de validados, pendentes, em ajuste e sem envio até a data'
);
select is(
  (select jsonb_array_length(dados -> 'relatorios') from tmp_rel),
  1,
  'T-DB-2A-D1b: só o relatório validado entra na linha do tempo'
);
select is(
  (select dados -> 'relatorios' -> 0 ->> 'versao' from tmp_rel),
  '1',
  'T-DB-2A-D1c: o relatório traz a versão do plano homologada à época do envio'
);
select is(
  (select jsonb_array_length(dados -> 'relatorios' -> 0 -> 'revisoes') from tmp_rel),
  1,
  'T-DB-2A-D1d: com os comentários de revisão'
);
select is(
  (select a ->> 'progresso_validado' from tmp_rel, jsonb_array_elements(dados -> 'atividades') a
    where a ->> 'id' = '2d000000-0000-0000-0000-0000000000a1'),
  '40',
  'T-DB-2A-D1e: progresso só de relatório validado (o pendente de 90% não conta)'
);
select is(
  (select dados -> 'orientadores' from tmp_rel),
  '["Dr. Marcos Vieira"]'::jsonb,
  'T-DB-2A-D1f: orientador designado na folha de resumo'
);
select ok(
  (select (dados -> 'bolsa' ->> 'modality') = 'IC_PIBIC'
          and (dados -> 'bolsa' -> 'monthly_amount_cents') = 'null'::jsonb from tmp_rel),
  'T-DB-2A-D1g: o bolsista vê a bolsa, sem o valor'
);
select is(
  (select count(*)::int from public.audit_log
    where action = 'RELATORIO_GERAL_GERADO' and actor_id = '00000000-0000-0000-0000-000000000004'),
  1,
  'T-DB-2A-D1h: a geração fica em audit_log'
);

-- Até antes da validação, o relatório ainda não entra.
delete from tmp_rel;
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_rel select public.plan_general_report('40000000-0000-0000-0000-000000000001', '2026-09-13');
select pg_temp.sair();
select is(
  (select a ->> 'progresso_validado' from tmp_rel, jsonb_array_elements(dados -> 'atividades') a
    where a ->> 'id' = '2d000000-0000-0000-0000-0000000000a1'),
  '0',
  'T-DB-2A-D1i: validação depois da data escolhida não conta no progresso'
);

-- ============================================================================
-- T-DB-2A-D2: coordenação vê o valor; quem não pode ver o plano não gera
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (public.plan_general_report('40000000-0000-0000-0000-000000000001', '2026-10-05') -> 'bolsa' ->> 'monthly_amount_cents'),
  '70000',
  'T-DB-2A-D2a: a coordenação vê o valor da bolsa'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ select public.plan_general_report('40000000-0000-0000-0000-000000000001', '2026-10-05') $$,
  '42501',
  'Você não pode ver este plano.',
  'T-DB-2A-D2b: coordenação de outro laboratório não gera o relatório'
);
select pg_temp.sair();

-- Revisor do projeto sem orientação: vê o plano e os relatórios, não vê a bolsa.
delete from public.mentorships
 where mentor_id = '00000000-0000-0000-0000-000000000003'
   and mentee_id = '00000000-0000-0000-0000-000000000004';
delete from tmp_rel;
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
insert into tmp_rel select public.plan_general_report('40000000-0000-0000-0000-000000000001', '2026-10-05');
select pg_temp.sair();
select ok(
  (select (dados -> 'bolsa') = 'null'::jsonb and jsonb_array_length(dados -> 'relatorios') = 1
     from tmp_rel),
  'T-DB-2A-D2d: a revisão do projeto gera o relatório, mas sem a bolsa (mesma regra da RLS)'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.plan_general_report('40000000-0000-0000-0000-000000000001', '2026-08-01') $$,
  'P0001',
  'A data final do relatório não pode ser anterior ao início da vigência.',
  'T-DB-2A-D2c: data antes da vigência é recusada'
);
select pg_temp.sair();

select * from finish();
rollback;
