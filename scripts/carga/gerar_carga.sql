-- Fase 1C — Bloco C3: Gerador de carga sintética (SOMENTE BANCO LOCAL — NUNCA NA NUVEM).
-- Cria:
--   - 10 laboratórios (Lab 1 com 40 bolsistas; Labs 2..10 distribuem os outros 110 -> 150 bolsistas)
--   - 3 projetos guarda-chuva por laboratório (30 projetos)
--   - revisores, orientadores e bolsistas de todos os 5 níveis acadêmicos
--   - 150 planos homologados com 4 atividades e 26 prazos semanais cada (3.900 prazos)
--   - relatórios nas proporções reais (80% VALIDATED, 10% NEEDS_ADJUSTMENT, 10% SUBMITTED),
--     atividades de relatório, evidências (apenas linhas no banco) e revisões.
--
-- UUIDs determinísticos usados por supabase/tests/perf/001_carga.test.sql:
--   Coord Lab 1 (40 bolsistas): 99000000-0000-0000-0000-000000000001
--   Admin da plataforma:        99000000-0000-0000-0000-000000000099
--   Lab 1:                      99100000-0000-0000-0000-000000000001
--   Primeiro plano do Lab 1:    99300000-0000-0000-0000-000000000001

do $$
declare
  v_admin_id uuid := '99000000-0000-0000-0000-000000000099';
  v_lab int;
  v_proj int;
  v_res_global int := 0;
  v_res_in_lab int;
  v_res_count int;
  v_coord_id uuid;
  v_rev_id uuid;
  v_mentor_id uuid;
  v_lab_id uuid;
  v_proj_ids uuid[];
  v_proj_id uuid;
  v_user_id uuid;
  v_plan_id uuid;
  v_level text;
  v_levels text[] := array['IC', 'MESTRADO', 'DOUTORADO', 'POSDOC', 'OUTRO'];
  v_act_ids uuid[];
  v_slot_id uuid;
  v_rep_id uuid;
  v_w int;
  v_mod int;
  v_status public.report_status;
  v_submitted timestamptz;
  v_base_start date := current_date - 140; -- ~20 semanas no passado + 6 futuras = 26 slots
begin
  -- Admin da plataforma
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (
    v_admin_id,
    'admin.carga@lab.local',
    jsonb_build_object('full_name', 'Admin Carga', 'academic_level', 'OUTRO', 'terms_version', '2027-01'),
    'authenticated',
    'authenticated'
  ) on conflict (id) do nothing;

  insert into public.platform_admins (user_id) values (v_admin_id)
  on conflict (user_id) do nothing;

  for v_lab in 1..10 loop
    v_coord_id  := ('99000000-0000-0000-0000-' || lpad(v_lab::text, 12, '0'))::uuid;
    v_rev_id    := ('99000000-0000-0000-0001-' || lpad(v_lab::text, 12, '0'))::uuid;
    v_mentor_id := ('99000000-0000-0000-0002-' || lpad(v_lab::text, 12, '0'))::uuid;
    v_lab_id    := ('99100000-0000-0000-0000-' || lpad(v_lab::text, 12, '0'))::uuid;

    insert into auth.users (id, email, raw_user_meta_data, aud, role) values
      (v_coord_id, format('coord.carga.%s@lab.local', v_lab),
       jsonb_build_object('full_name', format('Coord Carga %s', v_lab), 'academic_level', 'POSDOC', 'terms_version', '2027-01'),
       'authenticated', 'authenticated'),
      (v_rev_id, format('rev.carga.%s@lab.local', v_lab),
       jsonb_build_object('full_name', format('Revisor Carga %s', v_lab), 'academic_level', 'DOUTORADO', 'terms_version', '2027-01'),
       'authenticated', 'authenticated'),
      (v_mentor_id, format('mentor.carga.%s@lab.local', v_lab),
       jsonb_build_object('full_name', format('Orientador Carga %s', v_lab), 'academic_level', 'POSDOC', 'terms_version', '2027-01'),
       'authenticated', 'authenticated')
    on conflict (id) do nothing;

    insert into public.laboratories (id, name, institution, coordinator_id, timezone)
    values (v_lab_id, format('Lab Carga %s', v_lab), 'UFPA', v_coord_id, 'America/Belem')
    on conflict (id) do nothing;

    v_proj_ids := array[]::uuid[];
    for v_proj in 1..3 loop
      v_proj_id := ('99200000-0000-0000-' || lpad(v_lab::text, 4, '0') || '-' || lpad(v_proj::text, 12, '0'))::uuid;
      v_proj_ids := array_append(v_proj_ids, v_proj_id);

      insert into public.umbrella_projects (id, lab_id, code, title)
      values (v_proj_id, v_lab_id, format('CG-%s-%s', v_lab, v_proj), format('Projeto Carga L%s P%s', v_lab, v_proj))
      on conflict (id) do nothing;

      insert into public.memberships (project_id, user_id, role, status) values
        (v_proj_id, v_rev_id, 'REVIEWER', 'ACTIVE'),
        (v_proj_id, v_mentor_id, 'RESEARCHER', 'ACTIVE')
      on conflict do nothing;
    end loop;

    -- Lab 1 recebe 40 bolsistas; Labs 2..3 recebem 13; Labs 4..10 recebem 12 -> total exato = 150
    v_res_count := case
      when v_lab = 1 then 40
      when v_lab in (2, 3) then 13
      else 12
    end;

    for v_res_in_lab in 1..v_res_count loop
      v_res_global := v_res_global + 1;
      v_user_id := ('99000000-0000-0000-0003-' || lpad(v_res_global::text, 12, '0'))::uuid;
      v_plan_id := ('99300000-0000-0000-0000-' || lpad(v_res_global::text, 12, '0'))::uuid;
      v_proj_id := v_proj_ids[((v_res_in_lab - 1) % 3) + 1];
      v_level := v_levels[((v_res_global - 1) % 5) + 1];

      insert into auth.users (id, email, raw_user_meta_data, aud, role)
      values (
        v_user_id,
        format('bolsista.carga.%s@lab.local', v_res_global),
        jsonb_build_object('full_name', format('Bolsista Carga %s', v_res_global), 'academic_level', v_level, 'terms_version', '2027-01'),
        'authenticated',
        'authenticated'
      ) on conflict (id) do nothing;

      insert into public.memberships (project_id, user_id, role, status)
      values (v_proj_id, v_user_id, 'RESEARCHER', 'ACTIVE')
      on conflict do nothing;

      if v_res_in_lab <= 10 then
        insert into public.mentorships (project_id, mentor_id, mentee_id, created_by)
        values (v_proj_id, v_mentor_id, v_user_id, v_coord_id)
        on conflict do nothing;
      end if;

      insert into public.work_plans (
        id, project_id, researcher_id, title, status,
        start_date, end_date, report_frequency, due_weekday, require_image, editor_last_tab
      ) values (
        v_plan_id, v_proj_id, v_user_id, format('Plano Carga #%s', v_res_global), 'APPROVED',
        v_base_start, v_base_start + 181, 'WEEKLY', 4, false, 6
      ) on conflict (id) do nothing;

      -- 4 atividades no cronograma por plano
      v_act_ids := array[
        ('99400000-0000-0001-0001-' || lpad(v_res_global::text, 12, '0'))::uuid,
        ('99400000-0000-0001-0002-' || lpad(v_res_global::text, 12, '0'))::uuid,
        ('99400000-0000-0001-0003-' || lpad(v_res_global::text, 12, '0'))::uuid,
        ('99400000-0000-0001-0004-' || lpad(v_res_global::text, 12, '0'))::uuid
      ];

      insert into public.schedule_activities (id, plan_id, title, category, start_month, end_month, position) values
        (v_act_ids[1], v_plan_id, 'Revisão bibliográfica', 'METHODOLOGY', 1, 2, 1),
        (v_act_ids[2], v_plan_id, 'Coleta experimental', 'METHODOLOGY', 2, 4, 2),
        (v_act_ids[3], v_plan_id, 'Análise de dados', 'METHODOLOGY', 3, 5, 3),
        (v_act_ids[4], v_plan_id, 'Redação de artigo', 'PUBLICATION', 5, 6, 4)
      on conflict (id) do nothing;

      -- 26 prazos semanais por plano (semanas 1..20 no passado têm relatório; 21..26 futuras)
      for v_w in 0..25 loop
        v_slot_id := ('99500000-' || lpad((v_w + 1)::text, 4, '0') || '-0000-0000-' || lpad(v_res_global::text, 12, '0'))::uuid;
        insert into public.report_slots (id, plan_id, period_start, period_end, due_date)
        values (
          v_slot_id,
          v_plan_id,
          v_base_start + (v_w * 7),
          v_base_start + (v_w * 7) + 6,
          v_base_start + (v_w * 7) + 4
        ) on conflict (id) do nothing;

        if v_w < 20 then
          v_rep_id := ('99600000-' || lpad((v_w + 1)::text, 4, '0') || '-0000-0000-' || lpad(v_res_global::text, 12, '0'))::uuid;
          v_mod := (v_res_global + v_w) % 10;
          -- 80% VALIDATED (0..7), 10% NEEDS_ADJUSTMENT (8), 10% SUBMITTED (9)
          v_status := case
            when v_mod < 8 then 'VALIDATED'::public.report_status
            when v_mod = 8 then 'NEEDS_ADJUSTMENT'::public.report_status
            else 'SUBMITTED'::public.report_status
          end;
          v_submitted := ((v_base_start + (v_w * 7) + 4)::timestamp + interval '15 hours') at time zone 'America/Belem';

          insert into public.periodic_reports (
            id, slot_id, plan_id, researcher_id, did_text, status, submitted_at, compose_seconds
          ) values (
            v_rep_id, v_slot_id, v_plan_id, v_user_id,
            format('Relatório semanal %s do pesquisador %s.', v_w + 1, v_res_global),
            'SUBMITTED'::public.report_status,
            v_submitted,
            90 + ((v_res_global + v_w * 7) % 150)
          ) on conflict (id) do nothing;

          insert into public.report_activities (report_id, activity_id, is_out_of_scope, reported_progress)
          values (
            v_rep_id,
            v_act_ids[(v_w % 4) + 1],
            false,
            least(100, ((v_w + 1) * 10))::smallint
          );

          insert into public.report_evidences (report_id, type, storage_path, caption, mime_type)
          values (
            v_rep_id,
            'IMAGE',
            v_plan_id::text || '/' || v_slot_id::text || '/foto.webp',
            'Evidência sintética',
            'image/webp'
          );

          if v_status = 'VALIDATED'::public.report_status then
            insert into public.report_reviews (report_id, reviewer_id, action, comment, created_at)
            values (v_rep_id, v_rev_id, 'VALIDATE', null, v_submitted + interval '18 hours');
          elsif v_status = 'NEEDS_ADJUSTMENT'::public.report_status then
            insert into public.report_reviews (report_id, reviewer_id, action, comment, created_at)
            values (v_rep_id, v_rev_id, 'REQUEST_ADJUSTMENT', 'Detalhar resultado da etapa.', v_submitted + interval '24 hours');
          end if;
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;

analyze;
