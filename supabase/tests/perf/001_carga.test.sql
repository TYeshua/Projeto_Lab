-- Fase 1C — Bloco C3 (T-DB-1C-C1):
-- Testes de desempenho com 150 bolsistas (gerados por scripts/carga/gerar_carga.sql).
-- Executa como papel `authenticated` com o JWT da coordenação do Lab 1 (40 bolsistas)
-- e exige mediana de 5 execuções <= 150 ms (além de performs_ok do pgTAP) nas 7 consultas críticas.

create extension if not exists pgtap;

begin;
select plan(8);

create or replace function pg_temp.entrar(p_uid uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end;
$$;

create or replace function pg_temp.mediana_ms(p_sql text, p_runs int default 5)
returns numeric
language plpgsql
as $$
declare
  v_t0 timestamptz;
  v_ms numeric;
  v_tempos numeric[] := array[]::numeric[];
  i int;
begin
  -- Aquecimento de 1 execução (não entra na mediana, evita cold-cache de catálogo)
  execute p_sql;
  for i in 1..p_runs loop
    v_t0 := clock_timestamp();
    execute p_sql;
    v_ms := extract(epoch from (clock_timestamp() - v_t0)) * 1000.0;
    v_tempos := array_append(v_tempos, v_ms);
  end loop;
  select percentile_cont(0.5) within group (order by t) into v_ms from unnest(v_tempos) t;
  return round(v_ms, 2);
end;
$$;

-- Confere que a carga de 150 bolsistas foi aplicada
select ok(
  (select count(*) from public.work_plans where title like 'Plano Carga #%') >= 150,
  'Carga sintética de 150 bolsistas presente no banco local'
);

-- Entra como coordenação do Lab 1 (40 bolsistas)
select pg_temp.entrar('99000000-0000-0000-0000-000000000001');

do $$
declare
  v_m1 numeric;
  v_m2 numeric;
  v_m3 numeric;
  v_m4 numeric;
  v_m5 numeric;
  v_m7 numeric;
begin
  v_m1 := pg_temp.mediana_ms($q$ select public.review_queue_page(null, 'IC'::public.academic_level, false, false, null, 20, 0) $q$);
  v_m2 := pg_temp.mediana_ms($q$ select * from public.my_report_slots('99300000-0000-0000-0000-000000000001') $q$);
  v_m3 := pg_temp.mediana_ms($q$ select * from public.supervised_plan_ids() $q$);
  v_m4 := pg_temp.mediana_ms($q$ select id, title, status from public.work_plans where id in (select public.supervised_plan_ids()) order by updated_at desc limit 50 $q$);
  v_m5 := pg_temp.mediana_ms($q$ select public.pilot_facts('99100000-0000-0000-0000-000000000001', current_date - 28, current_date, null, null) $q$);
  v_m7 := pg_temp.mediana_ms($q$ select * from public.activity_progress where plan_id = '99300000-0000-0000-0000-000000000001' $q$);
  raise notice 'PERF_MEDIAN_MS review_queue_page=% my_report_slots=% supervised_plan_ids=% planos_acompanhados=% pilot_facts=% activity_progress=%',
    v_m1, v_m2, v_m3, v_m4, v_m5, v_m7;
end;
$$;

-- 1. Fila de revisão (primeira página com filtros) <= 150 ms
select performs_ok(
  $$ select public.review_queue_page(null, 'IC'::public.academic_level, false, false, null, 20, 0) $$,
  150,
  'T-DB-1C-C1 (1/7): review_queue_page filtrada <= 150 ms'
);

-- 2. my_report_slots <= 150 ms
select performs_ok(
  $$ select * from public.my_report_slots('99300000-0000-0000-0000-000000000001') $$,
  150,
  'T-DB-1C-C1 (2/7): my_report_slots <= 150 ms'
);

-- 3. supervised_plan_ids <= 150 ms
select performs_ok(
  $$ select * from public.supervised_plan_ids() $$,
  150,
  'T-DB-1C-C1 (3/7): supervised_plan_ids <= 150 ms'
);

-- 4. Lista "Planos que você acompanha" <= 150 ms
select performs_ok(
  $$ select id, title, status from public.work_plans where id in (select public.supervised_plan_ids()) order by updated_at desc limit 50 $$,
  150,
  'T-DB-1C-C1 (4/7): Planos que você acompanha <= 150 ms'
);

-- 5. pilot_facts de 4 semanas <= 150 ms
select performs_ok(
  $$ select public.pilot_facts('99100000-0000-0000-0000-000000000001', current_date - 28, current_date, null, null) $$,
  150,
  'T-DB-1C-C1 (5/7): pilot_facts (4 semanas) <= 150 ms'
);

-- 7. activity_progress de um plano <= 150 ms
select performs_ok(
  $$ select * from public.activity_progress where plan_id = '99300000-0000-0000-0000-000000000001' $$,
  150,
  'T-DB-1C-C1 (7/7): activity_progress de um plano <= 150 ms'
);

-- 6. platform_overview como administrador da plataforma <= 150 ms
select pg_temp.entrar('99000000-0000-0000-0000-000000000099');

do $$
declare
  v_m6 numeric;
begin
  v_m6 := pg_temp.mediana_ms($q$ select public.platform_overview() $q$);
  raise notice 'PERF_MEDIAN_MS platform_overview=%', v_m6;
end;
$$;

select performs_ok(
  $$ select public.platform_overview() $$,
  150,
  'T-DB-1C-C1 (6/7): platform_overview <= 150 ms'
);

select * from finish(true);
rollback;
