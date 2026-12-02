-- Seed determinístico — SOMENTE PARA O SUPABASE LOCAL (supabase db reset).
-- NUNCA aplique este arquivo na nuvem. Senha de todos os usuários: lab-local-123 (apenas local).
-- UUIDs fixos documentados:
-- Usuários (auth.users / public.profiles):
--   00000000-0000-0000-0000-000000000001 -> Coordenador A (Profa. Helena Albuquerque)
--   00000000-0000-0000-0000-000000000002 -> Coordenador B (Prof. Ricardo Tavares)
--   00000000-0000-0000-0000-000000000003 -> Revisor A     (Dr. Marcos Vieira)
--   00000000-0000-0000-0000-000000000004 -> Pesquisador A1 (Ana Clara Ribeiro)
--   00000000-0000-0000-0000-000000000005 -> Pesquisador A2 (Bruno Costa Lima)
-- Laboratórios:
--   10000000-0000-0000-0000-000000000001 -> Laboratório A
--   10000000-0000-0000-0000-000000000002 -> Laboratório B
-- Projetos guarda-chuva:
--   20000000-0000-0000-0000-000000000001 -> Projeto A (PROJ-A)
--   20000000-0000-0000-0000-000000000002 -> Projeto B (PROJ-B)
-- Planos de trabalho (DRAFT):
--   40000000-0000-0000-0000-000000000001 -> Plano de A1
--   40000000-0000-0000-0000-000000000002 -> Plano de A2

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) values
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000001',
    'authenticated',
    'authenticated',
    'coord.a@lab.local',
    extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Profa. Helena Albuquerque"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000002',
    'authenticated',
    'authenticated',
    'coord.b@lab.local',
    extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Prof. Ricardo Tavares"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000003',
    'authenticated',
    'authenticated',
    'revisor.a@lab.local',
    extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dr. Marcos Vieira"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000004',
    'authenticated',
    'authenticated',
    'pesq.a1@lab.local',
    extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Ana Clara Ribeiro"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000005',
    'authenticated',
    'authenticated',
    'pesq.a2@lab.local',
    extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Bruno Costa Lima"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

update public.profiles set academic_level = 'DOUTORADO' where id = '00000000-0000-0000-0000-000000000001';
update public.profiles set academic_level = 'DOUTORADO' where id = '00000000-0000-0000-0000-000000000002';
update public.profiles set academic_level = 'POSDOC'    where id = '00000000-0000-0000-0000-000000000003';
update public.profiles set academic_level = 'IC'        where id = '00000000-0000-0000-0000-000000000004';
update public.profiles set academic_level = 'MESTRADO'  where id = '00000000-0000-0000-0000-000000000005';

insert into public.laboratories (id, name, institution, coordinator_id)
values
  ('10000000-0000-0000-0000-000000000001', 'Laboratório de Sistemas Computacionais A', 'UFPA', '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', 'Laboratório de Bioinformática Aplicada B', 'UFPA', '00000000-0000-0000-0000-000000000002');

insert into public.umbrella_projects (id, lab_id, code, title, active)
values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'PROJ-A', 'Projeto Guarda-Chuva Alfa', true),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'PROJ-B', 'Projeto Guarda-Chuva Beta', true);

insert into public.memberships (id, project_id, user_id, role, status)
values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'REVIEWER', 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'RESEARCHER', 'ACTIVE'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'RESEARCHER', 'ACTIVE');

insert into public.work_plans (
  id,
  project_id,
  researcher_id,
  title,
  status,
  grant_type,
  start_date,
  end_date,
  report_frequency,
  due_weekday,
  due_day_of_month
) values
  (
    '40000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',
    'Plano de Trabalho IC — Análise de Grafos',
    'DRAFT',
    'PIBIC/CNPq',
    '2026-09-01',
    '2027-08-31',
    'BIWEEKLY',
    4,
    null
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000005',
    'Plano de Trabalho Mestrado — Otimização Combinatória',
    'DRAFT',
    'CAPES',
    '2026-09-01',
    '2028-08-31',
    'MONTHLY',
    null,
    10
  );
