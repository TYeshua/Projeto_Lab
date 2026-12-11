-- Fase 2B — H7: paleta e tema no perfil, paleta do laboratório, validação do formato e o
-- assistente de IA fora.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

create function pg_temp.entrar(p_user uuid, p_client text default null) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', 'aal2', 'client_id', p_client))::text, true);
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
-- Perfil
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select lives_ok($$ select public.set_my_appearance('{"tipo":"pronta","id":"floresta"}', 'escuro') $$,
  'T-H7-01: a pessoa escolhe uma paleta pronta e o tema');
select is((select palette ->> 'id' from public.profiles where id = '00000000-0000-0000-0000-000000000004'),
  'floresta', 'T-H7-02: a paleta fica no perfil (vale em todos os aparelhos)');
select is((select theme from public.profiles where id = '00000000-0000-0000-0000-000000000004'),
  'escuro', 'T-H7-03: e o tema também');
select lives_ok($$ select public.set_my_appearance(
  '{"tipo":"propria","base":"#F4F6F1","principal":"#1f4d3a","destaque":"#E3C98F"}', 'sistema') $$,
  'T-H7-04: paleta própria com três cores');
select lives_ok($$ select public.set_my_appearance('{"tipo":"laboratorio"}', null) $$,
  'T-H7-05: "Paleta do laboratório" como escolha pessoal');
select lives_ok($$ select public.set_my_appearance(null, null) $$, 'T-H7-06: voltar ao padrão');
select is((select palette from public.profiles where id = '00000000-0000-0000-0000-000000000004'),
  null, 'T-H7-07: padrão é sem paleta guardada');

select throws_ok($$ select public.set_my_appearance('{"tipo":"pronta","id":"neon"}', null) $$,
  '22023', 'Paleta inválida.', 'T-H7-08: paleta que não existe');
select throws_ok($$ select public.set_my_appearance(
  '{"tipo":"propria","base":"red","principal":"#000000","destaque":"#ffffff"}', null) $$,
  '22023', 'Paleta inválida.', 'T-H7-09: cor fora do formato #rrggbb');
select throws_ok($$ select public.set_my_appearance(
  '{"tipo":"pronta","id":"grafite","extra":"<script>"}', null) $$,
  '22023', 'Paleta inválida.', 'T-H7-10: campo a mais');
select throws_ok($$ select public.set_my_appearance(null, 'roxo') $$,
  '22023', 'Tema inválido.', 'T-H7-11: tema que não existe');
select throws_ok($$ update public.profiles set palette = '{"tipo":"pronta","id":"neon"}'
  where id = '00000000-0000-0000-0000-000000000004' $$,
  '23514', null, 'T-H7-12: nem pela tabela entra paleta inválida');
select pg_temp.sair();

-- O assistente de IA não muda a aparência.
select pg_temp.entrar('00000000-0000-0000-0000-000000000004', 'cliente-ia');
select throws_ok($$ select public.set_my_appearance('{"tipo":"pronta","id":"vinho"}', null) $$,
  '42501', null, 'T-H7-13: o assistente não muda a aparência');
select pg_temp.sair();

-- ============================================================================
-- Laboratório
-- ============================================================================
select pg_temp.entrar('00000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.set_lab_palette('10000000-0000-0000-0000-000000000001',
  '{"tipo":"pronta","id":"marinho"}') $$, '42501', null, 'T-H7-14: pesquisador não muda a paleta do laboratório');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.set_lab_palette('10000000-0000-0000-0000-000000000001',
  '{"tipo":"pronta","id":"marinho"}') $$, '42501', null, 'T-H7-15: nem a coordenação de outro laboratório');
select pg_temp.sair();

select pg_temp.entrar('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.set_lab_palette('10000000-0000-0000-0000-000000000001',
  '{"tipo":"laboratorio"}') $$, '22023', 'Paleta inválida.', 'T-H7-16: o laboratório não aponta para si mesmo');
select lives_ok($$ select public.set_lab_palette('10000000-0000-0000-0000-000000000001',
  '{"tipo":"pronta","id":"marinho"}') $$, 'T-H7-17: a coordenação define a paleta do laboratório');
select pg_temp.sair();

select is((select palette ->> 'id' from public.laboratories where id = '10000000-0000-0000-0000-000000000001'),
  'marinho', 'T-H7-18: paleta guardada no laboratório');
select is((select count(*) from public.audit_log where action = 'PALETA_DO_LABORATORIO'
  and record_id = '10000000-0000-0000-0000-000000000001'), 1::bigint, 'T-H7-19: a troca fica no histórico');

select pg_temp.entrar('00000000-0000-0000-0000-000000000005');
select is((select palette ->> 'id' from public.laboratories where id = '10000000-0000-0000-0000-000000000001'),
  'marinho', 'T-H7-20: quem é do laboratório lê a paleta dele');
select pg_temp.sair();

select * from finish();
rollback;
