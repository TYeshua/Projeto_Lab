-- Fase 2A — Bloco B: datas e meses, marcos, hierarquia, dependências, avanço e retrato.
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

-- Plano de 04 (Projeto A), em rascunho, vigência 01/09/2026 a 31/08/2027.
insert into public.work_plans (id, project_id, researcher_id, title, status, start_date, end_date)
values ('2b000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000004', 'Plano do cronograma com Gantt', 'DRAFT',
        '2026-09-01', '2027-08-31');
-- Outro plano (de 05), para testar referências entre planos.
insert into public.work_plans (id, project_id, researcher_id, title, status, start_date, end_date)
values ('2b000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000005', 'Outro plano', 'DRAFT', '2026-09-01', '2027-08-31');

-- ============================================================================
-- T-DB-2A-B1: datas são a fonte; meses calculados (e o inverso para quem só tem meses)
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position, start_date, end_date)
     values ('2b000000-0000-0000-0000-0000000000a1', '2b000000-0000-0000-0000-000000000001',
             'Fase de modelagem', 'METHODOLOGY', 1, 1, 1, '2026-10-15', '2027-01-10') $$,
  'T-DB-2A-B1a: o dono do plano cria atividade com datas'
);
select results_eq(
  $$ select start_month, end_month from public.schedule_activities
      where id = '2b000000-0000-0000-0000-0000000000a1' $$,
  $$ values (2::smallint, 5::smallint) $$,
  'T-DB-2A-B1b: meses calculados das datas (outubro = mês 2, janeiro = mês 5)'
);
select lives_ok(
  $$ insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
     values ('2b000000-0000-0000-0000-0000000000a2', '2b000000-0000-0000-0000-000000000001',
             'Atividade só com meses', 'METHODOLOGY', 3, 4, 2) $$,
  'T-DB-2A-B1c: atividade só com meses ainda é aceita'
);
select results_eq(
  $$ select start_date, end_date from public.schedule_activities
      where id = '2b000000-0000-0000-0000-0000000000a2' $$,
  $$ values ('2026-11-01'::date, '2026-12-31'::date) $$,
  'T-DB-2A-B1d: datas calculadas dos meses (do primeiro ao último dia)'
);
-- Vigência no meio do mês: as datas calculadas dos meses ficam presas a ela.
select pg_temp.sair();
update public.work_plans set start_date = '2026-09-15', end_date = '2027-09-14'
 where id = '2b000000-0000-0000-0000-000000000002';
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('2b000000-0000-0000-0000-0000000000c5', '2b000000-0000-0000-0000-000000000002',
        'Primeiro e último mês', 'METHODOLOGY', 1, 13, 1);
select results_eq(
  $$ select start_date, end_date from public.schedule_activities
      where id = '2b000000-0000-0000-0000-0000000000c5' $$,
  $$ values ('2026-09-15'::date, '2027-09-14'::date) $$,
  'T-DB-2A-B1j: vigência no meio do mês — datas não passam do início nem do fim dela'
);
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position, start_date, end_date, is_milestone)
     values ('2b000000-0000-0000-0000-0000000000a3', '2b000000-0000-0000-0000-000000000001',
             'Qualificação', 'INSTITUTIONAL', 1, 1, 3, '2027-03-20', '2027-04-30', true) $$,
  'T-DB-2A-B1e: marco é aceito'
);
select is(
  (select end_date from public.schedule_activities where id = '2b000000-0000-0000-0000-0000000000a3'),
  '2027-03-20'::date,
  'T-DB-2A-B1f: marco termina no mesmo dia em que começa'
);
select throws_ok(
  $$ insert into public.schedule_activities (plan_id, title, category, start_month, end_month, position, start_date, end_date)
     values ('2b000000-0000-0000-0000-000000000001', 'Invertida', 'METHODOLOGY', 1, 1, 9,
             '2027-01-10', '2026-12-01') $$,
  'P0001',
  'O fim da atividade precisa ser igual ou posterior ao início.',
  'T-DB-2A-B1g: fim antes do início é recusado'
);
select lives_ok(
  $$ update public.work_plans set start_date = '2026-08-01' where id = '2b000000-0000-0000-0000-000000000001' $$,
  'T-DB-2A-B1h: o início da vigência muda'
);
select results_eq(
  $$ select start_month, end_month from public.schedule_activities
      where id = '2b000000-0000-0000-0000-0000000000a1' $$,
  $$ values (3::smallint, 6::smallint) $$,
  'T-DB-2A-B1i: os meses das atividades acompanham o novo início da vigência'
);
update public.work_plans set start_date = '2026-09-01' where id = '2b000000-0000-0000-0000-000000000001';

-- ============================================================================
-- T-DB-2A-B2: hierarquia
-- ============================================================================
select lives_ok(
  $$ insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position, start_date, end_date, parent_id, level)
     values ('2b000000-0000-0000-0000-0000000000b1', '2b000000-0000-0000-0000-000000000001',
             'Revisão curta', 'METHODOLOGY', 1, 1, 1, '2026-10-15', '2026-10-24',
             '2b000000-0000-0000-0000-0000000000a1', 'ETAPA'),
            ('2b000000-0000-0000-0000-0000000000b2', '2b000000-0000-0000-0000-000000000001',
             'Implementação longa', 'METHODOLOGY', 1, 1, 2, '2026-11-01', '2026-11-30',
             '2b000000-0000-0000-0000-0000000000a1', 'ETAPA') $$,
  'T-DB-2A-B2a: filhas dentro de uma atividade'
);
select throws_ok(
  $$ insert into public.schedule_activities (plan_id, title, category, start_month, end_month, position, parent_id, level)
     values ('2b000000-0000-0000-0000-000000000001', 'Filha de outro plano', 'METHODOLOGY', 1, 1, 9,
             '2b000000-0000-0000-0000-0000000000c9', 'ETAPA') $$,
  'P0001',
  'A atividade só pode ficar dentro de outra atividade do mesmo plano.',
  'T-DB-2A-B2b: pai de outro plano (ou inexistente) é recusado'
);
set constraints all immediate;
select throws_ok(
  $$ update public.schedule_activities set parent_id = '2b000000-0000-0000-0000-0000000000b1'
      where id = '2b000000-0000-0000-0000-0000000000a1' $$,
  'P0001',
  'A atividade não pode ficar dentro dela mesma (ciclo na hierarquia).',
  'T-DB-2A-B2c: ciclo na hierarquia é recusado'
);
set constraints all deferred;
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-B3: dependências
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into public.schedule_dependencies (id, plan_id, predecessor_id, successor_id)
     values ('2b000000-0000-0000-0000-0000000000d1', '2b000000-0000-0000-0000-000000000001',
             '2b000000-0000-0000-0000-0000000000b1', '2b000000-0000-0000-0000-0000000000b2') $$,
  'T-DB-2A-B3a: o dono liga duas atividades'
);
select is(
  (select kind from public.schedule_dependencies where id = '2b000000-0000-0000-0000-0000000000d1'),
  'FS',
  'T-DB-2A-B3b: o tipo padrão é FS (termina para começar)'
);
set constraints all immediate;
select throws_ok(
  $$ insert into public.schedule_dependencies (plan_id, predecessor_id, successor_id)
     values ('2b000000-0000-0000-0000-000000000001',
             '2b000000-0000-0000-0000-0000000000b2', '2b000000-0000-0000-0000-0000000000b1') $$,
  'P0001',
  'As dependências do cronograma formam um ciclo.',
  'T-DB-2A-B3c: ciclo nas dependências é recusado'
);
set constraints all deferred;
select pg_temp.sair();

insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('2b000000-0000-0000-0000-0000000000c1', '2b000000-0000-0000-0000-000000000002',
        'Atividade do outro plano', 'METHODOLOGY', 1, 2, 1);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ insert into public.schedule_dependencies (plan_id, predecessor_id, successor_id)
     values ('2b000000-0000-0000-0000-000000000001',
             '2b000000-0000-0000-0000-0000000000b1', '2b000000-0000-0000-0000-0000000000c1') $$,
  'P0001',
  'A dependência precisa ligar duas atividades do mesmo plano.',
  'T-DB-2A-B3d: dependência entre planos é recusada'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ insert into public.schedule_dependencies (plan_id, predecessor_id, successor_id)
     values ('2b000000-0000-0000-0000-000000000001',
             '2b000000-0000-0000-0000-0000000000a2', '2b000000-0000-0000-0000-0000000000a3') $$,
  '42501',
  null,
  'T-DB-2A-B3e: quem não é dono do plano não cria dependência'
);
select is(
  (select count(*)::int from public.schedule_dependencies
    where plan_id = '2b000000-0000-0000-0000-000000000001'),
  0,
  'T-DB-2A-B3f: e não vê as dependências de um plano que não pode ver'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-B4: avanço — folhas pelo progresso validado, pai pela média ponderada
-- ============================================================================
insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('2b000000-0000-0000-0000-0000000000e1', '2b000000-0000-0000-0000-000000000001',
        '2026-10-12', '2026-10-18', '2026-10-17');
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status)
values ('2b000000-0000-0000-0000-0000000000f1', '2b000000-0000-0000-0000-0000000000e1',
        '2b000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
        'Revisão concluída.', 'SUBMITTED');
insert into public.report_activities (report_id, activity_id, reported_progress)
values ('2b000000-0000-0000-0000-0000000000f1', '2b000000-0000-0000-0000-0000000000b1', 100);

select is(
  (select percent_complete from public.schedule_activities where id = '2b000000-0000-0000-0000-0000000000b1'),
  0::smallint,
  'T-DB-2A-B4a: relatório enviado (não validado) não conta'
);
update public.periodic_reports set status = 'VALIDATED' where id = '2b000000-0000-0000-0000-0000000000f1';
select is(
  (select percent_complete from public.schedule_activities where id = '2b000000-0000-0000-0000-0000000000b1'),
  100::smallint,
  'T-DB-2A-B4b: com o relatório validado, a folha fica em 100%'
);
-- Filhas: 10 dias a 100% e 30 dias a 0% → pai em 25%.
select is(
  (select percent_complete from public.schedule_activities where id = '2b000000-0000-0000-0000-0000000000a1'),
  25::smallint,
  'T-DB-2A-B4c: o pai é a média das filhas ponderada pela duração'
);

-- ============================================================================
-- T-DB-2A-B5: retrato da versão com a estrutura nova, sem o avanço
-- ============================================================================
select is(
  (select count(*)::int from jsonb_array_elements(
     public.build_plan_snapshot('2b000000-0000-0000-0000-000000000001') -> 'dependencies')),
  1,
  'T-DB-2A-B5a: as dependências entram no retrato'
);
select is(
  (select a ->> 'parent_id' from jsonb_array_elements(
     public.build_plan_snapshot('2b000000-0000-0000-0000-000000000001') -> 'activities') a
    where a ->> 'id' = '2b000000-0000-0000-0000-0000000000b1'),
  '2b000000-0000-0000-0000-0000000000a1',
  'T-DB-2A-B5b: a hierarquia entra no retrato'
);
select ok(
  not exists (
    select 1 from jsonb_array_elements(
      public.build_plan_snapshot('2b000000-0000-0000-0000-000000000001') -> 'activities') a
    where a ? 'percent_complete'
  ),
  'T-DB-2A-B5c: o avanço fica fora do retrato (não gera diferença entre versões)'
);

-- ============================================================================
-- T-DB-2A-B6: atividades antigas recebem datas a partir dos meses
-- ============================================================================
-- As checagens adiadas pendentes rodam agora (o ALTER TABLE não roda com elas na fila).
set constraints all immediate;
alter table public.schedule_activities disable trigger trg_schedule_activities_rules;
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('2b000000-0000-0000-0000-0000000000a9', '2b000000-0000-0000-0000-000000000001',
        'Atividade de antes do Bloco B', 'METHODOLOGY', 12, 12, 9);
alter table public.schedule_activities enable trigger trg_schedule_activities_rules;
select is(public._datas_das_atividades_antigas(), 1, 'T-DB-2A-B6a: a migração preenche as datas');
select results_eq(
  $$ select start_date, end_date from public.schedule_activities
      where id = '2b000000-0000-0000-0000-0000000000a9' $$,
  $$ values ('2027-08-01'::date, '2027-08-31'::date) $$,
  'T-DB-2A-B6b: mês 12 vira agosto inteiro'
);
select is(public._datas_das_atividades_antigas(), 0, 'T-DB-2A-B6c: rodar de novo não muda nada');

select * from finish();
rollback;
