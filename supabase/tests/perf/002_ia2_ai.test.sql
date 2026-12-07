-- IA-2 (T-AI-C09): desempenho das 9 RPCs ai_* do servidor MCP com a carga de 150 bolsistas,
-- mais os 2 relatórios da IA-3
-- (scripts/carga/gerar_carga.sql). Como coordenação do Lab 1 (40 bolsistas), com aal2, e com o
-- assistente ligado em todos os laboratórios da carga. Mediana de 5 execuções <= 150 ms.

create extension if not exists pgtap;

begin;
select plan(12);

-- O assistente vem desligado; liga nos laboratórios da carga (como dono do banco, antes de entrar).
update public.laboratories set allow_external_ai = true where name like 'Lab Carga %';

select ok(
  (select count(*) from public.laboratories where name like 'Lab Carga %' and allow_external_ai) = 10,
  'Carga presente e assistente ligado nos 10 laboratórios'
);

create or replace function pg_temp.entrar(p_uid uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_uid, 'role', 'authenticated', 'aal', 'aal2', 'client_id', 'perf')::text, true);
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

-- Coordenação do Lab 1
select pg_temp.entrar('99000000-0000-0000-0000-000000000001');

create temp table medidas (ferramenta text, ms numeric) on commit drop;
grant all on medidas to authenticated;

do $$
declare
  v_consultas text[][] := array[
    ['quem_sou_eu', $q$ select public.ai_whoami() $q$],
    ['minhas_pendencias', $q$ select public.ai_my_pending('abertas', null) $q$],
    ['minha_agenda', $q$ select public.ai_my_agenda(current_date, current_date + 30, null) $q$],
    ['buscar_pessoa', $q$ select public.ai_find_person('bolsista carga 1', null) $q$],
    ['andamento_bolsista', $q$ select public.ai_researcher_progress('99000000-0000-0000-0003-000000000001') $q$],
    ['revisoes_pendentes', $q$ select public.ai_pending_reviews() $q$],
    ['resumo_do_dia', $q$ select public.ai_day_summary(null, null) $q$],
    ['avisos_nao_lidos', $q$ select public.ai_unread_announcements() $q$],
    ['minhas_notificacoes', $q$ select public.ai_my_notifications() $q$],
    ['relatorio_reunioes', $q$ select public.ai_meetings_report(current_date, current_date + 30, null) $q$],
    ['relatorio_andamento_equipe', $q$ select public.ai_team_progress(null) $q$]
  ];
  i int;
  v_ms numeric;
begin
  for i in 1..array_length(v_consultas, 1) loop
    v_ms := pg_temp.mediana_ms(v_consultas[i][2]);
    raise notice 'PERF_MEDIAN_MS ai_%=%', v_consultas[i][1], v_ms;
    insert into medidas values (v_consultas[i][1], v_ms);
  end loop;
end;
$$;

select ok((select ms from medidas where ferramenta = 'quem_sou_eu') <= 150, 'T-AI-C09 (1/9): quem_sou_eu <= 150 ms');
select ok((select ms from medidas where ferramenta = 'minhas_pendencias') <= 150, 'T-AI-C09 (2/9): minhas_pendencias <= 150 ms');
select ok((select ms from medidas where ferramenta = 'minha_agenda') <= 150, 'T-AI-C09 (3/9): minha_agenda (31 dias) <= 150 ms');
select ok((select ms from medidas where ferramenta = 'buscar_pessoa') <= 150, 'T-AI-C09 (4/9): buscar_pessoa <= 150 ms');
select ok((select ms from medidas where ferramenta = 'andamento_bolsista') <= 150, 'T-AI-C09 (5/9): andamento_bolsista <= 150 ms');
select ok((select ms from medidas where ferramenta = 'revisoes_pendentes') <= 150, 'T-AI-C09 (6/9): revisoes_pendentes <= 150 ms');
select ok((select ms from medidas where ferramenta = 'resumo_do_dia') <= 150, 'T-AI-C09 (7/9): resumo_do_dia <= 150 ms');
select ok((select ms from medidas where ferramenta = 'avisos_nao_lidos') <= 150, 'T-AI-C09 (8/9): avisos_nao_lidos <= 150 ms');
select ok((select ms from medidas where ferramenta = 'minhas_notificacoes') <= 150, 'T-AI-C09 (9/9): minhas_notificacoes <= 150 ms');

select ok((select ms from medidas where ferramenta = 'relatorio_reunioes') <= 150, 'IA-3: relatorio_reunioes (31 dias) <= 150 ms');
select ok((select ms from medidas where ferramenta = 'relatorio_andamento_equipe') <= 150, 'IA-3: relatorio_andamento_equipe (40 bolsistas) <= 150 ms');

select * from finish(true);
rollback;
