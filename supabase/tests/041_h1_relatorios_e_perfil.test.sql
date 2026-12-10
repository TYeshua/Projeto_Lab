-- Fase 2B — H1.3: a coordenação corrige relatórios e evidências e edita o perfil acadêmico,
-- com versão anterior, motivo e aviso; nunca dados de acesso; outro laboratório recebe 42501.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2', p_client text default null)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal, 'client_id', p_client))::text, true);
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

-- Seed: 01 coordena o lab A; 02 coordena o lab B; 04 pesquisador do projeto A, plano 40..01.
update public.work_plans
   set status = 'APPROVED', start_date = '2026-09-01', end_date = '2027-08-31',
       report_frequency = 'MONTHLY', due_day_of_month = 10, due_weekday = null
 where id = '40000000-0000-0000-0000-000000000001';
insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
values ('41000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-000000000001',
        '2026-09-01', '2026-09-30', '2026-10-10');
insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position)
values ('41000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-000000000001',
        'Leitura dirigida', 'METHODOLOGY', 1, 3, 1);
insert into public.periodic_reports (id, slot_id, plan_id, researcher_id, did_text, status)
values ('41000000-0000-0000-0000-0000000000c1', '41000000-0000-0000-0000-0000000000a1',
        '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004',
        'Texto original escrito pelo bolsista.', 'VALIDATED');
insert into public.report_activities (id, report_id, activity_id, reported_progress)
values ('41000000-0000-0000-0000-0000000000d1', '41000000-0000-0000-0000-0000000000c1',
        '41000000-0000-0000-0000-0000000000b1', 40);
insert into public.report_evidences (id, report_id, type, storage_path, mime_type)
values ('41000000-0000-0000-0000-0000000000e1', '41000000-0000-0000-0000-0000000000c1', 'IMAGE',
        '40000000-0000-0000-0000-000000000001/41000000-0000-0000-0000-0000000000a1/foto.webp', 'image/webp');

-- ============================================================================
-- Relatório validado corrigido pela coordenação
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.coordinator_edit_report('41000000-0000-0000-0000-0000000000c1', '{"did_text":"x"}', 'curto') $$,
  'P0001', 'Explique a correção em pelo menos 10 caracteres.', 'T-H1R-01: motivo obrigatório');
select lives_ok($$ select public.coordinator_edit_report('41000000-0000-0000-0000-0000000000c1',
  '{"did_text":"Texto corrigido pela coordenação.","activities":[{"id":"41000000-0000-0000-0000-0000000000d1","reported_progress":60}]}',
  'Avanço registrado a menor por engano.') $$,
  'T-H1R-02: a coordenação corrige relatório já validado');
select pg_temp.sair();

select is((select did_text from public.periodic_reports where id = '41000000-0000-0000-0000-0000000000c1'),
  'Texto corrigido pela coordenação.', 'T-H1R-03: o texto mudou');
select is((select status::text from public.periodic_reports where id = '41000000-0000-0000-0000-0000000000c1'),
  'VALIDATED', 'T-H1R-04: a validação continua');
select is((select reported_progress from public.report_activities where id = '41000000-0000-0000-0000-0000000000d1'),
  60::smallint, 'T-H1R-05: o avanço mudou');
select is((select snapshot ->> 'did_text' from public.report_versions
            where report_id = '41000000-0000-0000-0000-0000000000c1' and version_number = 1),
  'Texto original escrito pelo bolsista.', 'T-H1R-06: o texto original fica guardado na versão 1');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'RELATORIO_CORRIGIDO'), 'T-H1R-07: o autor é avisado');
select ok(exists (select 1 from public.audit_log where action = 'RELATORIO_CORRIGIDO_PELA_COORDENACAO'),
  'T-H1R-08: correção auditada');

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is((select count(*) from public.report_versions where report_id = '41000000-0000-0000-0000-0000000000c1'),
  1::bigint, 'T-H1R-09: o autor vê a versão anterior');
select throws_ok($$ select public.coordinator_edit_report('41000000-0000-0000-0000-0000000000c1', '{"did_text":"Autor"}', 'O próprio autor tentando.') $$,
  '42501', null, 'T-H1R-10: o autor não usa a correção da coordenação');
select pg_temp.sair();

-- Outro laboratório, sem aal2 e pela IA: nada
select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.coordinator_edit_report('41000000-0000-0000-0000-0000000000c1', '{"did_text":"Fora"}', 'Coordenação de outro lab.') $$,
  '42501', null, 'T-H1R-11: coordenação de outro laboratório recebe 42501');
select throws_ok($$ select public.coordinator_remove_evidence('41000000-0000-0000-0000-0000000000e1', 'Coordenação de outro lab.') $$,
  '42501', null, 'T-H1R-12: nem mexe em evidência');
select throws_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000004', '{"full_name":"Outro"}', 'Coordenação de outro lab.') $$,
  '42501', null, 'T-H1R-13: nem no perfil');
select is((select count(*) from public.report_versions), 0::bigint, 'T-H1R-14: e não vê as versões');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok($$ select public.coordinator_edit_report('41000000-0000-0000-0000-0000000000c1', '{"did_text":"Sem 2FA"}', 'Sem a segunda etapa.') $$,
  '42501', null, 'T-H1R-15: coordenação sem aal2 recebe 42501');
select pg_temp.sair();
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal2', 'claude');
select throws_ok($$ select public.coordinator_edit_report('41000000-0000-0000-0000-0000000000c1', '{"did_text":"IA"}', 'Pelo assistente de IA.') $$,
  '42501', null, 'T-H1R-16: o assistente de IA não corrige relatório');
select throws_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000004', '{"full_name":"IA"}', 'Pelo assistente de IA.') $$,
  '42501', null, 'T-H1R-17: nem perfil');
select pg_temp.sair();

-- ============================================================================
-- Evidências
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select ok(public.can_insert_evidence_object('40000000-0000-0000-0000-000000000001/41000000-0000-0000-0000-0000000000a1/nova.webp'),
  'T-H1R-18: a coordenação envia imagem para o relatório (mesmo validado)');
select ok(not public.can_delete_evidence_object('40000000-0000-0000-0000-000000000001/41000000-0000-0000-0000-0000000000a1/foto.webp'),
  'T-H1R-19: arquivo citado não sai do bucket');
select lives_ok($$ select public.coordinator_remove_evidence('41000000-0000-0000-0000-0000000000e1', 'Imagem com dado pessoal de terceiro.') $$,
  'T-H1R-20: a coordenação retira a evidência');
select ok(public.can_delete_evidence_object('40000000-0000-0000-0000-000000000001/41000000-0000-0000-0000-0000000000a1/foto.webp'),
  'T-H1R-21: sem citação, o arquivo pode sair do bucket');
select throws_ok($$ select public.coordinator_add_evidence('41000000-0000-0000-0000-0000000000c1',
  '40000000-0000-0000-0000-000000000002/x/nova.webp', 'image/webp', null, 'Imagem do relatório certo.') $$,
  'P0001', 'Arquivo fora da pasta deste relatório.', 'T-H1R-22: só arquivos da pasta do relatório');
select pg_temp.sair();
select ok((select snapshot -> 'evidences' -> 0 ->> 'storage_path' from public.report_versions
            where report_id = '41000000-0000-0000-0000-0000000000c1' order by version_number desc limit 1)
          like '%foto.webp', 'T-H1R-23: a versão guarda a evidência retirada');

-- ============================================================================
-- Perfil acadêmico
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000004',
  '{"full_name":"Bolsista Quatro da Silva","academic_level":"MESTRADO","matricula":"2026.0001","links":[{"kind":"LATTES","url":"http://lattes.cnpq.br/1234567890123456"}]}',
  'Atualização do cadastro do programa.') $$,
  'T-H1R-24: a coordenação atualiza o perfil acadêmico');
select throws_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000004',
  '{"email":"outro@lab.local"}', 'Tentando trocar o e-mail de login.') $$,
  '42501', null, 'T-H1R-25: e-mail de login fica fora');
select throws_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000004',
  '{"password":"x","mfa":false}', 'Tentando mexer no acesso.') $$,
  '42501', null, 'T-H1R-26: senha e 2FA ficam fora');
select throws_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000001',
  '{"full_name":"Eu mesma"}', 'Perfil próprio pelo caminho da coordenação.') $$,
  '42501', null, 'T-H1R-27: o próprio perfil é pela tela da pessoa');
select throws_ok($$ select public.coordinator_update_member_profile('00000000-0000-0000-0000-000000000002',
  '{"full_name":"Outra coordenação"}', 'Pessoa sem vínculo no laboratório.') $$,
  '42501', null, 'T-H1R-28: pessoa sem vínculo ativo no laboratório fica fora');
select pg_temp.sair();

select is((select full_name || '/' || academic_level::text from public.profiles where id = '00000000-0000-0000-0000-000000000004'),
  'Bolsista Quatro da Silva/MESTRADO', 'T-H1R-29: nome e nível mudaram');
select is((select matricula from public.profile_private where profile_id = '00000000-0000-0000-0000-000000000004'),
  '2026.0001', 'T-H1R-30: matrícula gravada');
select ok(exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-000000000004'
  and kind = 'PERFIL_ALTERADO_PELA_COORDENACAO'), 'T-H1R-31: a pessoa é avisada');
select ok((select old_data ->> 'academic_level' = 'IC' from public.audit_log
  where action = 'PERFIL_ALTERADO_PELA_COORDENACAO' order by id desc limit 1),
  'T-H1R-32: o audit_log guarda o valor anterior');

-- Nenhuma função da coordenação mexe em senha, e-mail, 2FA ou mensagens: não existem
select is((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname ~ '^coordinator_'
    and p.proname ~ '(password|email|mfa|factor|recovery|trusted|message)'), 0::bigint,
  'T-H1R-33: nenhuma RPC da coordenação para dados de acesso ou mensagens');

select * from finish();
rollback;
