-- Testes pgTAP: planos compartilhados (2+ encarregados), atribuição por atividade,
-- demandas, avisos, compromissos e Agenda unificada com isolamento por laboratório.
begin;

select plan(24);

-- Helper para trocar o usuário autenticado na transação
create or replace function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  -- Fase 2A (Bloco A): sessão com a segunda etapa, como a coordenação usa o app.
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
end;
$$;

-- Cria usuários e dois laboratórios isolados
do $$
declare
  v_coord_a uuid := 'e1000000-0000-0000-0000-000000000001';
  v_rev_a   uuid := 'e1000000-0000-0000-0000-000000000002';
  v_res_a1  uuid := 'e1000000-0000-0000-0000-000000000003';
  v_res_a2  uuid := 'e1000000-0000-0000-0000-000000000004';
  v_coord_b uuid := 'e1000000-0000-0000-0000-000000000005';
  v_res_b1  uuid := 'e1000000-0000-0000-0000-000000000006';
  v_lab_a   uuid := 'e2000000-0000-0000-0000-000000000001';
  v_lab_b   uuid := 'e2000000-0000-0000-0000-000000000002';
  v_proj_a  uuid := 'e3000000-0000-0000-0000-000000000001';
  v_proj_b  uuid := 'e3000000-0000-0000-0000-000000000002';
  v_plan_a  uuid := 'e4000000-0000-0000-0000-000000000001';
  v_act_a1  uuid := 'e5000000-0000-0000-0000-000000000001';
  v_act_a2  uuid := 'e5000000-0000-0000-0000-000000000002';
  v_slot_a1 uuid := 'e6000000-0000-0000-0000-000000000001';
begin
  insert into auth.users (id, email, aud, role)
  values
    (v_coord_a, 'coord.a.1e@teste.local', 'authenticated', 'authenticated'),
    (v_rev_a,   'rev.a.1e@teste.local',   'authenticated', 'authenticated'),
    (v_res_a1,  'res.a1.1e@teste.local',  'authenticated', 'authenticated'),
    (v_res_a2,  'res.a2.1e@teste.local',  'authenticated', 'authenticated'),
    (v_coord_b, 'coord.b.1e@teste.local', 'authenticated', 'authenticated'),
    (v_res_b1,  'res.b1.1e@teste.local',  'authenticated', 'authenticated');

  insert into public.profiles (id, full_name, academic_level)
  values
    (v_coord_a, 'Coord Lab A', 'DOUTORADO'),
    (v_rev_a,   'Revisor Lab A', 'POSDOC'),
    (v_res_a1,  'Bolsista Indústria 1', 'IC'),
    (v_res_a2,  'Bolsista Indústria 2', 'MESTRADO'),
    (v_coord_b, 'Coord Lab B', 'DOUTORADO'),
    (v_res_b1,  'Bolsista Lab B', 'IC')
  on conflict (id) do update set full_name = excluded.full_name, academic_level = excluded.academic_level;

  insert into public.laboratories (id, name, institution, coordinator_id, timezone)
  values
    (v_lab_a, 'Lab Indústria A', 'UFPA', v_coord_a, 'America/Belem'),
    (v_lab_b, 'Lab Isolado B',   'UFPA', v_coord_b, 'America/Belem');

  insert into public.umbrella_projects (id, lab_id, code, title, active)
  values
    (v_proj_a, v_lab_a, 'IND-01', 'Projeto Financiado pela Indústria', true),
    (v_proj_b, v_lab_b, 'ISO-01', 'Projeto Isolado B', true);

  insert into public.memberships (project_id, user_id, role, status)
  values
    (v_proj_a, v_rev_a,  'REVIEWER',   'ACTIVE'),
    (v_proj_a, v_res_a1, 'RESEARCHER', 'ACTIVE'),
    (v_proj_a, v_res_a2, 'RESEARCHER', 'ACTIVE'),
    (v_proj_b, v_res_b1, 'RESEARCHER', 'ACTIVE');

  insert into public.work_plans (
    id, project_id, researcher_id, title, status,
    start_date, end_date, report_frequency, due_weekday
  ) values (
    v_plan_a, v_proj_a, v_res_a1, 'Plano Compartilhado de P&D', 'DRAFT',
    current_date - 30, current_date + 150, null, null
  );

  insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
  values
    (v_act_a1, v_plan_a, 'Bancada experimental', 'METHODOLOGY', 1, 3, 1),
    (v_act_a2, v_plan_a, 'Modelagem numérica',   'METHODOLOGY', 1, 4, 2);
end;
$$;

set local role authenticated;

-- 1. Co-encarregado ainda não vê o plano antes de ser adicionado
select pg_temp.as_user('e1000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from public.work_plans where id = 'e4000000-0000-0000-0000-000000000001'),
  0,
  'Pesquisador A2 não vê plano de A1 antes de entrar na equipe do plano'
);

-- 2. Coordenador adiciona A2 como co-encarregado do plano
select pg_temp.as_user('e1000000-0000-0000-0000-000000000001');
select lives_ok(
  $$select public.add_plan_member('e4000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000004')$$,
  'Coordenador pode adicionar pesquisador ativo do mesmo projeto como co-encarregado'
);

-- 3. Não é possível adicionar pesquisador de outro laboratório/projeto
select throws_ok(
  $$select public.add_plan_member('e4000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000006')$$,
  null,
  null,
  'Bloqueia adicionar pesquisador de outro projeto como co-encarregado'
);

-- 4. A2 agora vê e pode editar o plano compartilhado
select pg_temp.as_user('e1000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from public.work_plans where id = 'e4000000-0000-0000-0000-000000000001'),
  1,
  'Co-encarregado A2 passa a enxergar o plano compartilhado'
);

select is(
  ((public.my_plan_permissions('e4000000-0000-0000-0000-000000000001'))->>'can_edit')::boolean,
  true,
  'Co-encarregado A2 tem permissão can_edit no rascunho compartilhado'
);

select is(
  ((public.my_plan_permissions('e4000000-0000-0000-0000-000000000001'))->>'can_supervise')::boolean,
  false,
  'Co-encarregado A2 não pode supervisionar o próprio plano'
);

-- 5. Co-encarregado A2 pode atualizar texto do plano e dividir tarefas por atividade
select lives_ok(
  $$update public.work_plans set summary = 'Resumo editado em conjunto pela equipe.' where id = 'e4000000-0000-0000-0000-000000000001'$$,
  'Co-encarregado A2 consegue editar campos do plano em rascunho'
);

select lives_ok(
  $$select public.set_activity_assignees('e5000000-0000-0000-0000-000000000001', array['e1000000-0000-0000-0000-000000000003'::uuid]) $$,
  'Atribui atividade 1 para A1'
);

select lives_ok(
  $$select public.set_activity_assignees('e5000000-0000-0000-0000-000000000002', array['e1000000-0000-0000-0000-000000000004'::uuid]) $$,
  'Atribui atividade 2 para A2'
);

select is(
  (select count(*)::int from public.schedule_activity_assignees where activity_id = 'e5000000-0000-0000-0000-000000000002' and user_id = 'e1000000-0000-0000-0000-000000000004'),
  1,
  'Responsável da atividade 2 gravado em schedule_activity_assignees'
);

-- 6. Aprovação do plano e envio de relatório compartilhado pelo co-encarregado A2
reset role;
update public.work_plans
   set status = 'APPROVED',
       report_frequency = 'WEEKLY',
       due_weekday = 4
 where id = 'e4000000-0000-0000-0000-000000000001';

insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('e6000000-0000-0000-0000-000000000001', 'e4000000-0000-0000-0000-000000000001', current_date - 6, current_date, current_date + 1);

set local role authenticated;
select pg_temp.as_user('e1000000-0000-0000-0000-000000000004');

select lives_ok(
  $$select public.submit_report(
      'e6000000-0000-0000-0000-000000000001',
      'e7000000-0000-0000-0000-000000000001',
      'A1 montou a bancada e A2 concluiu a malha numérica.',
      null,
      'Integrar medições no modelo.',
      jsonb_build_array(
        jsonb_build_object('activity_id', 'e5000000-0000-0000-0000-000000000001', 'reported_progress', 40),
        jsonb_build_object('activity_id', 'e5000000-0000-0000-0000-000000000002', 'reported_progress', 50)
      ),
      '[]'::jsonb,
      120
    )$$,
  'Co-encarregado A2 consegue enviar relatório compartilhado no prazo do plano'
);

-- A1 (dono principal) vê o relatório enviado por A2
select pg_temp.as_user('e1000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from public.periodic_reports where id = 'e7000000-0000-0000-0000-000000000001'),
  1,
  'Responsável principal A1 enxerga relatório enviado pelo co-encarregado A2'
);

-- 7. Permissões de criação de demandas, avisos e compromissos
-- Pesquisador A1 não pode criar demanda
select throws_ok(
  $$select public.create_lab_demand(
      'e2000000-0000-0000-0000-000000000001',
      'e3000000-0000-0000-0000-000000000001',
      null,
      'Demanda indevida',
      null,
      'NORMAL',
      current_date + 3,
      null,
      array['e1000000-0000-0000-0000-000000000004'::uuid]
    )$$,
  '42501',
  null,
  'Pesquisador não pode criar demandas'
);

-- Coordenador de Lab B não pode criar evento em Lab A
select pg_temp.as_user('e1000000-0000-0000-0000-000000000005');
select throws_ok(
  $$select public.create_agenda_event(
      'e2000000-0000-0000-0000-000000000001',
      null,
      null,
      'MEETING',
      'Reunião indevida',
      null,
      now() + interval '2 days',
      now() + interval '2 days 1 hour',
      null,
      null,
      null
    )$$,
  '42501',
  null,
  'Coordenador de outro laboratório não pode criar eventos no Lab A'
);

-- Revisor de Lab A pode criar demanda para a dupla A1 + A2 no projeto IND-01
select pg_temp.as_user('e1000000-0000-0000-0000-000000000002');
select lives_ok(
  $$select public.create_lab_demand(
      'e2000000-0000-0000-0000-000000000001',
      'e3000000-0000-0000-0000-000000000001',
      'e4000000-0000-0000-0000-000000000001',
      'Preparar apresentação trimestral para a empresa',
      'Consolidar resultados da bancada e da simulação.',
      'HIGH',
      current_date + 2,
      '17:00'::time,
      array['e1000000-0000-0000-0000-000000000003'::uuid, 'e1000000-0000-0000-0000-000000000004'::uuid]
    )$$,
  'Revisor do projeto pode criar demanda para múltiplos encarregados'
);

-- Coordenador de Lab A cria reunião/apresentação e envia aviso com data
select pg_temp.as_user('e1000000-0000-0000-0000-000000000001');
select lives_ok(
  $$select public.create_agenda_event(
      'e2000000-0000-0000-0000-000000000001',
      'e3000000-0000-0000-0000-000000000001',
      null,
      'PRESENTATION',
      'Apresentação de marco com a empresa parceira',
      'Trazer slides atualizados.',
      (current_date + 3)::timestamptz + interval '14 hours',
      (current_date + 3)::timestamptz + interval '15 hours 30 minutes',
      'Sala 204',
      'https://meet.example.org/ind-01',
      array['e1000000-0000-0000-0000-000000000003'::uuid, 'e1000000-0000-0000-0000-000000000004'::uuid]
    )$$,
  'Coordenador pode marcar apresentação com participantes'
);

select lives_ok(
  $$select public.create_lab_announcement(
      'e2000000-0000-0000-0000-000000000001',
      null,
      'Manutenção preventiva do laboratório',
      'O laboratório ficará fechado para manutenção elétrica.',
      'IMPORTANT',
      current_date + 4,
      null
    )$$,
  'Coordenador pode enviar aviso para o laboratório com data de referência'
);

-- 8. Agenda unificada contém automaticamente os 4 tipos para o coordenador e para o encarregado A2
select is(
  (select jsonb_array_length(public.my_agenda_items(current_date, current_date + 7, null))),
  4,
  'Agenda do coordenador reúne automaticamente relatório, demanda, apresentação e aviso com data'
);

select pg_temp.as_user('e1000000-0000-0000-0000-000000000004');
select is(
  (select jsonb_array_length(public.my_agenda_items(current_date, current_date + 7, null))),
  4,
  'Agenda do encarregado A2 reúne automaticamente os 4 itens (relatório, demanda, apresentação e aviso)'
);

-- Pesquisador do Lab B não vê nenhum item do Lab A
select pg_temp.as_user('e1000000-0000-0000-0000-000000000006');
select is(
  (select jsonb_array_length(public.my_agenda_items(current_date, current_date + 7, null))),
  0,
  'Isolamento entre laboratórios: pesquisador do Lab B vê 0 itens do Lab A na agenda'
);

-- 9. Encarregado A2 pode concluir a demanda, mas não pode cancelar
select pg_temp.as_user('e1000000-0000-0000-0000-000000000004');
select throws_ok(
  $$select public.update_lab_demand_status((select id from public.lab_demands limit 1), 'CANCELLED', null)$$,
  '42501',
  null,
  'Encarregado não pode cancelar demanda criada por supervisor'
);

select lives_ok(
  $$select public.update_lab_demand_status((select id from public.lab_demands limit 1), 'DONE', 'Slides prontos no repositório.')$$,
  'Encarregado pode marcar demanda como concluída com observação'
);

-- 10. Encarregado A2 marca aviso como ciente
select lives_ok(
  $$select public.mark_announcement_read((select id from public.lab_announcements limit 1))$$,
  'Destinatário pode confirmar ciência do aviso'
);

select is(
  ((public.list_my_announcements(null))->0->>'read_count')::int,
  2,
  'Contagem de ciência sobe para 2 (criador + A2)'
);

select * from finish();
rollback;
