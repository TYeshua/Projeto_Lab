-- Fase 2A — Bloco B: cronograma com hierarquia, datas, dependências e Gantt.
--  B1. schedule_activities ganha parent_id, level (MACRO, ETAPA, SUBETAPA, MICRO, pela
--      profundidade na hierarquia), start_date, end_date, percent_complete, responsible_id e
--      is_milestone. start_month/end_month continuam (o motor, a grade, a aderência e a
--      validação usam meses): passam a ser calculados das datas, relativos ao início da
--      vigência. Atividades antigas recebem datas a partir dos meses.
--  B2. schedule_dependencies (predecessora → sucessora, FS por padrão).
--  B3. Ciclos na hierarquia e nas dependências são barrados por gatilhos adiados para o fim da
--      transação (o editor grava em lote; estados intermediários não contam).
--  B4. percent_complete: das folhas, o progresso validado (só relatório validado conta); dos
--      pais, a média dos filhos ponderada pela duração. Atualizado quando o cronograma muda e
--      quando um relatório é validado. Fica fora do retrato da versão.
--  B5. build_plan_snapshot e validate_plan_snapshot com a estrutura nova (paridade com
--      engine/engine/validacao.py).

-- ============================================================================
-- B1. Colunas
-- ============================================================================
create type public.schedule_level as enum ('MACRO', 'ETAPA', 'SUBETAPA', 'MICRO');

alter table public.schedule_activities
  add column parent_id uuid references public.schedule_activities(id) on delete cascade,
  add column level public.schedule_level not null default 'MACRO',
  add column start_date date,
  add column end_date date,
  add column percent_complete smallint not null default 0,
  add column responsible_id uuid references public.profiles(id) on delete set null,
  add column is_milestone boolean not null default false,
  add constraint schedule_activities_percent_chk check (percent_complete between 0 and 100),
  add constraint schedule_activities_datas_chk check (
    (start_date is null and end_date is null)
    or (start_date is not null and end_date is not null and end_date >= start_date)
  ),
  add constraint schedule_activities_pai_chk check (parent_id is distinct from id);

create index idx_schedule_activities_parent on public.schedule_activities (parent_id);

-- Mês da vigência (1 = mês do início) de uma data; nunca abaixo de 1.
create or replace function public.schedule_month_of(p_plan_start date, p_day date)
returns int
language sql
immutable
set search_path = ''
as $$
  select greatest(
    1,
    (extract(year from p_day)::int - extract(year from p_plan_start)::int) * 12
      + extract(month from p_day)::int - extract(month from p_plan_start)::int + 1
  );
$$;

revoke all on function public.schedule_month_of(date, date) from public, anon;
grant execute on function public.schedule_month_of(date, date) to authenticated;

-- Data de um mês da vigência: o início do mês (sem passar do início da vigência) ou o fim do
-- mês (no último mês da vigência, sem passar do fim dela). Um mês além da vigência fica como
-- está, para a validação acusar.
create or replace function public.schedule_dates_of_months(
  p_plan_start date, p_plan_end date, p_month int, p_inicio boolean
)
returns date
language sql
immutable
set search_path = ''
as $$
  select case
    when p_inicio then greatest(
      (date_trunc('month', p_plan_start)::date + make_interval(months => p_month - 1))::date,
      p_plan_start)
    else case
      when p_plan_end is not null
           and p_month <= public.plan_total_months(p_plan_start, p_plan_end)
        then least(
          (date_trunc('month', p_plan_start)::date + make_interval(months => p_month)
            - interval '1 day')::date,
          p_plan_end)
      else (date_trunc('month', p_plan_start)::date + make_interval(months => p_month)
            - interval '1 day')::date
    end
  end;
$$;

revoke all on function public.schedule_dates_of_months(date, date, int, boolean) from public, anon;
grant execute on function public.schedule_dates_of_months(date, date, int, boolean) to authenticated;

-- Datas: a fonte. Meses: calculados delas (ou, sem datas, datas calculadas dos meses).
create or replace function public.enforce_schedule_activity_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inicio_plano date;
  v_fim_plano date;
begin
  if tg_op = 'UPDATE' and new.plan_id is distinct from old.plan_id then
    raise exception 'Não é permitido mover uma atividade para outro plano.';
  end if;

  if new.parent_id is not null and not exists (
    select 1 from public.schedule_activities p
    where p.id = new.parent_id and p.plan_id = new.plan_id
  ) then
    raise exception 'A atividade só pode ficar dentro de outra atividade do mesmo plano.';
  end if;

  select wp.start_date, wp.end_date into v_inicio_plano, v_fim_plano
  from public.work_plans wp where wp.id = new.plan_id;

  if new.is_milestone and new.start_date is not null then
    new.end_date := new.start_date;
  end if;

  if new.start_date is not null and new.end_date is not null then
    if new.end_date < new.start_date then
      raise exception 'O fim da atividade precisa ser igual ou posterior ao início.';
    end if;
    if v_inicio_plano is not null then
      new.start_month := public.schedule_month_of(v_inicio_plano, new.start_date);
      new.end_month := public.schedule_month_of(v_inicio_plano, new.end_date);
    end if;
  elsif v_inicio_plano is not null and new.start_month is not null and new.end_month is not null then
    new.start_date := public.schedule_dates_of_months(v_inicio_plano, v_fim_plano, new.start_month, true);
    new.end_date := public.schedule_dates_of_months(v_inicio_plano, v_fim_plano, new.end_month, false);
    if new.is_milestone then
      new.end_date := new.start_date;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_schedule_activity_rules() from public, anon, authenticated;

create trigger trg_schedule_activities_rules
  before insert or update on public.schedule_activities
  for each row execute function public.enforce_schedule_activity_rules();

-- Ciclo na hierarquia (conferido no fim da transação).
create or replace function public.check_schedule_hierarchy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_atual uuid;
  v_passos int := 0;
begin
  if not exists (select 1 from public.schedule_activities where id = new.id) then
    return null;
  end if;
  select parent_id into v_atual from public.schedule_activities where id = new.id;
  while v_atual is not null loop
    if v_atual = new.id then
      raise exception 'A atividade não pode ficar dentro dela mesma (ciclo na hierarquia).';
    end if;
    v_passos := v_passos + 1;
    if v_passos > 64 then
      raise exception 'A hierarquia do cronograma está longa demais.';
    end if;
    select parent_id into v_atual from public.schedule_activities where id = v_atual;
  end loop;
  return null;
end;
$$;

revoke all on function public.check_schedule_hierarchy() from public, anon, authenticated;

create constraint trigger trg_schedule_activities_hierarquia
  after insert or update of parent_id on public.schedule_activities
  deferrable initially deferred
  for each row execute function public.check_schedule_hierarchy();

-- Vigência muda → meses das atividades com data são recalculados.
create or replace function public.recalc_schedule_months()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.start_date is distinct from old.start_date and new.start_date is not null then
    update public.schedule_activities a
       set start_month = public.schedule_month_of(new.start_date, a.start_date),
           end_month = public.schedule_month_of(new.start_date, a.end_date)
     where a.plan_id = new.id
       and a.start_date is not null;
  end if;
  return new;
end;
$$;

revoke all on function public.recalc_schedule_months() from public, anon, authenticated;

create trigger trg_work_plans_recalc_schedule
  after update of start_date on public.work_plans
  for each row execute function public.recalc_schedule_months();

-- Atividades antigas: datas a partir dos meses e do início da vigência.
create or replace function public._datas_das_atividades_antigas()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  update public.schedule_activities a
     set start_date = public.schedule_dates_of_months(wp.start_date, wp.end_date, a.start_month, true),
         end_date = case when a.is_milestone
                         then public.schedule_dates_of_months(wp.start_date, wp.end_date, a.start_month, true)
                         else public.schedule_dates_of_months(wp.start_date, wp.end_date, a.end_month, false)
                    end
    from public.work_plans wp
   where wp.id = a.plan_id
     and wp.start_date is not null
     and a.start_date is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public._datas_das_atividades_antigas() from public, anon, authenticated;

alter table public.schedule_activities disable trigger trg_schedule_activities_updated_at;
select public._datas_das_atividades_antigas();
alter table public.schedule_activities enable trigger trg_schedule_activities_updated_at;

-- ============================================================================
-- B2/B3. Dependências
-- ============================================================================
create table public.schedule_dependencies (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  predecessor_id uuid not null references public.schedule_activities(id) on delete cascade,
  successor_id uuid not null references public.schedule_activities(id) on delete cascade,
  kind text not null default 'FS',
  created_at timestamptz not null default now(),
  constraint schedule_dependencies_tipo_chk check (kind in ('FS', 'SS', 'FF', 'SF')),
  constraint schedule_dependencies_distintas_chk check (predecessor_id <> successor_id),
  constraint schedule_dependencies_unica unique (predecessor_id, successor_id)
);

create index idx_schedule_dependencies_plan on public.schedule_dependencies (plan_id);
create index idx_schedule_dependencies_successor on public.schedule_dependencies (successor_id);

create or replace function public.enforce_schedule_dependency_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.schedule_activities a
    where a.id = new.predecessor_id and a.plan_id = new.plan_id
  ) or not exists (
    select 1 from public.schedule_activities a
    where a.id = new.successor_id and a.plan_id = new.plan_id
  ) then
    raise exception 'A dependência precisa ligar duas atividades do mesmo plano.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_schedule_dependency_rules() from public, anon, authenticated;

create trigger trg_schedule_dependencies_rules
  before insert or update on public.schedule_dependencies
  for each row execute function public.enforce_schedule_dependency_rules();

create or replace function public.check_schedule_dependency_cycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.schedule_dependencies where id = new.id) then
    return null;
  end if;
  -- Da sucessora, seguindo as dependências, não se pode voltar à predecessora.
  if exists (
    with recursive caminho(atividade, passos) as (
      select new.successor_id, 0
      union
      select d.successor_id, c.passos + 1
      from caminho c
      join public.schedule_dependencies d on d.predecessor_id = c.atividade
      where c.passos < 500
    )
    select 1 from caminho where atividade = new.predecessor_id
  ) then
    raise exception 'As dependências do cronograma formam um ciclo.';
  end if;
  return null;
end;
$$;

revoke all on function public.check_schedule_dependency_cycle() from public, anon, authenticated;

create constraint trigger trg_schedule_dependencies_ciclo
  after insert or update on public.schedule_dependencies
  deferrable initially deferred
  for each row execute function public.check_schedule_dependency_cycle();

alter table public.schedule_dependencies enable row level security;
revoke all on public.schedule_dependencies from public, anon;
grant select, insert, update, delete on public.schedule_dependencies to authenticated;

create policy schedule_dependencies_select on public.schedule_dependencies
  for select to authenticated
  using (public.can_view_plan(plan_id));

create policy schedule_dependencies_insert on public.schedule_dependencies
  for insert to authenticated
  with check (public.can_edit_plan_content(plan_id));

create policy schedule_dependencies_update on public.schedule_dependencies
  for update to authenticated
  using (public.can_edit_plan_content(plan_id))
  with check (public.can_edit_plan_content(plan_id));

create policy schedule_dependencies_delete on public.schedule_dependencies
  for delete to authenticated
  using (public.can_edit_plan_content(plan_id));

-- ============================================================================
-- B4. Avanço: folhas pelo progresso validado; pais pela média ponderada dos filhos
-- ============================================================================
create or replace function public.refresh_schedule_progress(p_plan uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_nivel int;
begin
  create temporary table if not exists tmp_avanco (
    id uuid primary key,
    parent_id uuid,
    profundidade int,
    duracao int,
    avanco numeric
  ) on commit drop;
  -- truncate, não delete sem where: o Supabase usa pg-safeupdate nas conexões da API.
  truncate tmp_avanco;

  insert into tmp_avanco (id, parent_id, profundidade, duracao, avanco)
  with recursive arvore as (
    select a.id, a.parent_id, 0 as profundidade
    from public.schedule_activities a
    where a.plan_id = p_plan and a.parent_id is null
    union all
    select f.id, f.parent_id, arvore.profundidade + 1
    from public.schedule_activities f
    join arvore on f.parent_id = arvore.id
    where arvore.profundidade < 16
  )
  select
    arvore.id,
    arvore.parent_id,
    arvore.profundidade,
    greatest(1, coalesce(a.end_date - a.start_date + 1, (a.end_month - a.start_month + 1) * 30)),
    coalesce(ap.validated_progress, 0)
  from arvore
  join public.schedule_activities a on a.id = arvore.id
  left join public.activity_progress ap on ap.activity_id = arvore.id;

  for v_nivel in reverse (select coalesce(max(profundidade), 0) from tmp_avanco) - 1 .. 0 loop
    update tmp_avanco pai
       set avanco = f.media
      from (
        select parent_id, sum(avanco * duracao) / sum(duracao) as media
        from tmp_avanco
        where parent_id is not null
        group by parent_id
      ) f
     where pai.id = f.parent_id
       and pai.profundidade = v_nivel;
  end loop;

  update public.schedule_activities a
     set percent_complete = round(t.avanco)::smallint
    from tmp_avanco t
   where a.id = t.id
     and a.percent_complete is distinct from round(t.avanco)::smallint;
end;
$$;

revoke all on function public.refresh_schedule_progress(uuid) from public, anon, authenticated;

create or replace function public.trg_refresh_schedule_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A validação chega aqui por dentro de outro gatilho (revisão → status), então este ramo
  -- não olha a profundidade.
  if tg_table_name = 'periodic_reports' then
    if new.status = 'VALIDATED'::public.report_status
       and old.status is distinct from new.status then
      perform public.refresh_schedule_progress(new.plan_id);
    end if;
    return null;
  end if;
  -- No cronograma, a própria atualização do avanço (feita por gatilho) não dispara de novo.
  if pg_catalog.pg_trigger_depth() > 1 then
    return null;
  end if;
  if tg_op = 'DELETE' then
    perform public.refresh_schedule_progress(old.plan_id);
  else
    perform public.refresh_schedule_progress(new.plan_id);
  end if;
  return null;
end;
$$;

revoke all on function public.trg_refresh_schedule_progress() from public, anon, authenticated;

create trigger trg_schedule_activities_avanco
  after insert or update of parent_id, start_date, end_date, start_month, end_month or delete
  on public.schedule_activities
  for each row execute function public.trg_refresh_schedule_progress();

create trigger trg_periodic_reports_avanco
  after update of status on public.periodic_reports
  for each row execute function public.trg_refresh_schedule_progress();

-- ============================================================================
-- B5. Retrato da versão e validação (paridade com engine/engine/validacao.py)
-- ============================================================================
create or replace function public.build_plan_snapshot(p_plan uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', wp.id,
    'project_id', wp.project_id,
    'researcher_id', wp.researcher_id,
    'title', wp.title,
    'status', wp.status,
    'call_notice', wp.call_notice,
    'grant_type', wp.grant_type,
    'knowledge_area', wp.knowledge_area,
    'start_date', wp.start_date,
    'end_date', wp.end_date,
    'summary', wp.summary,
    'introduction', wp.introduction,
    'justification', wp.justification,
    'general_objective', wp.general_objective,
    'report_frequency', wp.report_frequency,
    'due_weekday', wp.due_weekday,
    'due_day_of_month', wp.due_day_of_month,
    'require_image', wp.require_image,
    'objectives', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'type', o.type, 'description', o.description, 'position', o.position
      ) order by o.position, o.id)
      from public.plan_objectives o where o.plan_id = wp.id
    ), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'objective_id', s.objective_id, 'title', s.title,
        'description', s.description, 'position', s.position
      ) order by s.position, s.id)
      from public.methodology_steps s where s.plan_id = wp.id
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'step_id', a.step_id, 'title', a.title, 'category', a.category,
        'start_month', a.start_month, 'end_month', a.end_month, 'position', a.position,
        'parent_id', a.parent_id, 'level', a.level, 'start_date', a.start_date,
        'end_date', a.end_date, 'responsible_id', a.responsible_id,
        'is_milestone', a.is_milestone
      ) order by a.position, a.id)
      from public.schedule_activities a where a.plan_id = wp.id
    ), '[]'::jsonb),
    'dependencies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'predecessor_id', d.predecessor_id, 'successor_id', d.successor_id,
        'kind', d.kind
      ) order by d.created_at, d.id)
      from public.schedule_dependencies d where d.plan_id = wp.id
    ), '[]'::jsonb),
    'references', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'citation', r.citation, 'position', r.position
      ) order by r.position, r.id)
      from public.plan_references r where r.plan_id = wp.id
    ), '[]'::jsonb)
  )
  from public.work_plans wp
  where wp.id = p_plan;
$$;

-- Regras de ERRO do plano. Mantenha idênticas a engine/engine/validacao.py (teste de paridade).
create or replace function public.validate_plan_snapshot(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_erros jsonb := '[]'::jsonb;
  v_start date := nullif(p->>'start_date', '')::date;
  v_end date := nullif(p->>'end_date', '')::date;
  v_total int := public.plan_total_months(v_start, v_end);
  v_activity jsonb;
  v_ordem jsonb := '[]'::jsonb;
  v_por_id jsonb := '{}'::jsonb;
  v_pai jsonb;
  v_atual text;
  v_passos int;
  v_profundidade int;
  v_ciclo boolean;
  v_orfa boolean;
  v_niveis text[] := array['MACRO', 'ETAPA', 'SUBETAPA', 'MICRO'];
  v_rotulos text[] := array['Macro', 'Etapa', 'Subetapa', 'Micro'];
  v_ini date;
  v_fim date;
  v_pai_ini date;
  v_pai_fim date;
begin
  -- Aba 1
  if v_start is null then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'start_date', 'mensagem', 'Informe a data de início.');
  end if;
  if v_end is null then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'end_date', 'mensagem', 'Informe a data de término.');
  end if;
  if v_start is not null and v_end is not null and v_end <= v_start then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'end_date',
      'mensagem', 'A data de término deve ser posterior à data de início.');
  end if;
  if v_total is not null and v_total > 48 then
    v_erros := v_erros || jsonb_build_object('aba', 1, 'campo', 'end_date',
      'mensagem', 'A vigência não pode passar de 48 meses.');
  end if;

  -- Aba 2
  if char_length(btrim(coalesce(p->>'title', ''))) < 10 then
    v_erros := v_erros || jsonb_build_object('aba', 2, 'campo', 'title',
      'mensagem', 'O título deve ter pelo menos 10 caracteres.');
  end if;
  if btrim(coalesce(p->>'summary', '')) = '' then
    v_erros := v_erros || jsonb_build_object('aba', 2, 'campo', 'summary', 'mensagem', 'Escreva o resumo.');
  end if;

  -- Aba 3
  if btrim(coalesce(p->>'general_objective', '')) = '' then
    v_erros := v_erros || jsonb_build_object('aba', 3, 'campo', 'general_objective',
      'mensagem', 'Escreva o objetivo geral.');
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p->'objectives', '[]'::jsonb)) o
    where o->>'type' = 'SPECIFIC_OBJECTIVE'
  ) then
    v_erros := v_erros || jsonb_build_object('aba', 3, 'campo', 'objectives',
      'mensagem', 'Cadastre ao menos um objetivo específico.');
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p->'objectives', '[]'::jsonb)) o
    where o->>'type' = 'EXPECTED_RESULT'
  ) then
    v_erros := v_erros || jsonb_build_object('aba', 3, 'campo', 'expected_results',
      'mensagem', 'Cadastre ao menos um resultado esperado.');
  end if;

  -- Aba 4
  if jsonb_array_length(coalesce(p->'steps', '[]'::jsonb)) = 0 then
    v_erros := v_erros || jsonb_build_object('aba', 4, 'campo', 'steps',
      'mensagem', 'Cadastre ao menos uma etapa da metodologia.');
  end if;

  -- Aba 5
  if jsonb_array_length(coalesce(p->'activities', '[]'::jsonb)) = 0 then
    v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
      'mensagem', 'Cadastre ao menos uma atividade no cronograma.');
    return v_erros;
  end if;

  select coalesce(jsonb_agg(a order by (a->>'position')::int nulls last, a->>'title'), '[]'::jsonb)
    into v_ordem
  from jsonb_array_elements(p->'activities') a;

  select coalesce(jsonb_object_agg(a->>'id', a), '{}'::jsonb) into v_por_id
  from jsonb_array_elements(p->'activities') a
  where a->>'id' is not null;

  -- Vigência: por mês (atividade sem datas) ou por data.
  if v_total is not null then
    for v_activity in select a from jsonb_array_elements(v_ordem) a loop
      v_ini := nullif(v_activity->>'start_date', '')::date;
      v_fim := nullif(v_activity->>'end_date', '')::date;
      if v_ini is null or v_fim is null then
        if (v_activity->>'end_month')::int > v_total then
          v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
            'mensagem', pg_catalog.format(
              'A atividade "%s" termina depois do fim da vigência (mês %s de %s).',
              v_activity->>'title', v_activity->>'end_month', v_total));
        end if;
      else
        if v_ini < v_start then
          v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
            'mensagem', pg_catalog.format(
              'A atividade "%s" começa antes do início da vigência.', v_activity->>'title'));
        end if;
        if v_fim > v_end then
          v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
            'mensagem', pg_catalog.format(
              'A atividade "%s" termina depois do fim da vigência.', v_activity->>'title'));
        end if;
      end if;
    end loop;
  end if;

  -- Hierarquia: pai existente, sem ciclo, nível pela profundidade e filho dentro do pai.
  for v_activity in select a from jsonb_array_elements(v_ordem) a loop
    v_ciclo := false;
    v_orfa := false;
    v_profundidade := 0;
    v_atual := nullif(v_activity->>'parent_id', '');
    v_passos := 0;
    while v_atual is not null loop
      if v_atual = v_activity->>'id' then
        v_ciclo := true;
        exit;
      end if;
      if not (v_por_id ? v_atual) then
        v_orfa := true;
        exit;
      end if;
      v_profundidade := v_profundidade + 1;
      v_passos := v_passos + 1;
      if v_passos > jsonb_array_length(v_ordem) then
        exit;
      end if;
      v_atual := nullif(v_por_id->v_atual->>'parent_id', '');
    end loop;

    if v_ciclo then
      v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
        'mensagem', pg_catalog.format(
          'A atividade "%s" está dentro dela mesma (ciclo na hierarquia).', v_activity->>'title'));
      continue;
    end if;
    if v_orfa then
      v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
        'mensagem', pg_catalog.format(
          'A atividade "%s" está dentro de uma atividade que não existe.', v_activity->>'title'));
      continue;
    end if;
    if v_passos > jsonb_array_length(v_ordem) then
      continue;
    end if;
    if v_profundidade > 3 then
      v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
        'mensagem', pg_catalog.format(
          'A hierarquia de "%s" passa de 4 níveis.', v_activity->>'title'));
    elsif coalesce(v_activity->>'level', 'MACRO') <> v_niveis[v_profundidade + 1] then
      v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
        'mensagem', pg_catalog.format(
          'A atividade "%s" deve ser do nível %s pela posição na hierarquia.',
          v_activity->>'title', v_rotulos[v_profundidade + 1]));
    end if;

    v_pai := case when nullif(v_activity->>'parent_id', '') is null then null
                  else v_por_id->(v_activity->>'parent_id') end;
    if v_pai is not null then
      v_ini := nullif(v_activity->>'start_date', '')::date;
      v_fim := nullif(v_activity->>'end_date', '')::date;
      v_pai_ini := nullif(v_pai->>'start_date', '')::date;
      v_pai_fim := nullif(v_pai->>'end_date', '')::date;
      if v_ini is not null and v_fim is not null and v_pai_ini is not null and v_pai_fim is not null
         and (v_ini < v_pai_ini or v_fim > v_pai_fim) then
        v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'activities',
          'mensagem', pg_catalog.format(
            'A atividade "%s" fica fora do período de "%s".',
            v_activity->>'title', v_pai->>'title'));
      end if;
    end if;
  end loop;

  -- Dependências sem ciclo.
  if exists (
    with recursive arestas as (
      select d->>'predecessor_id' as de, d->>'successor_id' as para
      from jsonb_array_elements(coalesce(p->'dependencies', '[]'::jsonb)) d
    ),
    caminho(inicio, atual, passos) as (
      select de, para, 1 from arestas
      union
      select c.inicio, e.para, c.passos + 1
      from caminho c join arestas e on e.de = c.atual
      where c.passos < 200
    )
    select 1 from caminho where inicio = atual
  ) then
    v_erros := v_erros || jsonb_build_object('aba', 5, 'campo', 'dependencies',
      'mensagem', 'As dependências do cronograma formam um ciclo.');
  end if;

  return v_erros;
end;
$$;

revoke all on function public.build_plan_snapshot(uuid) from public, anon, authenticated;
revoke all on function public.validate_plan_snapshot(jsonb) from public, anon, authenticated;
