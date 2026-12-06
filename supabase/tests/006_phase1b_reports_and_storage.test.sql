-- Suíte pgTAP da Fase 1B (seção 5.1: T-DB-1B-01 a T-DB-1B-11)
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

-- ============================================================================
-- Preparação de dados na transação (revertida no rollback)
-- ============================================================================
-- Plano A1: APPROVED (require_image = false)
-- Plano A2: permanece DRAFT para testar recusa de submit_report em plano não aprovado
-- Plano A1_IMG: segundo plano de A1, APPROVED com require_image = true
-- Plano A2_APPR: segundo plano de A2, APPROVED para testar escopo de orientador e Storage
update public.work_plans
   set status = 'APPROVED',
       report_frequency = 'WEEKLY',
       due_weekday = 4,
       require_image = false,
       start_date = current_date - 30,
       end_date = current_date + 60
 where id = '40000000-0000-0000-0000-000000000001';

insert into public.work_plans (
  id, project_id, researcher_id, title, status, start_date, end_date,
  report_frequency, due_weekday, require_image
) values
  (
    '40000000-0000-0000-0000-000000000101',
    '20000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',
    'Plano A1 com imagem obrigatória',
    'APPROVED',
    current_date - 20,
    current_date + 40,
    'WEEKLY',
    4,
    true
  ),
  (
    '40000000-0000-0000-0000-000000000102',
    '20000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000005',
    'Plano A2 aprovado para testes 1B',
    'APPROVED',
    current_date - 20,
    current_date + 40,
    'WEEKLY',
    4,
    false
  );

-- Atividades do cronograma
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position) values
  ('80000000-0000-0000-0000-000000000101', '40000000-0000-0000-0000-000000000001', 'Atividade 1 de A1', 'METHODOLOGY', 1, 2, 1),
  ('80000000-0000-0000-0000-000000000102', '40000000-0000-0000-0000-000000000001', 'Atividade 2 de A1', 'PUBLICATION', 2, 3, 2),
  ('80000000-0000-0000-0000-000000000103', '40000000-0000-0000-0000-000000000101', 'Atividade plano img A1', 'METHODOLOGY', 1, 2, 1),
  ('80000000-0000-0000-0000-000000000104', '40000000-0000-0000-0000-000000000102', 'Atividade plano A2', 'METHODOLOGY', 1, 2, 1);

-- Prazos (slots): passado, atual, futuro, plano DRAFT, plano img e plano A2
insert into public.report_slots (id, plan_id, period_start, period_end, due_date) values
  ('60000000-0000-0000-0000-000000000101', '40000000-0000-0000-0000-000000000001', current_date - 14, current_date - 8, current_date - 10),
  ('60000000-0000-0000-0000-000000000102', '40000000-0000-0000-0000-000000000001', current_date - 7,  current_date - 1, current_date - 3),
  ('60000000-0000-0000-0000-000000000103', '40000000-0000-0000-0000-000000000001', current_date + 7,  current_date + 13, current_date + 11),
  ('60000000-0000-0000-0000-000000000104', '40000000-0000-0000-0000-000000000002', current_date - 7,  current_date - 1, current_date - 3),
  ('60000000-0000-0000-0000-000000000105', '40000000-0000-0000-0000-000000000101', current_date - 7,  current_date - 1, current_date - 3),
  ('60000000-0000-0000-0000-000000000106', '40000000-0000-0000-0000-000000000102', current_date - 7,  current_date - 1, current_date - 3),
  ('60000000-0000-0000-0000-000000000107', '40000000-0000-0000-0000-000000000001',
   public.plan_today('40000000-0000-0000-0000-000000000001'),
   public.plan_today('40000000-0000-0000-0000-000000000001') + 6,
   public.plan_today('40000000-0000-0000-0000-000000000001') + 4);

-- Orientador designado: usuário 8 (membro ativo do Projeto A) orienta apenas A1 (não orienta A2)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-000000000008',
  'authenticated', 'authenticated', 'mentor.a1@lab.local', '', now(),
  '{}', '{"full_name":"Orientador de A1"}', now(), now(), '', '', '', ''
);

insert into public.memberships (id, project_id, user_id, role, status)
values ('30000000-0000-0000-0000-000000000108', '20000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000008', 'RESEARCHER', 'ACTIVE');

insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000008',
        '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001');

-- ============================================================================
-- T-DB-1B-10 (parte 1): Storage INSERT permitido para dono no próprio prefixo,
-- bloqueado para prefixo de outro plano
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select lives_ok(
  $$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'evidencias',
      '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/img1.webp',
      '00000000-0000-0000-0000-000000000004'
    )
  $$,
  'T-DB-1B-10a: dono envia imagem ao próprio prefixo {plan_id}/{slot_id}'
);

select throws_ok(
  $$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'evidencias',
      '40000000-0000-0000-0000-000000000102/60000000-0000-0000-0000-000000000106/invasao.webp',
      '00000000-0000-0000-0000-000000000004'
    )
  $$,
  '42501',
  null,
  'T-DB-1B-10b: dono de A1 não envia imagem no prefixo de outro plano'
);

-- ============================================================================
-- T-DB-1B-01: dono envia relatório em slot do plano APPROVED com atividades e evidências juntas
-- ============================================================================
select is(
  public.submit_report(
    '60000000-0000-0000-0000-000000000101',
    '70000000-0000-0000-0000-000000000101',
    'Implementei o modelo inicial e rodei benchmarks.',
    'Sem bloqueios graves.',
    'Validar métricas na próxima semana.',
    '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":40},{"out_of_scope_title":"Apoio na montagem da bancada","reported_progress":100}]'::jsonb,
    '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/img1.webp","caption":"Gráfico 1"},{"type":"EXTERNAL_LINK","url":"https://example.org/doc","caption":"Planilha"}]'::jsonb
  ),
  '70000000-0000-0000-0000-000000000101'::uuid,
  'T-DB-1B-01a: submit_report grava relatório e devolve o id enviado pelo cliente'
);

select is(
  (select count(*)::int from public.report_activities where report_id = '70000000-0000-0000-0000-000000000101'),
  2,
  'T-DB-1B-01b: atividades do plano e fora do plano foram gravadas juntas'
);

select is(
  (select count(*)::int from public.report_evidences where report_id = '70000000-0000-0000-0000-000000000101'),
  2,
  'T-DB-1B-01c: evidências de imagem e link foram gravadas juntas'
);

-- ============================================================================
-- T-DB-1B-02: todas as recusas de submit_report
-- ============================================================================
-- Segundo relatório no mesmo slot
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000101', gen_random_uuid(),
      'Duplicado', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'P0001', 'Já existe um relatório enviado para este prazo.',
  'T-DB-1B-02a: recusa segundo relatório no mesmo slot'
);

-- Slot futuro
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000103', gen_random_uuid(),
      'Futuro', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":10}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'P0001', 'Não é possível enviar relatório de um período que ainda não começou.',
  'T-DB-1B-02b: recusa slot futuro'
);

-- Slot de outro plano (de A2)
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000106', gen_random_uuid(),
      'Slot alheio', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000104","reported_progress":10}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  '42501', null,
  'T-DB-1B-02c: recusa slot de outro plano'
);

-- p_did vazio
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      '   ', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'P0001', 'Preencha "O que fiz" com 1 a 4.000 caracteres.',
  'T-DB-1B-02d: recusa p_did vazio'
);

-- Nenhuma atividade
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Fiz algo', null, null, '[]'::jsonb, '[]'::jsonb
    )
  $$,
  'P0001', 'Informe ao menos uma atividade no relatório.',
  'T-DB-1B-02e: recusa lista de atividades vazia'
);

-- 7 imagens
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Muitas fotos', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      (
        select jsonb_agg(jsonb_build_object(
          'type', 'IMAGE',
          'storage_path', '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000102/f' || g || '.webp'
        )) from generate_series(1, 7) g
      )
    )
  $$,
  'P0001', null,
  'T-DB-1B-02f: recusa 7 imagens'
);

-- Link sem https://
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Link inseguro', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[{"type":"EXTERNAL_LINK","url":"http://insecure.example.org"}]'::jsonb
    )
  $$,
  'P0001', 'Cada link de evidência deve começar com https://.',
  'T-DB-1B-02g: recusa link sem https://'
);

-- storage_path fora do prefixo do slot
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Prefixo errado', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/img1.webp"}]'::jsonb
    )
  $$,
  'P0001', 'Caminho de imagem fora do prefixo permitido para este prazo.',
  'T-DB-1B-02h: recusa storage_path fora do prefixo do slot'
);

-- storage_path inexistente no bucket
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Imagem fantasma', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000102/nao-existe.webp"}]'::jsonb
    )
  $$,
  'P0001', 'Imagem informada não existe no bucket de evidências.',
  'T-DB-1B-02i: recusa storage_path inexistente em storage.objects'
);

-- Plano não aprovado (A2 tentando no seu plano DRAFT)
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000104', gen_random_uuid(),
      'Plano em rascunho', null, null,
      '[{"out_of_scope_title":"Algo"}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'P0001', 'Só é possível enviar relatórios para um plano homologado.',
  'T-DB-1B-02j: recusa plano não aprovado'
);

-- ============================================================================
-- T-DB-1B-03: require_image recusa sem imagem e aceita com imagem
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000105', gen_random_uuid(),
      'Sem foto em plano exigente', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000103","reported_progress":20}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'P0001', 'Este plano exige ao menos uma imagem como evidência.',
  'T-DB-1B-03a: plano com require_image recusa relatório sem imagem'
);

insert into storage.objects (bucket_id, name, owner)
values (
  'evidencias',
  '40000000-0000-0000-0000-000000000101/60000000-0000-0000-0000-000000000105/foto.webp',
  '00000000-0000-0000-0000-000000000004'
);

select lives_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000105', '70000000-0000-0000-0000-000000000105',
      'Agora com foto obrigatória', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000103","reported_progress":20}]'::jsonb,
      '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000101/60000000-0000-0000-0000-000000000105/foto.webp"}]'::jsonb
    )
  $$,
  'T-DB-1B-03b: plano com require_image aceita relatório com uma imagem válida'
);

-- ============================================================================
-- T-DB-1B-04: quem não é dono não usa submit_report (nem coordenador, nem orientador)
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Coordenador tentando enviar', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  '42501', null,
  'T-DB-1B-04a: coordenador não pode chamar submit_report no lugar do pesquisador'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000008');
select throws_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', gen_random_uuid(),
      'Orientador tentando enviar', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":50}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  '42501', null,
  'T-DB-1B-04b: orientador não pode chamar submit_report no lugar do orientando'
);

-- ============================================================================
-- T-DB-1B-06: cliente direto continua sem conseguir mudar periodic_reports.status
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ update public.periodic_reports set status = 'VALIDATED' where id = '70000000-0000-0000-0000-000000000101' $$,
  '42501', null,
  'T-DB-1B-06: pesquisador continua bloqueado ao tentar alterar status direto (sem UPDATE desde a auditoria 1B)'
);

-- ============================================================================
-- T-DB-1B-07 e T-DB-1B-08: regras de revisão (comentário obrigatório, status SUBMITTED, orientador)
-- ============================================================================
-- A2 envia um relatório no plano dele para testar que orientador de A1 NÃO revisa A2
select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select lives_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000106', '70000000-0000-0000-0000-000000000106',
      'Relatório de A2', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000104","reported_progress":30}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'T-DB-1B-08setup: pesquisador A2 envia relatório para teste de escopo do orientador'
);

-- Orientador de A1 (usuário 8) tenta revisar relatório de A2 -> bloqueado
select pg_temp.entrar('00000000-0000-0000-0000-000000000008');
select throws_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action)
    values ('70000000-0000-0000-0000-000000000106', '00000000-0000-0000-0000-000000000008', 'VALIDATE')
  $$,
  '42501', null,
  'T-DB-1B-08a: orientador designado de A1 não revisa relatório de outro pesquisador (A2)'
);

-- Comentário obrigatório em REQUEST_ADJUSTMENT e FLAG_SCOPE
select throws_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action, comment)
    values ('70000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000008', 'REQUEST_ADJUSTMENT', '   ')
  $$,
  '23514', null,
  'T-DB-1B-07a: REQUEST_ADJUSTMENT sem comentário é recusado'
);

select throws_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action, comment)
    values ('70000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000008', 'FLAG_SCOPE', null)
  $$,
  '23514', null,
  'T-DB-1B-07b: FLAG_SCOPE sem comentário é recusado'
);

-- Orientador de A1 pede ajuste no relatório de A1 com comentário -> permitido
select lives_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action, comment)
    values ('70000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000008', 'REQUEST_ADJUSTMENT', 'Explique os parâmetros do benchmark.')
  $$,
  'T-DB-1B-08b: orientador designado revisa o relatório do próprio orientando'
);

-- Com o relatório em NEEDS_ADJUSTMENT, nova revisão é recusada (só aceita em SUBMITTED)
select throws_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action)
    values ('70000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000008', 'VALIDATE')
  $$,
  '42501', null,
  'T-DB-1B-08c: revisão é recusada quando o relatório não está em SUBMITTED'
);

-- ============================================================================
-- T-DB-1B-05: resubmit_report só em NEEDS_ADJUSTMENT e só pelo autor
-- ============================================================================
-- Outra pessoa tentando reenviar -> bloqueado
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(
  $$
    select public.resubmit_report(
      '70000000-0000-0000-0000-000000000101', 'Texto alheio', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":60}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  '42501', null,
  'T-DB-1B-05a: quem não é autor não chama resubmit_report'
);

-- Autor reenvia relatório em NEEDS_ADJUSTMENT -> volta para SUBMITTED e preenche resubmitted_at
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$
    select public.resubmit_report(
      '70000000-0000-0000-0000-000000000101',
      'Implementei o modelo inicial com 3 conjuntos de teste e detalhei os parâmetros.',
      null,
      'Validar resultados finais.',
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":60}]'::jsonb,
      '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/img1.webp","caption":"Gráfico revisado"}]'::jsonb
    )
  $$,
  'T-DB-1B-05b: autor reenvia relatório em NEEDS_ADJUSTMENT'
);

select is(
  (select status::text from public.periodic_reports where id = '70000000-0000-0000-0000-000000000101'),
  'SUBMITTED',
  'T-DB-1B-05c: status volta para SUBMITTED após resubmit_report'
);

select ok(
  (select resubmitted_at is not null from public.periodic_reports where id = '70000000-0000-0000-0000-000000000101'),
  'T-DB-1B-05d: resubmitted_at é preenchido após resubmit_report'
);

-- Tentar reenviar novamente enquanto está SUBMITTED -> recusado
select throws_ok(
  $$
    select public.resubmit_report(
      '70000000-0000-0000-0000-000000000101', 'Reenvio indevido', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":60}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'P0001', 'Só é possível reenviar um relatório que está com ajuste pedido.',
  'T-DB-1B-05e: resubmit_report é recusado quando status não é NEEDS_ADJUSTMENT'
);

-- ============================================================================
-- T-DB-1B-07c, T-DB-1B-09 e T-DB-1B-10 (parte 2): VALIDATE sem comentário,
-- activity_progress e leitura/bloqueio no Storage após validação
-- ============================================================================
-- Revisor A valida o relatório reenviado SEM comentário (permitido)
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select lives_ok(
  $$
    insert into public.report_reviews (report_id, reviewer_id, action)
    values ('70000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000003', 'VALIDATE')
  $$,
  'T-DB-1B-07c: VALIDATE sem comentário é aceito'
);

-- Storage: supervisor (revisor A e orientador) lê o arquivo; usuário do Lab B não lê
select is(
  (select count(*)::int from storage.objects where bucket_id = 'evidencias'
     and name = '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/img1.webp'),
  1,
  'T-DB-1B-10c: quem supervisiona o plano lê a evidência no Storage'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'evidencias'
     and name = '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/img1.webp'),
  0,
  'T-DB-1B-10d: usuário de outro laboratório não lê a evidência no Storage'
);

-- Storage: dono não consegue enviar novo arquivo para slot cujo relatório já foi VALIDATED
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$
    insert into storage.objects (bucket_id, name, owner)
    values (
      'evidencias',
      '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000101/tardia.webp',
      '00000000-0000-0000-0000-000000000004'
    )
  $$,
  '42501', null,
  'T-DB-1B-10e: dono não envia imagem para slot cujo relatório já foi validado'
);

-- T-DB-1B-09: envia segundo relatório (SUBMITTED, 90%) e terceiro (VALIDATED, 80%)
-- -> activity_progress deve devolver 80 (ignora 90 não validado) e 0 para atividade sem relatório validado
select lives_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000102', '70000000-0000-0000-0000-000000000102',
      'Avancei para 80% na atividade 1', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":80}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'T-DB-1B-09setup1: envia relatório 2 com 80%'
);

select lives_ok(
  $$
    select public.submit_report(
      '60000000-0000-0000-0000-000000000107', '70000000-0000-0000-0000-000000000107',
      'Relatório ainda não validado com 95%', null, null,
      '[{"activity_id":"80000000-0000-0000-0000-000000000101","reported_progress":95},{"activity_id":"80000000-0000-0000-0000-000000000102","reported_progress":50}]'::jsonb,
      '[]'::jsonb
    )
  $$,
  'T-DB-1B-09setup2: envia relatório 3 (não validado) com 95% e 50%'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
insert into public.report_reviews (report_id, reviewer_id, action)
values ('70000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000003', 'VALIDATE');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is(
  (select validated_progress::int from public.activity_progress where activity_id = '80000000-0000-0000-0000-000000000101'),
  80,
  'T-DB-1B-09a: activity_progress devolve maior progresso validado (80) e ignora 95 não validado'
);

select is(
  (select validated_progress::int from public.activity_progress where activity_id = '80000000-0000-0000-0000-000000000102'),
  0,
  'T-DB-1B-09b: activity_progress devolve 0 quando há apenas relatório não validado'
);

-- ============================================================================
-- T-DB-1B-11: my_report_slots para dono, supervisor e estranho
-- ============================================================================
select is(
  (select count(*)::int from public.my_report_slots('40000000-0000-0000-0000-000000000001')),
  4,
  'T-DB-1B-11a: dono vê todos os 4 slots de seu plano via my_report_slots'
);

select is(
  (select report_status::text from public.my_report_slots('40000000-0000-0000-0000-000000000001')
    where slot_id = '60000000-0000-0000-0000-000000000101'),
  'VALIDATED',
  'T-DB-1B-11b: my_report_slots retorna o status correto do relatório vinculado ao slot'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000008');
select is(
  (select count(*)::int from public.my_report_slots('40000000-0000-0000-0000-000000000001')),
  4,
  'T-DB-1B-11c: orientador (supervisor) vê todos os slots do orientando via my_report_slots'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.my_report_slots('40000000-0000-0000-0000-000000000001')),
  0,
  'T-DB-1B-11d: estranho (coordenador do Lab B) não recebe nenhum slot em my_report_slots'
);

select pg_temp.sair();
select * from finish(true);
rollback;
