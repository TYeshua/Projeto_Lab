-- Fase 2A — Bloco A: matrícula (A1), foto (A2), currículos (A3) e verificação em duas etapas (A4).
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

create function pg_temp.criar_usuario(p_id uuid, p_email text, p_nome text) returns void language plpgsql as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated',
    p_email, '', now(), '{}', jsonb_build_object('full_name', p_nome, 'academic_level', 'IC'),
    now(), now(), '', '', '', ''
  );
end;
$$;

-- Seed: 01 coordena o Lab A; 02 coordena o Lab B; 03 revisor do Projeto A;
-- 04 e 05 pesquisadores ativos do Projeto A. 2a..01 não tem vínculo com laboratório nenhum.
select pg_temp.criar_usuario('2a000000-0000-0000-0000-000000000001', 'sem.vinculo@lab.local', 'Sem Vínculo');

-- ============================================================================
-- T-DB-2A-A1: matrícula visível só ao dono e à coordenação (com aal2)
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into public.profile_private (profile_id, matricula, matricula_orgao)
     values ('00000000-0000-0000-0000-000000000004', '  2023.0001-AB/7 ', '  UFPA   Belém ') $$,
  'T-DB-2A-A1a: o dono grava a própria matrícula'
);
select is(
  (select matricula || '|' || matricula_orgao from public.profile_private
    where profile_id = '00000000-0000-0000-0000-000000000004'),
  '2023.0001-AB/7|UFPA Belém',
  'T-DB-2A-A1b: matrícula e órgão são aparados'
);
select throws_ok(
  $$ update public.profile_private set matricula = 'ab'
      where profile_id = '00000000-0000-0000-0000-000000000004' $$,
  'P0001',
  'A matrícula deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou barra.',
  'T-DB-2A-A1c: matrícula curta é recusada'
);
select throws_ok(
  $$ update public.profile_private set matricula = '2023 0001'
      where profile_id = '00000000-0000-0000-0000-000000000004' $$,
  'P0001',
  'A matrícula deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou barra.',
  'T-DB-2A-A1d: matrícula com espaço no meio é recusada'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(
  (select count(*)::int from public.profile_private where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-A1e: outro pesquisador do mesmo projeto não lê a matrícula'
);
select throws_ok(
  $$ insert into public.profile_private (profile_id, matricula)
     values ('00000000-0000-0000-0000-000000000004', '999999') $$,
  '42501',
  null,
  'T-DB-2A-A1f: ninguém grava a matrícula de outra pessoa'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from public.profile_private where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-A1g: revisor do projeto não lê a matrícula'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.profile_private where profile_id = '00000000-0000-0000-0000-000000000004'),
  1,
  'T-DB-2A-A1h: coordenação do laboratório (aal2) lê a matrícula do membro'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select is(
  (select count(*)::int from public.profile_private where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-A1i: coordenação sem a segunda etapa (aal1) não lê a matrícula'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.profile_private where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-A1j: coordenação de outro laboratório não lê a matrícula'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-A2: foto de perfil
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.set_my_avatar(true) $$,
  'P0001',
  'A foto não foi encontrada. Envie a imagem de novo.',
  'T-DB-2A-A2a: marcar foto sem o arquivo no bucket é recusado'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('avatares', '00000000-0000-0000-0000-000000000004/avatar.webp', '00000000-0000-0000-0000-000000000004') $$,
  'T-DB-2A-A2b: o dono envia a própria foto'
);
select isnt(
  public.set_my_avatar(true),
  null,
  'T-DB-2A-A2c: set_my_avatar grava a data da foto'
);
select throws_ok(
  $$ update public.profiles set avatar_updated_at = now() - interval '1 day'
      where id = '00000000-0000-0000-0000-000000000004' $$,
  'P0001',
  'A foto do perfil só pode ser trocada pela ação de enviar foto.',
  'T-DB-2A-A2d: o cliente não altera avatar_updated_at direto'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('avatares', '00000000-0000-0000-0000-000000000004/avatar.webp', '00000000-0000-0000-0000-000000000005') $$,
  '42501',
  null,
  'T-DB-2A-A2e: ninguém grava a foto de outra pessoa'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('avatares', '00000000-0000-0000-0000-000000000005/outra.png', '00000000-0000-0000-0000-000000000005') $$,
  '42501',
  null,
  'T-DB-2A-A2f: só o caminho <id>/avatar.webp é aceito'
);
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'avatares' and name = '00000000-0000-0000-0000-000000000004/avatar.webp'),
  1,
  'T-DB-2A-A2g: colega do mesmo laboratório vê a foto'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'avatares' and name = '00000000-0000-0000-0000-000000000004/avatar.webp'),
  0,
  'T-DB-2A-A2h: coordenação de outro laboratório não vê a foto'
);
select pg_temp.sair();

select pg_temp.entrar('2a000000-0000-0000-0000-000000000001');
select is(
  public.can_view_profile_media('00000000-0000-0000-0000-000000000004'),
  false,
  'T-DB-2A-A2i: pessoa sem laboratório não vê a foto'
);
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-A3: currículos
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into public.profile_curricula (profile_id, kind, url)
     values ('00000000-0000-0000-0000-000000000004', 'ORCID', '0000-0002-1825-0097') $$,
  'T-DB-2A-A3a: ORCID válido é aceito'
);
select is(
  (select url from public.profile_curricula
    where profile_id = '00000000-0000-0000-0000-000000000004' and kind = 'ORCID'),
  'https://orcid.org/0000-0002-1825-0097',
  'T-DB-2A-A3b: ORCID é normalizado para o link oficial'
);
select throws_ok(
  $$ insert into public.profile_curricula (profile_id, kind, url)
     values ('00000000-0000-0000-0000-000000000004', 'ORCID', 'https://orcid.org/0000-0002-1825-0098') $$,
  'P0001',
  'O ORCID informado não confere com o dígito verificador. Confira os números.',
  'T-DB-2A-A3c: ORCID com dígito verificador errado é recusado'
);
select throws_ok(
  $$ insert into public.profile_curricula (profile_id, kind, url)
     values ('00000000-0000-0000-0000-000000000004', 'LATTES', 'https://example.com/cv') $$,
  'P0001',
  'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.',
  'T-DB-2A-A3d: Lattes fora de lattes.cnpq.br é recusado'
);
select throws_ok(
  $$ insert into public.profile_curricula (profile_id, kind, url)
     values ('00000000-0000-0000-0000-000000000004', 'RESEARCHGATE', 'http://researchgate.net/x') $$,
  'P0001',
  'O link deve começar com https://.',
  'T-DB-2A-A3e: demais links exigem https'
);
select throws_ok(
  $$ insert into public.profile_curricula (id, profile_id, kind, file_path)
     values ('2a000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000004', 'VITAE',
             '00000000-0000-0000-0000-000000000004/2a000000-0000-0000-0000-0000000000c1.pdf') $$,
  'P0001',
  'O PDF não foi encontrado. Envie o arquivo de novo.',
  'T-DB-2A-A3f: PDF que não está no bucket é recusado'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner)
     values ('curriculos', '00000000-0000-0000-0000-000000000004/2a000000-0000-0000-0000-0000000000c1.pdf',
             '00000000-0000-0000-0000-000000000004') $$,
  'T-DB-2A-A3g: o dono envia o PDF no próprio caminho'
);
select lives_ok(
  $$ insert into public.profile_curricula (id, profile_id, kind, file_path, label)
     values ('2a000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000004', 'VITAE',
             '00000000-0000-0000-0000-000000000004/2a000000-0000-0000-0000-0000000000c1.pdf', 'Currículo Vitae') $$,
  'T-DB-2A-A3h: currículo em PDF é registrado'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is(
  (select count(*)::int from public.profile_curricula where profile_id = '00000000-0000-0000-0000-000000000004'),
  2,
  'T-DB-2A-A3i: colega do mesmo laboratório vê os currículos'
);
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'curriculos' and name like '00000000-0000-0000-0000-000000000004/%'),
  1,
  'T-DB-2A-A3j: colega do mesmo laboratório lê o PDF'
);
delete from public.profile_curricula where profile_id = '00000000-0000-0000-0000-000000000004';
select is(
  (select count(*)::int from public.profile_curricula where profile_id = '00000000-0000-0000-0000-000000000004'),
  2,
  'T-DB-2A-A3k: ninguém apaga o currículo de outra pessoa'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.profile_curricula where profile_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-A3l: coordenação de outro laboratório não vê os currículos'
);
select pg_temp.sair();

-- Migração do Lattes (idempotente)
update public.profiles
   set lattes_url = 'https://lattes.cnpq.br/9876543210987654'
 where id = '00000000-0000-0000-0000-000000000005';
select is(
  public._migrar_lattes_para_curriculos(),
  1,
  'T-DB-2A-A3m: o link do Lattes do perfil vira um currículo LATTES'
);
select is(
  public._migrar_lattes_para_curriculos(),
  0,
  'T-DB-2A-A3n: rodar a migração de novo não duplica'
);
select is(
  (select lattes_url from public.profiles where id = '00000000-0000-0000-0000-000000000005'),
  'https://lattes.cnpq.br/9876543210987654',
  'T-DB-2A-A3o: a coluna antiga continua com o dado'
);

-- ============================================================================
-- T-DB-2A-A4: verificação em duas etapas
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000001', 'aal1');
select is(public.session_aal(), 'aal1', 'T-DB-2A-A4a: sessão só com senha é aal1');
select is(
  public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'),
  false,
  'T-DB-2A-A4b: coordenação sem aal2 não tem poderes de gestão'
);
select throws_ok(
  $$ select public.create_invite('20000000-0000-0000-0000-000000000001', 'RESEARCHER', 7, 5, false) $$,
  '42501',
  null,
  'T-DB-2A-A4c: RPC de gestão é recusada sem aal2'
);
select is(
  (select count(*)::int from public.supervised_plan_ids()),
  0,
  'T-DB-2A-A4d: coordenação sem aal2 não vê os planos do laboratório'
);
select is(
  (public.my_mfa_status() ->> 'blocked')::boolean,
  true,
  'T-DB-2A-A4e: my_mfa_status indica bloqueio para a coordenação sem 2FA'
);
select is(
  (public.my_mfa_status() -> 'reasons') ? 'COORDENACAO',
  true,
  'T-DB-2A-A4f: o motivo é a coordenação'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select is(
  public.is_lab_coordinator('10000000-0000-0000-0000-000000000001'),
  true,
  'T-DB-2A-A4g: coordenação com aal2 tem poderes de gestão'
);
select cmp_ok(
  (select count(*)::int from public.supervised_plan_ids()),
  '>',
  0,
  'T-DB-2A-A4h: coordenação com aal2 vê os planos do laboratório'
);
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1');
select is(
  (public.my_mfa_status() ->> 'required')::boolean,
  false,
  'T-DB-2A-A4i: para pesquisador, 2FA é opcional'
);
select throws_ok(
  $$ select public.generate_mfa_recovery_codes() $$,
  '42501',
  null,
  'T-DB-2A-A4j: sem fator verificado não há códigos de recuperação'
);
select pg_temp.sair();

-- Fator cadastrado (não verificado) e depois verificado: a ativação é auditada.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('2a000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000004',
        'teste-2a', 'totp', 'unverified', now(), now(), 'JBSWY3DPEHPK3PXP');
update auth.mfa_factors set status = 'verified' where id = '2a000000-0000-0000-0000-0000000000f1';
select is(
  (select count(*)::int from public.audit_log
    where action = 'MFA_ATIVADO' and record_id = '2a000000-0000-0000-0000-0000000000f1'),
  1,
  'T-DB-2A-A4k: ativação do fator vai para audit_log'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1');
select throws_ok(
  $$ select public.generate_mfa_recovery_codes() $$,
  '42501',
  null,
  'T-DB-2A-A4l: gerar códigos exige a sessão confirmada (aal2)'
);
select pg_temp.sair();

create temp table tmp_codigos (codigos text[]);
grant select, insert on tmp_codigos to authenticated;

select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
insert into tmp_codigos select public.generate_mfa_recovery_codes();
select is(
  (select array_length(codigos, 1) from tmp_codigos),
  10,
  'T-DB-2A-A4m: são gerados 10 códigos de recuperação'
);
select ok(
  (select bool_and(c ~ '^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$') from tmp_codigos, unnest(codigos) c),
  'T-DB-2A-A4n: códigos no formato XXXXX-XXXXX, sem caracteres ambíguos'
);
select is(
  (public.my_mfa_status() ->> 'recovery_codes_left')::int,
  10,
  'T-DB-2A-A4o: my_mfa_status informa os códigos restantes'
);
select pg_temp.sair();

select is(
  (select count(*)::int from public.mfa_recovery_codes c, tmp_codigos t
    where c.user_id = '00000000-0000-0000-0000-000000000004'
      and c.code_hash = any (t.codigos)),
  0,
  'T-DB-2A-A4p: o banco guarda só o hash, nunca o código'
);

select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'aal1');
select throws_ok(
  $$ select count(*) from public.mfa_recovery_codes $$,
  '42501',
  null,
  'T-DB-2A-A4q: a tabela de códigos não é legível pelo cliente'
);
select is(
  public.use_mfa_recovery_code('AAAAA-AAAAA'),
  false,
  'T-DB-2A-A4r: código de recuperação errado é recusado'
);
select is(
  public.use_mfa_recovery_code((select lower(codigos[3]) from tmp_codigos)),
  true,
  'T-DB-2A-A4s: código certo é aceito (sem diferenciar maiúsculas)'
);
select is(
  public.use_mfa_recovery_code((select codigos[3] from tmp_codigos)),
  false,
  'T-DB-2A-A4t: o mesmo código não vale uma segunda vez'
);
select is(
  (public.my_mfa_status() ->> 'has_verified_factor')::boolean,
  false,
  'T-DB-2A-A4u: usar o código remove o fator; a pessoa cadastra o aplicativo de novo'
);
select pg_temp.sair();

select is(
  (select count(*)::int from public.mfa_recovery_codes where user_id = '00000000-0000-0000-0000-000000000004'),
  0,
  'T-DB-2A-A4v: os códigos restantes são apagados junto com o fator'
);
select is(
  (select array_agg(action order by id)::text from public.audit_log
    where actor_id = '00000000-0000-0000-0000-000000000004' and action like 'MFA_%'),
  '{MFA_ATIVADO,MFA_CODIGOS_GERADOS,MFA_CODIGO_RECUPERACAO_RECUSADO,MFA_CODIGO_RECUPERACAO_USADO,MFA_REMOVIDO,MFA_CODIGO_RECUPERACAO_RECUSADO}',
  'T-DB-2A-A4w: ativação, geração, tentativas e remoção ficam em audit_log'
);

-- Administração da plataforma: carência de 14 dias, depois exige aal2.
insert into public.platform_admins (user_id) values ('2a000000-0000-0000-0000-000000000001');
select pg_temp.entrar('2a000000-0000-0000-0000-000000000001', 'aal1');
select is(public.is_platform_admin(), true, 'T-DB-2A-A4x: na carência, o painel abre sem 2FA');
select ok(
  (public.my_mfa_status() ->> 'grace_until') is not null
    and not (public.my_mfa_status() ->> 'blocked')::boolean,
  'T-DB-2A-A4y: my_mfa_status informa o fim da carência'
);
select pg_temp.sair();

update public.platform_admins set mfa_grace_until = now() - interval '1 minute'
 where user_id = '2a000000-0000-0000-0000-000000000001';
select pg_temp.entrar('2a000000-0000-0000-0000-000000000001', 'aal1');
select is(public.is_platform_admin(), false, 'T-DB-2A-A4z: depois da carência, sem aal2 o painel fecha');
select pg_temp.sair();
select pg_temp.entrar('2a000000-0000-0000-0000-000000000001');
select is(public.is_platform_admin(), true, 'T-DB-2A-A4z2: com aal2 o painel abre');
select pg_temp.sair();

-- ============================================================================
-- T-DB-2A-A5: termos na versão 2027-02; quem aceitou uma versão anterior precisa aceitar de novo
-- ============================================================================
select is(public.current_terms_version(), '2027-02', 'T-DB-2A-A5a: versão vigente dos termos é 2027-02');
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.accept_terms('2026-12') $$,
  'P0001',
  'Versão do termo inválida ou desatualizada. Versão vigente: 2027-02.',
  'T-DB-2A-A5b: aceite da versão antiga é recusado'
);
select lives_ok($$ select public.accept_terms('2027-02') $$, 'T-DB-2A-A5c: aceite da versão nova');
select is(
  (select terms_version from public.profiles where id = '00000000-0000-0000-0000-000000000004'),
  '2027-02',
  'T-DB-2A-A5d: o perfil passa a registrar 2027-02'
);
select pg_temp.sair();

select * from finish();
rollback;
