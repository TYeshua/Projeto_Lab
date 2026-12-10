-- Fase 2B — H6: logo e banner do laboratório. Só a coordenação troca; leem as pessoas do
-- laboratório e quem tem vínculo pendente (convite); caminho, arquivo e tamanho conferidos;
-- página do convite; e-mail com o logo do laboratório do aviso.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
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

-- Mundo do seed: lab A (coordenação 01, revisor 03, pesquisadores 04 e 05); lab B (02).
create temp table tmp_v (nome text primary key, valor text);
grant all on tmp_v to authenticated, service_role;
insert into tmp_v values
  ('logo', '10000000-0000-0000-0000-000000000001/logo-' || gen_random_uuid() || '.webp'),
  ('logo2', '10000000-0000-0000-0000-000000000001/logo-' || gen_random_uuid() || '.webp'),
  ('grande', '10000000-0000-0000-0000-000000000001/logo-' || gen_random_uuid() || '.webp'),
  ('banner', '10000000-0000-0000-0000-000000000001/banner-' || gen_random_uuid() || '.webp'),
  ('outro', '10000000-0000-0000-0000-000000000002/logo-' || gen_random_uuid() || '.webp');

insert into storage.objects (bucket_id, name, owner, metadata)
select 'laboratorios', valor, '00000000-0000-0000-0000-000000000001',
       jsonb_build_object('size', case nome when 'grande' then 1500000 else 20000 end)
from tmp_v where nome in ('logo', 'logo2', 'grande', 'banner');

-- ============================================================================
-- Quem troca
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(format($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo', %L) $$,
  (select valor from tmp_v where nome = 'logo')), '42501', null, 'T-H6-01: pesquisador não troca o logo');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok(format($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo', %L) $$,
  (select valor from tmp_v where nome = 'logo')), '42501', null, 'T-H6-02: coordenação sem a segunda etapa também não');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select throws_ok(format($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo', %L) $$,
  (select valor from tmp_v where nome = 'logo')), '42501', null, 'T-H6-03: coordenação de outro laboratório não');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok(format($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo', %L) $$,
  (select valor from tmp_v where nome = 'outro')), '22023', 'Caminho da imagem fora do permitido.',
  'T-H6-04: caminho de outro laboratório');
select throws_ok(format($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'banner', %L) $$,
  (select valor from tmp_v where nome = 'logo')), '22023', 'Caminho da imagem fora do permitido.',
  'T-H6-05: logo no lugar do banner');
select throws_ok($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo',
  '10000000-0000-0000-0000-000000000001/logo-00000000-0000-4000-8000-000000000000.webp') $$,
  '22023', 'A imagem não foi encontrada. Envie de novo.', 'T-H6-06: arquivo que não foi enviado');
select throws_ok(format($$ select public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo', %L) $$,
  (select valor from tmp_v where nome = 'grande')), '22023', 'O logo pode ter até 1 MB.',
  'T-H6-07: logo acima de 1 MB');
select is(public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo',
  (select valor from tmp_v where nome = 'logo')), null, 'T-H6-08: primeiro logo, sem anterior');
select is(public.set_lab_image('10000000-0000-0000-0000-000000000001', 'banner',
  (select valor from tmp_v where nome = 'banner')), null, 'T-H6-09: banner salvo');
select is(public.set_lab_image('10000000-0000-0000-0000-000000000001', 'logo',
  (select valor from tmp_v where nome = 'logo2')), (select valor from tmp_v where nome = 'logo'),
  'T-H6-10: trocar devolve o caminho antigo, para o app remover');
select pg_temp.sair();

select is((select logo_path from public.laboratories where id = '10000000-0000-0000-0000-000000000001'),
  (select valor from tmp_v where nome = 'logo2'), 'T-H6-11: o laboratório guarda o logo novo');
select is((select count(*) from public.audit_log
  where table_name = 'laboratories' and action = 'IMAGEM_TROCADA'
    and record_id = '10000000-0000-0000-0000-000000000001'), 3::bigint,
  'T-H6-12: cada troca fica no histórico');
select throws_ok(format($$ update public.laboratories set logo_path = %L
  where id = '10000000-0000-0000-0000-000000000002' $$, (select valor from tmp_v where nome = 'logo')),
  '23514', null, 'T-H6-13: um laboratório não aponta para a imagem de outro');

-- ============================================================================
-- Quem vê
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select is((select count(*) from storage.objects where bucket_id = 'laboratorios'), 4::bigint,
  'T-H6-14: a pesquisadora do laboratório vê as imagens');
select is((select logo_path from public.laboratories where id = '10000000-0000-0000-0000-000000000001'),
  (select valor from tmp_v where nome = 'logo2'), 'T-H6-15: e o caminho do logo');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is((select count(*) from storage.objects where bucket_id = 'laboratorios'), 0::bigint,
  'T-H6-16: quem é de outro laboratório não vê');
select pg_temp.sair();

-- Pedido de entrada por convite: vínculo pendente já vê a identidade do laboratório.
insert into public.invites (project_id, code, role, expires_at, max_uses, created_by)
values ('20000000-0000-0000-0000-000000000001', 'MarcaDoLabAbc234', 'RESEARCHER', now() + interval '7 days',
        5, '00000000-0000-0000-0000-000000000001');
select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(public.invite_lab_identity('MarcaDoLabAbc234'), null,
  'T-H6-17: o convite não mostra o laboratório a quem não pediu entrada');
select pg_temp.sair();
insert into public.memberships (project_id, user_id, role, status)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'RESEARCHER', 'PENDING');
select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(public.invite_lab_identity('MarcaDoLabAbc234') ->> 'logo_path',
  (select valor from tmp_v where nome = 'logo2'), 'T-H6-18: depois do pedido, a página do convite tem o logo');
select is((select count(*) from storage.objects where bucket_id = 'laboratorios'
  and name = (select valor from tmp_v where nome = 'logo2')), 1::bigint,
  'T-H6-19: e pode abrir a imagem');
select is(public.invite_lab_identity('NaoExisteAbc234'), null, 'T-H6-20: código errado não mostra nada');
select pg_temp.sair();

-- ============================================================================
-- Tirar a imagem
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(public.set_lab_image('10000000-0000-0000-0000-000000000001', 'banner', null),
  (select valor from tmp_v where nome = 'banner'), 'T-H6-21: tirar o banner devolve o caminho dele');
select pg_temp.sair();
select is((select banner_path from public.laboratories where id = '10000000-0000-0000-0000-000000000001'),
  null, 'T-H6-22: sem banner, o app mostra a cor de destaque');

-- ============================================================================
-- E-mail com o logo do laboratório do aviso
-- ============================================================================
select public._notify('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
  'TAREFA_ATRIBUIDA', 'tasks', gen_random_uuid(), 'Nova tarefa para você', 'Teste do logo.', 'H6-logo');
create temp table tmp_claim (id bigint, to_email text, kind text, subject text, body_text text,
  link text, merged_count int, unsubscribe_token text, lab_nome text, lab_logo_path text);
grant all on tmp_claim to service_role;
set local role service_role;
insert into tmp_claim select * from public.email_claim(50);
reset role;
select is((select lab_nome || ' | ' || lab_logo_path from tmp_claim where subject = 'Nova tarefa para você'),
  'Laboratório de Sistemas Computacionais A | ' || (select valor from tmp_v where nome = 'logo2'),
  'T-H6-23: o e-mail sabe o laboratório e o logo do aviso');

select * from finish();
rollback;
