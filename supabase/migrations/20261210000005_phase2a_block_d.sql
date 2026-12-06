-- Fase 2A — Bloco D: relatório geral do plano (e do projeto, plano a plano).
--  plan_general_report(p_plan, p_ate): tudo o que a folha de resumo e a linha do tempo precisam,
--  do início da vigência até a data escolhida. Só conteúdo validado entra no consolidado
--  (relatórios pendentes e em ajuste aparecem só na contagem). Cada relatório vem com a versão
--  do plano homologada à época do envio. A bolsa segue a regra de scholarships (bolsista, quem
--  orienta e coordenação); o valor, a de scholarship_values (só a coordenação).
--  Quem pode ver o plano pode gerar; a geração vai para audit_log.

create or replace function public.plan_general_report(p_plan uuid, p_ate date default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_plan public.work_plans;
  v_tz text;
  v_ate date;
  v_coordena boolean;
  v_resultado jsonb;
begin
  if v_user is null or not public.can_view_plan(p_plan) then
    raise exception 'Você não pode ver este plano.' using errcode = '42501';
  end if;

  select * into v_plan from public.work_plans where id = p_plan;
  select l.timezone into v_tz
  from public.umbrella_projects up join public.laboratories l on l.id = up.lab_id
  where up.id = v_plan.project_id;

  v_ate := coalesce(p_ate, (pg_catalog.now() at time zone v_tz)::date);
  if v_plan.start_date is not null and v_ate < v_plan.start_date then
    raise exception 'A data final do relatório não pode ser anterior ao início da vigência.';
  end if;
  v_coordena := public.is_project_coordinator(v_plan.project_id);

  select jsonb_build_object(
    'gerado_em', pg_catalog.now(),
    'ate', v_ate,
    'fuso', v_tz,
    'plano', jsonb_build_object(
      'id', v_plan.id,
      'title', v_plan.title,
      'status', v_plan.status,
      'start_date', v_plan.start_date,
      'end_date', v_plan.end_date,
      'general_objective', v_plan.general_objective,
      'grant_modality', v_plan.grant_modality,
      'report_frequency', v_plan.report_frequency,
      'versao_atual', (select max(pv.version_number) from public.plan_versions pv where pv.plan_id = v_plan.id),
      'projeto', (
        select jsonb_build_object('code', up.code, 'title', up.title, 'lab', l.name)
        from public.umbrella_projects up join public.laboratories l on l.id = up.lab_id
        where up.id = v_plan.project_id
      ),
      'pesquisador', (
        select jsonb_build_object('full_name', p.full_name, 'academic_level', p.academic_level)
        from public.profiles p where p.id = v_plan.researcher_id
      )
    ),
    'orientadores', coalesce((
      select jsonb_agg(p.full_name order by p.full_name)
      from public.mentorships ms join public.profiles p on p.id = ms.mentor_id
      where ms.project_id = v_plan.project_id and ms.mentee_id = v_plan.researcher_id
    ), '[]'::jsonb),
    'contagem', (
      select jsonb_build_object(
        'prazos_vencidos', count(*) filter (where rs.due_date <= v_ate),
        'validados', count(*) filter (where pr.status = 'VALIDATED'::public.report_status
                                         and rs.period_start <= v_ate),
        'pendentes', count(*) filter (where pr.status = 'SUBMITTED'::public.report_status
                                         and rs.period_start <= v_ate),
        'em_ajuste', count(*) filter (where pr.status = 'NEEDS_ADJUSTMENT'::public.report_status
                                         and rs.period_start <= v_ate),
        'sem_envio', count(*) filter (where pr.id is null and rs.due_date <= v_ate)
      )
      from public.report_slots rs
      left join public.periodic_reports pr on pr.slot_id = rs.id
      where rs.plan_id = v_plan.id
    ),
    -- Progresso validado até a data: o maior progresso informado em relatório validado até ela.
    'atividades', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'parent_id', a.parent_id, 'title', a.title, 'level', a.level,
        'start_month', a.start_month, 'end_month', a.end_month,
        'start_date', a.start_date, 'end_date', a.end_date, 'is_milestone', a.is_milestone,
        'position', a.position,
        'progresso_validado', coalesce((
          select max(ra.reported_progress)
          from public.report_activities ra
          join public.periodic_reports pr on pr.id = ra.report_id
          where ra.activity_id = a.id
            and pr.status = 'VALIDATED'::public.report_status
            and exists (
              select 1 from public.report_reviews rr
              where rr.report_id = pr.id
                and rr.action = 'VALIDATE'::public.review_action
                and (rr.created_at at time zone v_tz)::date <= v_ate
            )
        ), 0)
      ) order by a.position, a.id)
      from public.schedule_activities a where a.plan_id = v_plan.id
    ), '[]'::jsonb),
    'bolsa', (
      select jsonb_build_object(
        'agency', s.agency, 'agency_detail', s.agency_detail, 'modality', s.modality,
        'start_date', s.start_date, 'end_date', s.end_date, 'status', s.status,
        'monthly_amount_cents', case when v_coordena then sv.monthly_amount_cents end
      )
      from public.scholarships s
      left join public.scholarship_values sv on sv.scholarship_id = s.id
      where s.plan_id = v_plan.id
        and s.start_date <= v_ate
        -- Mesma regra da RLS de scholarships: a revisão do projeto vê o plano, não a bolsa.
        and public.can_view_scholarship(s.plan_id, s.profile_id)
      order by (s.status = 'ATIVA'::public.scholarship_status) desc, s.end_date desc
      limit 1
    ),
    'silencio_dias', coalesce(v_ate - (
      select max((pr.submitted_at at time zone v_tz)::date)
      from public.periodic_reports pr
      where pr.plan_id = v_plan.id and (pr.submitted_at at time zone v_tz)::date <= v_ate
    ), 0),
    'pct_fora', coalesce((
      select round(100.0 * count(*) filter (where ra.is_out_of_scope) / nullif(count(*), 0), 1)
      from public.report_activities ra
      join public.periodic_reports pr on pr.id = ra.report_id
      where pr.plan_id = v_plan.id and pr.status = 'VALIDATED'::public.report_status
    ), 0),
    'relatorios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pr.id,
        'period_start', rs.period_start,
        'period_end', rs.period_end,
        'submitted_at', pr.submitted_at,
        'did_text', pr.did_text,
        'blocked_text', pr.blocked_text,
        'next_text', pr.next_text,
        'versao', (
          select max(pv.version_number) from public.plan_versions pv
          where pv.plan_id = v_plan.id and pv.approved_at <= pr.submitted_at
        ),
        'atividades', coalesce((
          select jsonb_agg(jsonb_build_object(
            'title', coalesce(sa.title, ra.out_of_scope_title),
            'fora_do_plano', ra.is_out_of_scope,
            'progresso', ra.reported_progress
          ) order by ra.created_at, ra.id)
          from public.report_activities ra
          left join public.schedule_activities sa on sa.id = ra.activity_id
          where ra.report_id = pr.id
        ), '[]'::jsonb),
        'evidencias', coalesce((
          select jsonb_agg(jsonb_build_object(
            'type', e.type, 'storage_path', e.storage_path, 'url', e.url, 'caption', e.caption
          ) order by e.created_at, e.id)
          from public.report_evidences e where e.report_id = pr.id
        ), '[]'::jsonb),
        'revisoes', coalesce((
          select jsonb_agg(jsonb_build_object(
            'action', rr.action, 'comment', rr.comment, 'created_at', rr.created_at,
            'reviewer', p.full_name
          ) order by rr.created_at)
          from public.report_reviews rr join public.profiles p on p.id = rr.reviewer_id
          where rr.report_id = pr.id
        ), '[]'::jsonb)
      ) order by rs.period_start)
      from public.periodic_reports pr
      join public.report_slots rs on rs.id = pr.slot_id
      where pr.plan_id = v_plan.id
        and pr.status = 'VALIDATED'::public.report_status
        and rs.period_start <= v_ate
    ), '[]'::jsonb)
  ) into v_resultado;

  insert into public.audit_log (table_name, record_id, action, actor_id, new_data)
  values ('work_plans', p_plan, 'RELATORIO_GERAL_GERADO', v_user, jsonb_build_object('ate', v_ate));

  return v_resultado;
end;
$$;

revoke all on function public.plan_general_report(uuid, date) from public, anon;
grant execute on function public.plan_general_report(uuid, date) to authenticated;
