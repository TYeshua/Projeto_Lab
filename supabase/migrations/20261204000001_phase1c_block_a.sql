-- Fase 1C — Bloco A:
--  A1. Nível acadêmico no cadastro (handle_new_user) e validação de perfil/Lattes.
--  A3. Convites em escala: auto_approve, max_uses até 500, revoke_invite, approve_pending_members.
--  A4. Gestão de membros só por RPC: approve_membership, reject_membership, set_member_role,
--      remove_member (bloqueia se houver plano ativo e encerra orientações), reactivate_member;
--      política de update direto em memberships removida.
--  A5. leave_project(p_project) e my_memberships() com fuso e orientadores.
--  A7. generate_plan_slots no servidor (paridade com engine/prazos.py), approve_plan sem p_slots
--      (assinatura antiga removida) e preview_plan_slots.
--  A8. review_queue_page paginada e filtrada para escala de 150 bolsistas.
--  A9. laboratories.timezone validado contra pg_timezone_names, plan_today(p_plan),
--      plan_date_at(p_plan, p_ts) e submit_report usando plan_today.

-- ============================================================================
-- A1 & A5. Perfil: academic_level no cadastro e validação de Lattes / nome
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_level text := nullif(btrim(coalesce(new.raw_user_meta_data->>'academic_level', '')), '');
  v_level public.academic_level := null;
begin
  if v_raw_level in ('IC', 'MESTRADO', 'DOUTORADO', 'POSDOC', 'OUTRO') then
    v_level := v_raw_level::public.academic_level;
  end if;

  insert into public.profiles (id, full_name, academic_level)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''), new.email, 'Usuário'),
    v_level
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.enforce_profile_update_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar identificadores do perfil.';
  end if;

  new.full_name := btrim(coalesce(new.full_name, ''));
  if char_length(new.full_name) < 2 then
    raise exception 'Informe seu nome completo (pelo menos 2 caracteres).';
  end if;

  new.lattes_url := nullif(btrim(coalesce(new.lattes_url, '')), '');
  if new.lattes_url is not null
     and new.lattes_url !~ '^https?://lattes\.cnpq\.br/\S+' then
    raise exception 'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_profile_update_rules() from public, anon, authenticated;

create trigger trg_profiles_enforce_update
  before update on public.profiles
  for each row execute function public.enforce_profile_update_rules();

-- ============================================================================
-- A9. Fuso horário do laboratório e helpers de data no fuso do plano
-- ============================================================================
alter table public.laboratories
  add column timezone text not null default 'America/Belem';

create or replace function public.enforce_laboratory_timezone_valid()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.timezone := btrim(coalesce(new.timezone, ''));
  if new.timezone = ''
     or not exists (
       select 1
       from pg_catalog.pg_timezone_names tz
       where tz.name = new.timezone
     ) then
    raise exception 'Fuso horário inválido.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_laboratory_timezone_valid() from public, anon, authenticated;

create trigger trg_laboratories_timezone_valid
  before insert or update on public.laboratories
  for each row execute function public.enforce_laboratory_timezone_valid();

create or replace function public.plan_date_at(p_plan uuid, p_ts timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (p_ts at time zone l.timezone)::date
  from public.work_plans wp
  join public.umbrella_projects up on up.id = wp.project_id
  join public.laboratories l on l.id = up.lab_id
  where wp.id = p_plan;
$$;

create or replace function public.plan_today(p_plan uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select public.plan_date_at(p_plan, pg_catalog.now());
$$;

revoke all on function public.plan_date_at(uuid, timestamptz) from public, anon;
grant execute on function public.plan_date_at(uuid, timestamptz) to authenticated;

revoke all on function public.plan_today(uuid) from public, anon;
grant execute on function public.plan_today(uuid) to authenticated;

-- Atualiza submit_report para usar o fuso do laboratório (plan_today) em vez de current_date.
create or replace function public.submit_report(
  p_slot uuid,
  p_report_id uuid,
  p_did text,
  p_blocked text,
  p_next text,
  p_activities jsonb,
  p_evidences jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_slot public.report_slots;
  v_plan public.work_plans;
  v_did text := btrim(coalesce(p_did, ''));
  v_blocked text := nullif(btrim(coalesce(p_blocked, '')), '');
  v_next text := nullif(btrim(coalesce(p_next, '')), '');
begin
  if v_user is null then
    raise exception 'Entre na sua conta para enviar relatórios.' using errcode = '42501';
  end if;

  select * into v_slot
  from public.report_slots
  where id = p_slot
  for update;

  if not found then
    raise exception 'Prazo de relatório não encontrado.';
  end if;

  select * into v_plan
  from public.work_plans
  where id = v_slot.plan_id;

  if not found or v_plan.researcher_id is distinct from v_user then
    raise exception 'Somente o pesquisador dono do plano pode enviar este relatório.' using errcode = '42501';
  end if;

  if v_plan.status <> 'APPROVED'::public.plan_status then
    raise exception 'Só é possível enviar relatórios para um plano homologado.';
  end if;

  if v_slot.period_start > public.plan_today(v_plan.id) then
    raise exception 'Não é possível enviar relatório de um período que ainda não começou.';
  end if;

  if exists (select 1 from public.periodic_reports where slot_id = p_slot) then
    raise exception 'Já existe um relatório enviado para este prazo.';
  end if;

  if p_report_id is null or exists (select 1 from public.periodic_reports where id = p_report_id) then
    raise exception 'Identificador do relatório inválido ou já utilizado.';
  end if;

  if char_length(v_did) not between 1 and 4000 then
    raise exception 'Preencha "O que fiz" com 1 a 4.000 caracteres.';
  end if;

  if v_blocked is not null and char_length(v_blocked) > 2000 then
    raise exception 'O campo "O que travou" pode ter no máximo 2.000 caracteres.';
  end if;

  if v_next is not null and char_length(v_next) > 2000 then
    raise exception 'O campo "Próximo passo" pode ter no máximo 2.000 caracteres.';
  end if;

  insert into public.periodic_reports (
    id,
    slot_id,
    plan_id,
    researcher_id,
    did_text,
    blocked_text,
    next_text,
    status
  ) values (
    p_report_id,
    v_slot.id,
    v_plan.id,
    v_user,
    v_did,
    v_blocked,
    v_next,
    'SUBMITTED'::public.report_status
  );

  perform public._replace_report_children(
    p_report_id,
    v_plan.id,
    v_slot.id,
    v_plan.require_image,
    p_activities,
    p_evidences
  );

  return p_report_id;
end;
$$;

-- ============================================================================
-- A3. Convites em escala: auto_approve, max_uses até 500, revoke_invite, approve_pending_members
-- ============================================================================
alter table public.invites
  add column auto_approve boolean not null default false;

drop function public.create_invite(uuid, public.member_role, int, int);

create function public.create_invite(
  p_project uuid,
  p_role public.member_role default 'RESEARCHER',
  p_days_valid int default 7,
  p_max_uses int default 20,
  p_auto_approve boolean default false
)
returns public.invites
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  v_code text;
  v_bytes bytea;
  v_invite public.invites;
  i int;
begin
  if (select auth.uid()) is null or not public.is_project_coordinator(p_project) then
    raise exception 'Somente a coordenação do projeto pode gerar convites.' using errcode = '42501';
  end if;
  if p_days_valid is null or p_days_valid not between 1 and 90 then
    raise exception 'A validade do convite deve ser de 1 a 90 dias.';
  end if;
  if p_max_uses is null or p_max_uses not between 1 and 500 then
    raise exception 'O número de usos do convite deve ser de 1 a 500.';
  end if;

  loop
    v_code := '';
    v_bytes := extensions.gen_random_bytes(24);
    i := 0;
    while char_length(v_code) < 12 loop
      if i >= 24 then
        v_bytes := extensions.gen_random_bytes(24);
        i := 0;
      end if;
      if get_byte(v_bytes, i) < 224 then
        v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 56) + 1, 1);
      end if;
      i := i + 1;
    end loop;
    exit when not exists (select 1 from public.invites where code = v_code);
  end loop;

  insert into public.invites (project_id, code, role, expires_at, max_uses, auto_approve, created_by)
  values (
    p_project,
    v_code,
    coalesce(p_role, 'RESEARCHER'::public.member_role),
    pg_catalog.now() + pg_catalog.make_interval(days => p_days_valid),
    p_max_uses,
    coalesce(p_auto_approve, false),
    (select auth.uid())
  )
  returning * into v_invite;

  return v_invite;
end;
$$;

revoke all on function public.create_invite(uuid, public.member_role, int, int, boolean) from public, anon;
grant execute on function public.create_invite(uuid, public.member_role, int, int, boolean) to authenticated;

create or replace function public.accept_invite(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.invites;
  v_membership public.memberships;
  v_project_title text;
  v_lab_name text;
  v_target_status public.membership_status;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para aceitar o convite.' using errcode = '42501';
  end if;

  select * into v_invite
  from public.invites
  where code = btrim(coalesce(p_code, ''))
  for update;

  if not found then
    raise exception 'Convite inválido ou expirado.';
  end if;

  select up.title, l.name into v_project_title, v_lab_name
  from public.umbrella_projects up
  join public.laboratories l on l.id = up.lab_id
  where up.id = v_invite.project_id;

  if public.is_project_coordinator(v_invite.project_id) then
    raise exception 'Você já coordena este projeto.';
  end if;

  select * into v_membership
  from public.memberships
  where project_id = v_invite.project_id and user_id = v_user;

  if found and v_membership.status <> 'REMOVED'::public.membership_status then
    return jsonb_build_object(
      'project_id', v_invite.project_id,
      'project_title', v_project_title,
      'lab_name', v_lab_name,
      'status', v_membership.status,
      'role', v_membership.role
    );
  end if;

  if v_invite.expires_at <= pg_catalog.now() or v_invite.uses >= v_invite.max_uses then
    raise exception 'Convite inválido ou expirado.';
  end if;

  v_target_status := case
    when v_invite.auto_approve then 'ACTIVE'::public.membership_status
    else 'PENDING'::public.membership_status
  end;

  if found then
    update public.memberships
       set status = v_target_status,
           role = v_invite.role,
           invite_id = v_invite.id
     where id = v_membership.id
    returning * into v_membership;
  else
    insert into public.memberships (project_id, user_id, role, status, invite_id)
    values (v_invite.project_id, v_user, v_invite.role, v_target_status, v_invite.id)
    returning * into v_membership;
  end if;

  update public.invites set uses = uses + 1 where id = v_invite.id;

  return jsonb_build_object(
    'project_id', v_invite.project_id,
    'project_title', v_project_title,
    'lab_name', v_lab_name,
    'status', v_membership.status,
    'role', v_membership.role
  );
end;
$$;

create or replace function public.revoke_invite(p_invite uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite public.invites;
begin
  select * into v_invite from public.invites where id = p_invite for update;
  if not found or not public.is_project_coordinator(v_invite.project_id) then
    raise exception 'Somente a coordenação do projeto pode revogar convites.' using errcode = '42501';
  end if;

  update public.invites
     set expires_at = least(expires_at, pg_catalog.now() - interval '1 second')
   where id = p_invite;
end;
$$;

revoke all on function public.revoke_invite(uuid) from public, anon;
grant execute on function public.revoke_invite(uuid) to authenticated;

create or replace function public.approve_pending_members(p_project uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if (select auth.uid()) is null or not public.is_project_coordinator(p_project) then
    raise exception 'Somente a coordenação do projeto pode aprovar pedidos pendentes.' using errcode = '42501';
  end if;

  update public.memberships
     set status = 'ACTIVE'::public.membership_status
   where project_id = p_project
     and status = 'PENDING'::public.membership_status;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.approve_pending_members(uuid) from public, anon;
grant execute on function public.approve_pending_members(uuid) to authenticated;

-- ============================================================================
-- A4 & A5. Gestão de membros só por RPC (sem update direto em memberships)
-- ============================================================================
drop policy memberships_update on public.memberships;
revoke update on public.memberships from anon, authenticated;

create or replace function public.approve_membership(p_membership uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode aprovar membros.' using errcode = '42501';
  end if;
  if v_m.status <> 'PENDING'::public.membership_status then
    raise exception 'Este pedido não está aguardando aprovação.';
  end if;

  update public.memberships
     set status = 'ACTIVE'::public.membership_status
   where id = p_membership;
end;
$$;

create or replace function public.reject_membership(p_membership uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode recusar pedidos.' using errcode = '42501';
  end if;
  if v_m.status <> 'PENDING'::public.membership_status then
    raise exception 'Este pedido não está aguardando aprovação.';
  end if;

  update public.memberships
     set status = 'REMOVED'::public.membership_status
   where id = p_membership;
end;
$$;

create or replace function public.set_member_role(p_membership uuid, p_role public.member_role)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode alterar o papel dos membros.' using errcode = '42501';
  end if;
  if p_role is null then
    raise exception 'Informe um papel válido (RESEARCHER ou REVIEWER).';
  end if;
  if v_m.status = 'REMOVED'::public.membership_status then
    raise exception 'Reative o membro antes de alterar o papel.';
  end if;

  update public.memberships
     set role = p_role
   where id = p_membership;
end;
$$;

create or replace function public.remove_member(p_membership uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
  v_active_plans jsonb;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode remover membros.' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('id', wp.id, 'title', wp.title, 'status', wp.status)
      order by wp.created_at
    ),
    '[]'::jsonb
  )
  into v_active_plans
  from public.work_plans wp
  where wp.project_id = v_m.project_id
    and wp.researcher_id = v_m.user_id
    and wp.status in ('APPROVED'::public.plan_status, 'SUBMITTED'::public.plan_status);

  if jsonb_array_length(v_active_plans) > 0 then
    return jsonb_build_object('ok', false, 'planos_ativos', v_active_plans);
  end if;

  update public.memberships
     set status = 'REMOVED'::public.membership_status
   where id = p_membership;

  delete from public.mentorships
   where project_id = v_m.project_id
     and (mentor_id = v_m.user_id or mentee_id = v_m.user_id);

  return jsonb_build_object('ok', true, 'planos_ativos', '[]'::jsonb);
end;
$$;

create or replace function public.reactivate_member(p_membership uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_m public.memberships;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.is_project_coordinator(v_m.project_id) then
    raise exception 'Somente a coordenação do projeto pode reativar membros.' using errcode = '42501';
  end if;
  if v_m.status <> 'REMOVED'::public.membership_status then
    raise exception 'Este membro já está ativo ou pendente.';
  end if;

  update public.memberships
     set status = 'ACTIVE'::public.membership_status
   where id = p_membership;
end;
$$;

create or replace function public.leave_project(p_project uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_m public.memberships;
begin
  if v_user is null then
    raise exception 'Entre na sua conta para sair do projeto.' using errcode = '42501';
  end if;

  select * into v_m
  from public.memberships
  where project_id = p_project
    and user_id = v_user
    and status <> 'REMOVED'::public.membership_status
  for update;

  if not found then
    raise exception 'Você não possui participação ativa neste projeto.';
  end if;

  if exists (
    select 1
    from public.work_plans wp
    where wp.project_id = p_project
      and wp.researcher_id = v_user
      and wp.status in ('APPROVED'::public.plan_status, 'SUBMITTED'::public.plan_status)
  ) then
    raise exception 'Peça à coordenação para encerrar seu plano antes de sair.';
  end if;

  update public.memberships
     set status = 'REMOVED'::public.membership_status
   where id = v_m.id;

  delete from public.mentorships
   where project_id = p_project
     and (mentor_id = v_user or mentee_id = v_user);
end;
$$;

revoke all on function public.approve_membership(uuid) from public, anon;
grant execute on function public.approve_membership(uuid) to authenticated;

revoke all on function public.reject_membership(uuid) from public, anon;
grant execute on function public.reject_membership(uuid) to authenticated;

revoke all on function public.set_member_role(uuid, public.member_role) from public, anon;
grant execute on function public.set_member_role(uuid, public.member_role) to authenticated;

revoke all on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;

revoke all on function public.reactivate_member(uuid) from public, anon;
grant execute on function public.reactivate_member(uuid) to authenticated;

revoke all on function public.leave_project(uuid) from public, anon;
grant execute on function public.leave_project(uuid) to authenticated;

-- Atualiza my_memberships() para incluir o fuso do laboratório e os nomes dos orientadores no projeto.
drop function public.my_memberships();

create function public.my_memberships()
returns table (
  membership_id uuid,
  project_id uuid,
  project_code text,
  project_title text,
  lab_id uuid,
  lab_name text,
  lab_timezone text,
  role public.member_role,
  status public.membership_status,
  mentor_names text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    up.id,
    up.code,
    up.title,
    l.id,
    l.name,
    l.timezone,
    m.role,
    m.status,
    coalesce(
      (
        select array_agg(p.full_name order by p.full_name)
        from public.mentorships ms
        join public.profiles p on p.id = ms.mentor_id
        where ms.project_id = up.id
          and ms.mentee_id = m.user_id
      ),
      array[]::text[]
    )
  from public.memberships m
  join public.umbrella_projects up on up.id = m.project_id
  join public.laboratories l on l.id = up.lab_id
  where m.user_id = (select auth.uid())
    and m.status <> 'REMOVED'::public.membership_status
  order by l.name, up.code;
$$;

revoke all on function public.my_memberships() from public, anon;
grant execute on function public.my_memberships() to authenticated;

-- ============================================================================
-- A7. Prazos gerados no servidor (paridade exata com engine/engine/prazos.py)
-- ============================================================================
create or replace function public.generate_plan_slots(
  p_start date,
  p_end date,
  p_frequency public.report_frequency,
  p_cut smallint
)
returns table (
  period_start date,
  period_end date,
  due_date date
)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_starts date[] := array[]::date[];
  v_ends date[] := array[]::date[];
  v_dues date[] := array[]::date[];
  v_cursor date;
  v_block_end date;
  v_end_month date;
  v_ps date;
  v_pe date;
  v_cand date;
  v_due date;
  v_len int;
  v_limit int;
  i int;
begin
  if p_start is null or p_end is null then
    raise exception 'Informe as datas de início e término.';
  end if;
  if p_end < p_start then
    raise exception 'A data de fim deve ser maior ou igual à data de início.';
  end if;
  if p_frequency is null then
    raise exception 'Frequência inválida.';
  end if;

  if p_frequency in ('WEEKLY'::public.report_frequency, 'BIWEEKLY'::public.report_frequency) then
    if p_cut is null or p_cut not between 0 and 6 then
      raise exception 'Para frequência WEEKLY ou BIWEEKLY, dia de corte deve estar entre 0 e 6.';
    end if;
  else
    if p_cut is null or p_cut not between 1 and 28 then
      raise exception 'Para frequência MONTHLY, dia de corte deve estar entre 1 e 28.';
    end if;
  end if;

  if p_frequency = 'WEEKLY'::public.report_frequency then
    v_cursor := p_start - (extract(isodow from p_start)::int - 1);
    while v_cursor <= p_end loop
      v_block_end := v_cursor + 6;
      v_ps := greatest(v_cursor, p_start);
      v_pe := least(v_block_end, p_end);
      v_cand := v_cursor + p_cut;
      v_due := case when v_cand < v_ps or v_cand > v_pe then v_pe else v_cand end;
      v_starts := array_append(v_starts, v_ps);
      v_ends := array_append(v_ends, v_pe);
      v_dues := array_append(v_dues, v_due);
      v_cursor := v_cursor + 7;
    end loop;
  elsif p_frequency = 'BIWEEKLY'::public.report_frequency then
    v_cursor := p_start - (extract(isodow from p_start)::int - 1);
    while v_cursor <= p_end loop
      v_block_end := v_cursor + 13;
      v_ps := greatest(v_cursor, p_start);
      v_pe := least(v_block_end, p_end);
      v_cand := v_cursor + 7 + p_cut;
      v_due := case when v_cand < v_ps or v_cand > v_pe then v_pe else v_cand end;
      v_starts := array_append(v_starts, v_ps);
      v_ends := array_append(v_ends, v_pe);
      v_dues := array_append(v_dues, v_due);
      v_cursor := v_cursor + 14;
    end loop;
  else
    v_cursor := date_trunc('month', p_start)::date;
    v_end_month := date_trunc('month', p_end)::date;
    while v_cursor <= v_end_month loop
      v_block_end := (v_cursor + interval '1 month - 1 day')::date;
      v_ps := greatest(v_cursor, p_start);
      v_pe := least(v_block_end, p_end);
      v_cand := v_cursor + (p_cut - 1);
      v_due := case when v_cand < v_ps or v_cand > v_pe then v_pe else v_cand end;
      v_starts := array_append(v_starts, v_ps);
      v_ends := array_append(v_ends, v_pe);
      v_dues := array_append(v_dues, v_due);
      v_cursor := (v_cursor + interval '1 month')::date;
    end loop;
  end if;

  v_len := coalesce(array_length(v_starts, 1), 0);

  -- Fusão de períodos curtos nas pontas (idêntica a _fundir_periodos_curtos em prazos.py)
  if v_len > 1 then
    if p_frequency = 'WEEKLY'::public.report_frequency then
      v_limit := 4;
    elsif p_frequency = 'BIWEEKLY'::public.report_frequency then
      v_limit := 7;
    else
      v_limit := extract(day from (date_trunc('month', v_starts[1]) + interval '1 month - 1 day'))::int / 2;
    end if;

    if ((v_ends[1] - v_starts[1]) + 1) < v_limit then
      v_starts[2] := v_starts[1];
      v_starts := v_starts[2:v_len];
      v_ends := v_ends[2:v_len];
      v_dues := v_dues[2:v_len];
      v_len := v_len - 1;
    end if;
  end if;

  if v_len > 1 then
    if p_frequency = 'WEEKLY'::public.report_frequency then
      v_limit := 4;
    elsif p_frequency = 'BIWEEKLY'::public.report_frequency then
      v_limit := 7;
    else
      v_limit := extract(day from (date_trunc('month', v_starts[v_len]) + interval '1 month - 1 day'))::int / 2;
    end if;

    if ((v_ends[v_len] - v_starts[v_len]) + 1) < v_limit then
      v_ends[v_len - 1] := v_ends[v_len];
      v_starts := v_starts[1:(v_len - 1)];
      v_ends := v_ends[1:(v_len - 1)];
      v_dues := v_dues[1:(v_len - 1)];
      v_len := v_len - 1;
    end if;
  end if;

  for i in 1..v_len loop
    period_start := v_starts[i];
    period_end := v_ends[i];
    due_date := v_dues[i];
    return next;
  end loop;
end;
$$;

revoke all on function public.generate_plan_slots(date, date, public.report_frequency, smallint) from public, anon;
grant execute on function public.generate_plan_slots(date, date, public.report_frequency, smallint) to authenticated;

create or replace function public.preview_plan_slots(
  p_plan uuid,
  p_frequency public.report_frequency,
  p_cut smallint
)
returns table (
  period_start date,
  period_end date,
  due_date date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
begin
  select * into v_plan from public.work_plans where id = p_plan;
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode visualizar a prévia dos prazos.' using errcode = '42501';
  end if;
  if v_plan.start_date is null or v_plan.end_date is null then
    raise exception 'O plano precisa ter datas de início e término.';
  end if;

  return query
  select s.period_start, s.period_end, s.due_date
  from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, p_frequency, p_cut) s;
end;
$$;

revoke all on function public.preview_plan_slots(uuid, public.report_frequency, smallint) from public, anon;
grant execute on function public.preview_plan_slots(uuid, public.report_frequency, smallint) to authenticated;

-- Remove assinatura antiga de approve_plan (com p_slots) e gera os prazos no servidor.
drop function public.approve_plan(uuid, public.report_frequency, smallint, smallint, boolean, jsonb);

create function public.approve_plan(
  p_plan uuid,
  p_frequency public.report_frequency,
  p_due_weekday smallint,
  p_due_day smallint,
  p_require_image boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan public.work_plans;
  v_version int;
  v_cut smallint;
  v_count int;
begin
  select * into v_plan from public.work_plans where id = p_plan for update;
  if not found or not public.can_supervise_plan(p_plan) then
    raise exception 'Somente quem supervisiona o plano pode homologá-lo.' using errcode = '42501';
  end if;
  if v_plan.status <> 'SUBMITTED'::public.plan_status then
    raise exception 'Só é possível homologar um plano enviado para homologação.';
  end if;
  if v_plan.start_date is null or v_plan.end_date is null then
    raise exception 'O plano precisa ter datas de início e término para ser homologado.';
  end if;
  if p_frequency is null then
    raise exception 'Escolha a frequência dos relatórios.';
  end if;
  if p_frequency in ('WEEKLY'::public.report_frequency, 'BIWEEKLY'::public.report_frequency)
     and (p_due_weekday is null or p_due_weekday not between 0 and 6 or p_due_day is not null) then
    raise exception 'Para relatórios semanais ou quinzenais, informe apenas o dia da semana (0 a 6).';
  end if;
  if p_frequency = 'MONTHLY'::public.report_frequency
     and (p_due_day is null or p_due_day not between 1 and 28 or p_due_weekday is not null) then
    raise exception 'Para relatórios mensais, informe apenas o dia do mês (1 a 28).';
  end if;

  v_cut := case
    when p_frequency = 'MONTHLY'::public.report_frequency then p_due_day
    else p_due_weekday
  end;

  update public.work_plans
     set report_frequency = p_frequency,
         due_weekday = p_due_weekday,
         due_day_of_month = p_due_day,
         require_image = coalesce(p_require_image, false),
         status = 'APPROVED'::public.plan_status
   where id = p_plan;

  select coalesce(max(version_number), 0) + 1 into v_version
  from public.plan_versions where plan_id = p_plan;

  insert into public.plan_versions (plan_id, version_number, snapshot, approved_by)
  values (p_plan, v_version, public.build_plan_snapshot(p_plan), (select auth.uid()));

  insert into public.report_slots (plan_id, period_start, period_end, due_date)
  select p_plan, s.period_start, s.period_end, s.due_date
  from public.generate_plan_slots(v_plan.start_date, v_plan.end_date, p_frequency, v_cut) s;

  get diagnostics v_count = row_count;

  return jsonb_build_object('version_number', v_version, 'slots', v_count);
end;
$$;

revoke all on function public.approve_plan(uuid, public.report_frequency, smallint, smallint, boolean) from public, anon;
grant execute on function public.approve_plan(uuid, public.report_frequency, smallint, smallint, boolean) to authenticated;

-- ============================================================================
-- A8. Fila de revisão paginada e filtrada (escala de 150 bolsistas)
-- ============================================================================
create or replace function public.review_queue_page(
  p_project uuid default null,
  p_level public.academic_level default null,
  p_only_late boolean default false,
  p_only_resubmitted boolean default false,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_total int;
  v_items jsonb;
begin
  if v_user is null then
    return jsonb_build_object('total', 0, 'items', '[]'::jsonb);
  end if;

  with base as (
    select
      pr.id,
      pr.slot_id,
      pr.plan_id,
      pr.researcher_id,
      pr.status,
      pr.submitted_at,
      pr.resubmitted_at,
      rs.period_start,
      rs.period_end,
      rs.due_date,
      wp.title as plan_title,
      wp.project_id,
      up.code as project_code,
      up.title as project_title,
      l.id as lab_id,
      l.name as lab_name,
      l.timezone as lab_timezone,
      p.full_name as researcher_name,
      p.academic_level as researcher_level,
      ((pr.submitted_at at time zone l.timezone)::date > rs.due_date) as is_late
    from public.periodic_reports pr
    join public.report_slots rs on rs.id = pr.slot_id
    join public.work_plans wp on wp.id = pr.plan_id
    join public.umbrella_projects up on up.id = wp.project_id
    join public.laboratories l on l.id = up.lab_id
    join public.profiles p on p.id = pr.researcher_id
    where pr.status = 'SUBMITTED'::public.report_status
      and public.can_supervise_plan(pr.plan_id)
      and (p_project is null or wp.project_id = p_project)
      and (p_level is null or p.academic_level = p_level)
      and (not coalesce(p_only_resubmitted, false) or pr.resubmitted_at is not null)
      and (
        not coalesce(p_only_late, false)
        or (pr.submitted_at at time zone l.timezone)::date > rs.due_date
      )
      and (v_search is null or p.full_name ilike ('%' || v_search || '%'))
  ),
  counted as (
    select count(*)::int as total from base
  ),
  paged as (
    select *
    from base
    order by submitted_at asc, id asc
    limit v_limit offset v_offset
  )
  select
    (select total from counted),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', id,
            'slot_id', slot_id,
            'plan_id', plan_id,
            'researcher_id', researcher_id,
            'status', status,
            'submitted_at', submitted_at,
            'resubmitted_at', resubmitted_at,
            'is_late', is_late,
            'slot', jsonb_build_object(
              'period_start', period_start,
              'period_end', period_end,
              'due_date', due_date
            ),
            'plan', jsonb_build_object(
              'title', plan_title,
              'project_id', project_id,
              'project_code', project_code,
              'project_title', project_title,
              'lab_id', lab_id,
              'lab_name', lab_name,
              'lab_timezone', lab_timezone
            ),
            'researcher', jsonb_build_object(
              'full_name', researcher_name,
              'academic_level', researcher_level
            )
          )
          order by submitted_at asc, id asc
        )
        from paged
      ),
      '[]'::jsonb
    )
  into v_total, v_items;

  return jsonb_build_object('total', v_total, 'items', v_items);
end;
$$;

revoke all on function public.review_queue_page(uuid, public.academic_level, boolean, boolean, text, int, int) from public, anon;
grant execute on function public.review_queue_page(uuid, public.academic_level, boolean, boolean, text, int, int) to authenticated;

-- ============================================================================
-- A6. Orientações: lista de orientandos do usuário logado com último plano e prazo da vez
-- ============================================================================
create or replace function public.my_mentees()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'mentorship_id', ms.id,
        'project_id', up.id,
        'project_code', up.code,
        'project_title', up.title,
        'lab_id', l.id,
        'lab_name', l.name,
        'lab_timezone', l.timezone,
        'mentee_id', p.id,
        'mentee_name', p.full_name,
        'mentee_level', p.academic_level,
        'plan', (
          select jsonb_build_object(
            'id', wp.id,
            'title', wp.title,
            'status', wp.status
          )
          from public.work_plans wp
          where wp.project_id = up.id
            and wp.researcher_id = ms.mentee_id
          order by
            case wp.status
              when 'APPROVED'::public.plan_status then 1
              when 'SUBMITTED'::public.plan_status then 2
              when 'NEEDS_REVISION'::public.plan_status then 3
              when 'DRAFT'::public.plan_status then 4
              else 5
            end,
            wp.updated_at desc
          limit 1
        )
      )
      order by l.name, up.code, p.full_name
    ),
    '[]'::jsonb
  )
  from public.mentorships ms
  join public.umbrella_projects up on up.id = ms.project_id
  join public.laboratories l on l.id = up.lab_id
  join public.profiles p on p.id = ms.mentee_id
  where ms.mentor_id = (select auth.uid())
    and (
      public.is_project_coordinator(up.id)
      or public.is_project_member(up.id)
    );
$$;

revoke all on function public.my_mentees() from public, anon;
grant execute on function public.my_mentees() to authenticated;
