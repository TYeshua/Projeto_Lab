-- Auditoria da Fase 1B: A1 a A5 (migração 20261203000001_phase1b_audit_fixes.sql)
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(17);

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

-- Preparação: plano de A1 homologado, dois prazos já iniciados, uma atividade e duas imagens no bucket.
update public.work_plans
   set status = 'APPROVED', report_frequency = 'WEEKLY', due_weekday = 4, require_image = false,
       start_date = current_date - 30, end_date = current_date + 60
 where id = '40000000-0000-0000-0000-000000000001';

insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position) values
  ('80000000-0000-0000-0000-000000000701', '40000000-0000-0000-0000-000000000001', 'Atividade A', 'METHODOLOGY', 1, 2, 1);

insert into public.report_slots (id, plan_id, period_start, period_end, due_date) values
  ('60000000-0000-0000-0000-000000000701', '40000000-0000-0000-0000-000000000001', current_date - 14, current_date - 8, current_date - 10),
  ('60000000-0000-0000-0000-000000000702', '40000000-0000-0000-0000-000000000001', current_date - 7,  current_date - 1, current_date - 3),
  ('60000000-0000-0000-0000-000000000703', '40000000-0000-0000-0000-000000000001', current_date + 7,  current_date + 13, current_date + 11);

insert into storage.objects (bucket_id, name, owner) values
  ('evidencias', '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/a.webp', '00000000-0000-0000-0000-000000000004'),
  ('evidencias', '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/b.webp', '00000000-0000-0000-0000-000000000004');

-- ============================================================================
-- A1. Nada de escrita direta nas tabelas de relatório
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select throws_ok(
  $$ insert into public.periodic_reports (slot_id, plan_id, researcher_id, did_text)
     values ('60000000-0000-0000-0000-000000000703', '40000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000004', 'período futuro, sem atividade') $$,
  '42501', null,
  'A1a: o pesquisador não cria relatório direto na tabela (contornaria submit_report)'
);

select lives_ok(
  $$ select public.submit_report(
       '60000000-0000-0000-0000-000000000701', '70000000-0000-0000-0000-000000000701',
       'Semana feita', null, null,
       '[{"activity_id":"80000000-0000-0000-0000-000000000701","reported_progress":40}]',
       '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/a.webp"}]') $$,
  'A1b: pela RPC o envio continua funcionando'
);

select throws_ok(
  $$ update public.periodic_reports set did_text = 'trocado depois do envio'
      where id = '70000000-0000-0000-0000-000000000701' $$,
  '42501', null,
  'A1c: o texto não muda depois do envio'
);

select throws_ok(
  $$ insert into public.report_evidences (report_id, type, url)
     values ('70000000-0000-0000-0000-000000000701', 'EXTERNAL_LINK', 'javascript:alert(1)') $$,
  '42501', null,
  'A1d: evidência não entra direto na tabela (link sem https, sétima imagem etc.)'
);

select throws_ok(
  $$ delete from public.report_activities where report_id = '70000000-0000-0000-0000-000000000701' $$,
  '42501', null,
  'A1e: atividades do relatório não são apagadas direto'
);

-- ============================================================================
-- A2. Storage: imagem citada não some; upload só quando o relatório pode mudar
-- ============================================================================
select is(
  public.can_delete_evidence_object('40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/a.webp'),
  false,
  'A2a: o dono não apaga imagem citada no relatório enviado'
);

select is(
  public.can_delete_evidence_object('40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/b.webp'),
  true,
  'A2b: o dono apaga upload que nenhum relatório cita'
);

select is(
  public.can_insert_evidence_object('40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/c.webp'),
  false,
  'A2c: sem upload em prazo com relatório SUBMITTED (só geraria arquivo órfão)'
);

select is(
  public.can_insert_evidence_object('40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000702/c.webp'),
  true,
  'A2d: upload liberado em prazo ainda sem relatório'
);

-- ============================================================================
-- A4. Itens repetidos e tipo de imagem
-- ============================================================================
select throws_ok(
  $$ select public.submit_report(
       '60000000-0000-0000-0000-000000000702', '70000000-0000-0000-0000-000000000702', 'x', null, null,
       '[{"activity_id":"80000000-0000-0000-0000-000000000701"},{"activity_id":"80000000-0000-0000-0000-000000000701"}]',
       '[]') $$,
  'P0001', 'A mesma atividade aparece mais de uma vez no relatório.',
  'A4a: atividade repetida é recusada'
);

select throws_ok(
  $$ select public.submit_report(
       '60000000-0000-0000-0000-000000000702', '70000000-0000-0000-0000-000000000702', 'x', null, null,
       '[{"activity_id":"80000000-0000-0000-0000-000000000701"}]',
       '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/a.webp"},
         {"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/a.webp"}]') $$,
  'P0001', 'A mesma imagem aparece mais de uma vez no relatório.',
  'A4b: imagem repetida é recusada'
);

select pg_temp.sair();
insert into storage.objects (bucket_id, name, owner) values
  ('evidencias', '40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000702/d.webp', '00000000-0000-0000-0000-000000000004');
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select throws_ok(
  $$ select public.submit_report(
       '60000000-0000-0000-0000-000000000702', '70000000-0000-0000-0000-000000000702', 'x', null, null,
       '[{"activity_id":"80000000-0000-0000-0000-000000000701"}]',
       '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000702/d.webp","mime_type":"text/html"}]') $$,
  'P0001', 'Tipo de imagem não aceito. Use WebP, JPEG ou PNG.',
  'A4c: mime_type fora da lista é recusado'
);

-- ============================================================================
-- A3. Reenvio só com plano homologado
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
insert into public.report_reviews (report_id, reviewer_id, action, comment)
values ('70000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000003', 'REQUEST_ADJUSTMENT', 'Detalhe mais.');

select pg_temp.sair();
update public.work_plans set status = 'SUSPENDED' where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select throws_ok(
  $$ select public.resubmit_report('70000000-0000-0000-0000-000000000701', 'Detalhado', null, null,
       '[{"activity_id":"80000000-0000-0000-0000-000000000701"}]', '[]') $$,
  'P0001', 'Só é possível reenviar relatórios de um plano homologado.',
  'A3a: plano suspenso não aceita reenvio'
);

select pg_temp.sair();
update public.work_plans set status = 'APPROVED' where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');

select lives_ok(
  $$ select public.resubmit_report('70000000-0000-0000-0000-000000000701', 'Detalhado', null, null,
       '[{"activity_id":"80000000-0000-0000-0000-000000000701","reported_progress":60}]',
       '[{"type":"IMAGE","storage_path":"40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/b.webp"}]') $$,
  'A3b: com o plano homologado o reenvio funciona'
);

select is(
  public.can_delete_evidence_object('40000000-0000-0000-0000-000000000001/60000000-0000-0000-0000-000000000701/a.webp'),
  true,
  'A2e: a imagem trocada no reenvio deixa de ser citada e pode ser apagada'
);

-- ============================================================================
-- A5. A segunda revisão do mesmo envio é recusada
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
insert into public.report_reviews (report_id, reviewer_id, action)
values ('70000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000003', 'VALIDATE');
select pg_temp.sair();

-- Simula a revisão concorrente que passou pela política antes da primeira gravar (insert como postgres).
select throws_ok(
  $$ insert into public.report_reviews (report_id, reviewer_id, action, comment)
     values ('70000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000001', 'REQUEST_ADJUSTMENT', 'Tarde demais') $$,
  'P0001', 'Este relatório já foi revisado por outra pessoa. Atualize a página.',
  'A5a: revisão em relatório que não está mais SUBMITTED é recusada pelo trigger'
);

select is(
  (select status::text from public.periodic_reports where id = '70000000-0000-0000-0000-000000000701'),
  'VALIDATED',
  'A5b: o status fica com a primeira revisão'
);

select * from finish();
rollback;
