-- Fase 2A — O bolsista pede o registro do próprio avanço anterior (pedido do responsável,
-- 07/12/2026). Ele informa o que já fez em cada atividade, com a justificativa, e o pedido vai
-- para a homologação de quem supervisiona o plano (orientação designada ou coordenação/vice;
-- nunca ele mesmo). Aprovado, vira o avanço declarado na adesão (activity_baselines, que conta no
-- progresso com selo próprio); recusado, nada muda. Os dois lados recebem aviso no sininho.

alter type public.notification_kind add value if not exists 'AVANCO_PEDIDO';
alter type public.notification_kind add value if not exists 'AVANCO_DECIDIDO';

create table public.baseline_requests (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.work_plans(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  items jsonb not null,
  note text not null constraint baseline_requests_note_chk check (char_length(btrim(note)) between 10 and 2000),
  status text not null default 'PENDENTE'
    constraint baseline_requests_status_chk check (status in ('PENDENTE', 'APROVADO', 'RECUSADO', 'SUBSTITUIDO')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  decision_note text constraint baseline_requests_decision_chk check (decision_note is null or char_length(decision_note) <= 1000)
);
create index idx_baseline_requests_plan on public.baseline_requests (plan_id, created_at desc);
alter table public.baseline_requests enable row level security;
revoke all on public.baseline_requests from public, anon, authenticated;
grant select on public.baseline_requests to authenticated;
create policy baseline_requests_select on public.baseline_requests
  for select to authenticated using (public.can_view_plan(plan_id));

-- Confere a lista [{atividade, avanco}] contra o cronograma do plano (só atividades sem filhas).
create or replace function public._validar_avancos(p_plan uuid, p_avancos jsonb)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_avanco integer;
begin
  if jsonb_typeof(p_avancos) <> 'array' or jsonb_array_length(p_avancos) not between 1 and 300 then
    raise exception 'Informe o avanço de pelo menos uma atividade.';
  end if;
  for v_item in select * from jsonb_array_elements(p_avancos) loop
    v_avanco := (v_item ->> 'avanco')::integer;
    if v_avanco is null or v_avanco not between 0 and 100 then
      raise exception 'O avanço de cada atividade vai de 0 a 100%%.';
    end if;
    if not exists (
      select 1 from public.schedule_activities sa
      where sa.id = (v_item ->> 'atividade')::uuid and sa.plan_id = p_plan
        and not exists (select 1 from public.schedule_activities f where f.parent_id = sa.id)
    ) then
      raise exception 'Atividade não encontrada no cronograma deste plano (as etapas com subatividades somam as filhas).';
    end if;
  end loop;
end;
$$;

revoke all on function public._validar_avancos(uuid, jsonb) from public, anon, authenticated;

-- O bolsista (ou co-responsável) pede. Um pedido pendente por plano: o novo substitui o anterior.
create or replace function public.request_activity_baselines(p_plan uuid, p_avancos jsonb, p_justificativa text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_plan public.work_plans;
  v_lab uuid;
  v_nome text;
  v_sup uuid;
begin
  select * into v_plan from public.work_plans where id = p_plan;
  if not found or v_user is null
     or not exists (select 1 from public._plan_assignees(p_plan) a where a = v_user) then
    raise exception 'Só o bolsista do plano pede o registro do próprio avanço.' using errcode = '42501';
  end if;
  if v_plan.status not in ('APPROVED'::public.plan_status, 'SUSPENDED'::public.plan_status) then
    raise exception 'O plano precisa estar homologado para pedir o registro do avanço.';
  end if;
  if char_length(btrim(coalesce(p_justificativa, ''))) not between 10 and 2000 then
    raise exception 'Conte o que já foi feito em pelo menos 10 caracteres.';
  end if;
  perform public._validar_avancos(p_plan, p_avancos);

  update public.baseline_requests set status = 'SUBSTITUIDO', decided_at = now()
   where plan_id = p_plan and status = 'PENDENTE';
  insert into public.baseline_requests (plan_id, requested_by, items, note)
  values (p_plan, v_user, p_avancos, btrim(p_justificativa))
  returning id into v_id;

  select up.lab_id into v_lab from public.umbrella_projects up where up.id = v_plan.project_id;
  select p.full_name into v_nome from public.profiles p where p.id = v_user;
  for v_sup in select s from public._plan_supervisors(p_plan) s loop
    perform public._notify(v_sup, v_lab, 'AVANCO_PEDIDO', 'work_plans', p_plan,
      format('%s pediu para registrar o avanço já feito', coalesce(v_nome, 'O bolsista')),
      'Plano: ' || coalesce(nullif(btrim(v_plan.title), ''), 'sem título') || '. Abra o plano para homologar ou recusar.',
      'avanco-pedido:' || v_id);
  end loop;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', p_plan, 'AVANCO_PEDIDO', v_user,
          jsonb_build_object('pedido', v_id, 'avancos', p_avancos));
  return v_id;
end;
$$;

-- Quem supervisiona decide. Aprovar grava os valores em activity_baselines.
create or replace function public.decide_baseline_request(p_request uuid, p_aprovar boolean, p_nota text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_r public.baseline_requests;
  v_item jsonb;
  v_avanco integer;
  v_lab uuid;
  v_titulo text;
begin
  select * into v_r from public.baseline_requests where id = p_request for update;
  if not found or not public._can_adjust_ongoing_plan(v_r.plan_id) then
    raise exception 'Só a orientação ou a coordenação do plano homologa o avanço (nunca o próprio bolsista).'
      using errcode = '42501';
  end if;
  if v_r.status <> 'PENDENTE' then
    raise exception 'Este pedido já foi decidido.';
  end if;
  if not p_aprovar and char_length(btrim(coalesce(p_nota, ''))) < 10 then
    raise exception 'Para recusar, explique o motivo ao bolsista (pelo menos 10 caracteres).';
  end if;

  if p_aprovar then
    perform public._validar_avancos(v_r.plan_id, v_r.items);
    for v_item in select * from jsonb_array_elements(v_r.items) loop
      v_avanco := (v_item ->> 'avanco')::integer;
      if v_avanco = 0 then
        delete from public.activity_baselines where activity_id = (v_item ->> 'atividade')::uuid;
      else
        insert into public.activity_baselines (activity_id, plan_id, progress, note, set_by)
        values ((v_item ->> 'atividade')::uuid, v_r.plan_id, v_avanco, v_r.note, (select auth.uid()))
        on conflict (activity_id) do update
          set progress = excluded.progress, note = excluded.note,
              set_by = excluded.set_by, set_at = now();
      end if;
    end loop;
  end if;

  update public.baseline_requests
     set status = case when p_aprovar then 'APROVADO' else 'RECUSADO' end,
         decided_by = (select auth.uid()), decided_at = now(),
         decision_note = nullif(btrim(coalesce(p_nota, '')), '')
   where id = p_request;

  select up.lab_id, wp.title into v_lab, v_titulo
    from public.work_plans wp join public.umbrella_projects up on up.id = wp.project_id
   where wp.id = v_r.plan_id;
  perform public._notify(v_r.requested_by, v_lab, 'AVANCO_DECIDIDO', 'work_plans', v_r.plan_id,
    case when p_aprovar then 'Seu avanço anterior foi homologado'
         else 'Seu pedido de avanço anterior foi recusado' end,
    case when p_aprovar then 'Plano: ' || coalesce(nullif(btrim(v_titulo), ''), 'sem título') || '.'
         else 'Motivo: ' || btrim(p_nota) end,
    'avanco-decidido:' || p_request);

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', v_r.plan_id, case when p_aprovar then 'AVANCO_HOMOLOGADO' else 'AVANCO_RECUSADO' end,
          (select auth.uid()), jsonb_build_object('pedido', p_request, 'nota', p_nota));
end;
$$;

revoke all on function public.request_activity_baselines(uuid, jsonb, text) from public, anon;
revoke all on function public.decide_baseline_request(uuid, boolean, text) from public, anon;
grant execute on function public.request_activity_baselines(uuid, jsonb, text) to authenticated;
grant execute on function public.decide_baseline_request(uuid, boolean, text) to authenticated;

-- Para a tela mostrar o botão do bolsista.
create or replace function public.can_request_baseline(p_plan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public._plan_assignees(p_plan) a where a = (select auth.uid()))
    and exists (
      select 1 from public.work_plans wp
      where wp.id = p_plan and wp.status in ('APPROVED'::public.plan_status, 'SUSPENDED'::public.plan_status)
    );
$$;

revoke all on function public.can_request_baseline(uuid) from public, anon;
grant execute on function public.can_request_baseline(uuid) to authenticated;
