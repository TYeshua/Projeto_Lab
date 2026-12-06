-- Fase 2A — Bloco E: bolsas.
--  E1. Modalidade da bolsa no plano: work_plans.grant_modality (lista fixa), preenchida a partir
--      do texto livre grant_type, que continua no plano (e no retrato das versões) como
--      observação. Assim nenhum plano homologado ganha uma diferença que o bolsista não fez.
--  E2. scholarships: bolsista, agência, modalidade, prazo e status. Leitura: coordenação/vice
--      (aal2), orientador designado do bolsista no projeto e o próprio bolsista. Escrita: só a
--      coordenação.
--  E3. scholarship_values: valor mensal em centavos (BRL), só para a coordenação (decisão do
--      usuário, 05/12/2026). Fica numa tabela à parte porque o RLS filtra linhas, não colunas.
--  E4. Sobreposição: nunca duas bolsas ativas do mesmo bolsista no mesmo plano com períodos que
--      se cruzam; no mesmo laboratório, só se laboratories.allow_scholarship_stacking (padrão:
--      bloqueado, decisão do usuário).
--  E5. lab_scholarships(p_lab): painel do laboratório por vencimento, com a faixa de alerta
--      (90, 60 e 30 dias) que o Bloco G transforma em notificação.

-- ============================================================================
-- E1. Modalidade
-- ============================================================================
create type public.scholarship_modality as enum (
  'IC_PIBIC',
  'IC_PIBITI',
  'IC_INSTITUCIONAL',
  'MESTRADO',
  'DOUTORADO',
  'POS_DOUTORADO',
  'APOIO_TECNICO',
  'PRODUTIVIDADE',
  'EXTENSAO',
  'OUTRA',
  'SEM_BOLSA'
);

alter table public.work_plans
  add column grant_modality public.scholarship_modality;

comment on column public.work_plans.grant_type is
  'Desde a Fase 2A: observação livre sobre a bolsa. A modalidade fica em grant_modality.';

-- Leitura do texto antigo. Ordem importa: PIBITI antes de PIBIC; pós-doutorado antes de doutorado.
create or replace function public._modalidade_do_texto(p_texto text)
returns public.scholarship_modality
language sql
immutable
set search_path = ''
as $$
  select case
    when p_texto is null or btrim(p_texto) = '' then null
    when lower(p_texto) ~ 'sem bolsa|volunt[aá]ri' then 'SEM_BOLSA'::public.scholarship_modality
    when lower(p_texto) ~ 'pibiti' then 'IC_PIBITI'::public.scholarship_modality
    when lower(p_texto) ~ 'pibic' then 'IC_PIBIC'::public.scholarship_modality
    when lower(p_texto) ~ 'p[oó]s[- ]?(doc|doutorado)|\mpdj\M' then 'POS_DOUTORADO'::public.scholarship_modality
    when lower(p_texto) ~ 'doutorado|\mgd\M' then 'DOUTORADO'::public.scholarship_modality
    when lower(p_texto) ~ 'mestrado|\mgm\M' then 'MESTRADO'::public.scholarship_modality
    when lower(p_texto) ~ 'inicia[cç][aã]o|\mic\M' then 'IC_INSTITUCIONAL'::public.scholarship_modality
    when lower(p_texto) ~ 'produtividade|\mpq\M' then 'PRODUTIVIDADE'::public.scholarship_modality
    when lower(p_texto) ~ 'extens[aã]o' then 'EXTENSAO'::public.scholarship_modality
    when lower(p_texto) ~ 't[eé]cnic|\mdti\M|\mat\M|apoio' then 'APOIO_TECNICO'::public.scholarship_modality
    else 'OUTRA'::public.scholarship_modality
  end;
$$;

revoke all on function public._modalidade_do_texto(text) from public, anon, authenticated;

-- Só a coluna nova muda. O "atualizado em" dos planos fica como estava (é ele que ordena as
-- listas), por isso o gatilho de updated_at fica desligado só nesta atualização.
alter table public.work_plans disable trigger trg_work_plans_updated_at;
update public.work_plans
   set grant_modality = public._modalidade_do_texto(grant_type)
 where grant_modality is null
   and grant_type is not null;
alter table public.work_plans enable trigger trg_work_plans_updated_at;

-- ============================================================================
-- E2. Bolsas
-- ============================================================================
create type public.scholarship_agency as enum ('CNPQ', 'CAPES', 'FAP', 'INSTITUCIONAL', 'OUTRA');
create type public.scholarship_status as enum ('ATIVA', 'ENCERRADA', 'SUSPENSA');

alter table public.laboratories
  add column allow_scholarship_stacking boolean not null default false;

create table public.scholarships (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  agency public.scholarship_agency not null,
  agency_detail text,
  modality public.scholarship_modality not null,
  start_date date not null,
  end_date date not null,
  status public.scholarship_status not null default 'ATIVA',
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scholarships_periodo_chk check (end_date >= start_date),
  constraint scholarships_modalidade_chk check (modality <> 'SEM_BOLSA'),
  constraint scholarships_detalhe_chk check (agency_detail is null or char_length(agency_detail) <= 80),
  constraint scholarships_notas_chk check (notes is null or char_length(notes) <= 1000)
);

create index idx_scholarships_plan on public.scholarships (plan_id);
create index idx_scholarships_profile on public.scholarships (profile_id, status);
create index idx_scholarships_end on public.scholarships (end_date) where status = 'ATIVA';

create trigger trg_scholarships_updated_at
  before update on public.scholarships
  for each row execute function public.set_updated_at();

create trigger trg_audit_scholarships
  after insert or update or delete on public.scholarships
  for each row execute function public.record_audit_log();

create or replace function public.scholarship_plan_project(p_plan uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select wp.project_id from public.work_plans wp where wp.id = p_plan;
$$;

revoke all on function public.scholarship_plan_project(uuid) from public, anon;
grant execute on function public.scholarship_plan_project(uuid) to authenticated;

-- Quem vê a bolsa (sem o valor): coordenação/vice (aal2), o próprio bolsista e quem o orienta
-- no projeto do plano, com vínculo ativo.
create or replace function public.can_view_scholarship(p_plan uuid, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      p_profile = (select auth.uid())
      or public.is_project_coordinator(public.scholarship_plan_project(p_plan))
      or exists (
        select 1
        from public.mentorships ms
        join public.memberships m
          on m.project_id = ms.project_id
         and m.user_id = ms.mentor_id
         and m.status = 'ACTIVE'::public.membership_status
        where ms.project_id = public.scholarship_plan_project(p_plan)
          and ms.mentor_id = (select auth.uid())
          and ms.mentee_id = p_profile
      )
    );
$$;

revoke all on function public.can_view_scholarship(uuid, uuid) from public, anon;
grant execute on function public.can_view_scholarship(uuid, uuid) to authenticated;

create or replace function public.enforce_scholarship_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_lab uuid;
  v_acumula boolean;
begin
  if tg_op = 'UPDATE'
     and (new.plan_id is distinct from old.plan_id
          or new.profile_id is distinct from old.profile_id
          or new.created_at is distinct from old.created_at
          or new.created_by is distinct from old.created_by) then
    raise exception 'Não é permitido trocar o plano ou o bolsista de uma bolsa; encerre e cadastre outra.';
  end if;

  if new.start_date is null or new.end_date is null or new.end_date < new.start_date then
    raise exception 'O fim da bolsa precisa ser igual ou posterior ao início.';
  end if;

  select * into v_plan from public.work_plans where id = new.plan_id;
  if new.profile_id is distinct from v_plan.researcher_id then
    raise exception 'O bolsista precisa ser a pessoa responsável pelo plano.';
  end if;

  new.agency_detail := nullif(btrim(coalesce(new.agency_detail, '')), '');
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  end if;

  if new.status = 'ATIVA'::public.scholarship_status then
    select up.lab_id, l.allow_scholarship_stacking
      into v_lab, v_acumula
    from public.umbrella_projects up
    join public.laboratories l on l.id = up.lab_id
    where up.id = v_plan.project_id;

    -- Duas inserções ao mesmo tempo para a mesma pessoa esperam uma pela outra.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('bolsa:' || new.profile_id::text));

    if exists (
      select 1 from public.scholarships s
      where s.plan_id = new.plan_id
        and s.profile_id = new.profile_id
        and s.id <> new.id
        and s.status = 'ATIVA'::public.scholarship_status
        and daterange(s.start_date, s.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')
    ) then
      raise exception 'Este bolsista já tem uma bolsa ativa neste plano com período que se sobrepõe.';
    end if;

    if not v_acumula and exists (
      select 1
      from public.scholarships s
      join public.work_plans wp on wp.id = s.plan_id
      join public.umbrella_projects up on up.id = wp.project_id
      where up.lab_id = v_lab
        and s.profile_id = new.profile_id
        and s.id <> new.id
        and s.status = 'ATIVA'::public.scholarship_status
        and daterange(s.start_date, s.end_date, '[]') && daterange(new.start_date, new.end_date, '[]')
    ) then
      raise exception 'Este laboratório não permite acúmulo de bolsas: o bolsista já tem outra bolsa ativa no mesmo período.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_scholarship_rules() from public, anon, authenticated;

create trigger trg_scholarships_rules
  before insert or update on public.scholarships
  for each row execute function public.enforce_scholarship_rules();

alter table public.scholarships enable row level security;
revoke all on public.scholarships from public, anon;
grant select, insert, update, delete on public.scholarships to authenticated;

create policy scholarships_select on public.scholarships
  for select to authenticated
  using (public.can_view_scholarship(plan_id, profile_id));

create policy scholarships_insert on public.scholarships
  for insert to authenticated
  with check (public.is_project_coordinator(public.scholarship_plan_project(plan_id)));

create policy scholarships_update on public.scholarships
  for update to authenticated
  using (public.is_project_coordinator(public.scholarship_plan_project(plan_id)))
  with check (public.is_project_coordinator(public.scholarship_plan_project(plan_id)));

create policy scholarships_delete on public.scholarships
  for delete to authenticated
  using (public.is_project_coordinator(public.scholarship_plan_project(plan_id)));

-- ============================================================================
-- E3. Valor mensal (só a coordenação)
-- ============================================================================
create table public.scholarship_values (
  scholarship_id uuid primary key references public.scholarships(id) on delete cascade,
  monthly_amount_cents integer not null,
  updated_at timestamptz not null default now(),
  constraint scholarship_values_valor_chk check (monthly_amount_cents between 1 and 10000000)
);

create trigger trg_scholarship_values_updated_at
  before update on public.scholarship_values
  for each row execute function public.set_updated_at();

create or replace function public.audit_scholarship_value()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (table_name, record_id, action, actor_id, old_data, new_data)
  values (
    'scholarship_values',
    coalesce(new.scholarship_id, old.scholarship_id),
    tg_op,
    (select auth.uid()),
    case when tg_op in ('UPDATE', 'DELETE') then jsonb_build_object('monthly_amount_cents', old.monthly_amount_cents) end,
    case when tg_op in ('INSERT', 'UPDATE') then jsonb_build_object('monthly_amount_cents', new.monthly_amount_cents) end
  );
  return coalesce(new, old);
end;
$$;

revoke all on function public.audit_scholarship_value() from public, anon, authenticated;

create trigger trg_audit_scholarship_values
  after insert or update or delete on public.scholarship_values
  for each row execute function public.audit_scholarship_value();

create or replace function public.coordinates_scholarship(p_scholarship uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.scholarships s
    join public.work_plans wp on wp.id = s.plan_id
    where s.id = p_scholarship
      and public.is_project_coordinator(wp.project_id)
  );
$$;

revoke all on function public.coordinates_scholarship(uuid) from public, anon;
grant execute on function public.coordinates_scholarship(uuid) to authenticated;

alter table public.scholarship_values enable row level security;
revoke all on public.scholarship_values from public, anon;
grant select, insert, update, delete on public.scholarship_values to authenticated;

create policy scholarship_values_all on public.scholarship_values
  for all to authenticated
  using (public.coordinates_scholarship(scholarship_id))
  with check (public.coordinates_scholarship(scholarship_id));

-- ============================================================================
-- E5. Meses, total previsto e painel por vencimento
-- ============================================================================
-- Meses de bolsa entre duas datas, contando o mês de início e o de fim (paridade com
-- frontend/src/lib/bolsas.ts).
create or replace function public.scholarship_months(p_start date, p_end date)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_start is null or p_end is null or p_end < p_start then 0
    else (extract(year from p_end)::int * 12 + extract(month from p_end)::int)
       - (extract(year from p_start)::int * 12 + extract(month from p_start)::int) + 1
  end;
$$;

revoke all on function public.scholarship_months(date, date) from public, anon;
grant execute on function public.scholarship_months(date, date) to authenticated;

create or replace function public.lab_scholarships(p_lab uuid)
returns table (
  scholarship_id uuid,
  plan_id uuid,
  plan_title text,
  project_code text,
  profile_id uuid,
  full_name text,
  agency public.scholarship_agency,
  agency_detail text,
  modality public.scholarship_modality,
  start_date date,
  end_date date,
  status public.scholarship_status,
  days_left int,
  months_left int,
  alert_band int,
  monthly_amount_cents int,
  total_amount_cents bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date;
begin
  if not public.is_lab_coordinator(p_lab) then
    raise exception 'Somente a coordenação do laboratório vê o painel de bolsas.' using errcode = '42501';
  end if;

  select (pg_catalog.now() at time zone l.timezone)::date into v_hoje
  from public.laboratories l where l.id = p_lab;

  return query
  select
    s.id,
    s.plan_id,
    wp.title,
    up.code,
    s.profile_id,
    p.full_name,
    s.agency,
    s.agency_detail,
    s.modality,
    s.start_date,
    s.end_date,
    s.status,
    (s.end_date - v_hoje)::int,
    case when s.end_date < v_hoje then 0
         else public.scholarship_months(greatest(s.start_date, v_hoje), s.end_date) end,
    case
      when s.status <> 'ATIVA'::public.scholarship_status or s.end_date < v_hoje then null
      when s.end_date - v_hoje <= 30 then 30
      when s.end_date - v_hoje <= 60 then 60
      when s.end_date - v_hoje <= 90 then 90
    end,
    sv.monthly_amount_cents,
    sv.monthly_amount_cents::bigint * public.scholarship_months(s.start_date, s.end_date)
  from public.scholarships s
  join public.work_plans wp on wp.id = s.plan_id
  join public.umbrella_projects up on up.id = wp.project_id
  join public.profiles p on p.id = s.profile_id
  left join public.scholarship_values sv on sv.scholarship_id = s.id
  where up.lab_id = p_lab
  order by (s.status = 'ATIVA'::public.scholarship_status) desc, s.end_date, p.full_name;
end;
$$;

revoke all on function public.lab_scholarships(uuid) from public, anon;
grant execute on function public.lab_scholarships(uuid) to authenticated;
