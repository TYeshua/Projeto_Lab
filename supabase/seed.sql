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


-- ============================================================================
-- Fase 2B (H2): uma pessoa em três laboratórios, com papéis diferentes
-- (IDs próprios, fora do mundo dos testes de banco). Senha: lab-local-123.
--  - Lab H2 Um: bolsista, com plano em rascunho;
--  - Lab H2 Dois: colaboradora, sem plano;
--  - Lab H2 Três: coordenadora (a 2FA é pedida no primeiro acesso).
-- ============================================================================
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a9', 'authenticated',
   'authenticated', 'tres.labs@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Marina Três Laboratórios"}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000aa', 'authenticated',
   'authenticated', 'coord.h2.um@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Prof. Coordenação Um"}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000ab', 'authenticated',
   'authenticated', 'coord.h2.dois@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Profa. Coordenação Dois"}'::jsonb, now(), now(), '', '', '', '');

update public.profiles
   set academic_level = 'MESTRADO', terms_version = public.current_terms_version(), terms_accepted_at = now()
 where id in ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000aa',
              '00000000-0000-0000-0000-0000000000ab');

insert into public.laboratories (id, name, institution, coordinator_id) values
  ('10000000-0000-0000-0000-0000000000a1', 'Lab H2 Um', 'UFPA', '00000000-0000-0000-0000-0000000000aa'),
  ('10000000-0000-0000-0000-0000000000a2', 'Lab H2 Dois', 'UFPA', '00000000-0000-0000-0000-0000000000ab'),
  ('10000000-0000-0000-0000-0000000000a3', 'Lab H2 Três', 'UFPA', '00000000-0000-0000-0000-0000000000a9');

insert into public.umbrella_projects (id, lab_id, code, title, active) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 'H2-UM', 'Projeto do Lab Um', true),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2', 'H2-DOIS', 'Projeto do Lab Dois', true),
  ('20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a3', 'H2-TRES', 'Projeto do Lab Três', true);

insert into public.memberships (project_id, user_id, role, status) values
  ('20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a9', 'RESEARCHER', 'ACTIVE'),
  ('20000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a9', 'COLLABORATOR', 'ACTIVE');

insert into public.work_plans (id, project_id, researcher_id, title, status) values
  ('40000000-0000-0000-0000-0000000000a9', '20000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-0000000000a9', 'Plano da Marina no Lab Um', 'DRAFT');

-- ============================================================================
-- Fase 2B (H4): mensagens diretas. Lab H4 com coordenação, uma orientadora (revisora) e dois
-- pesquisadores. Pesquisador com pesquisador fica desligado (padrão). Senha: lab-local-123.
-- ============================================================================
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b0', 'authenticated',
   'authenticated', 'coord.h4@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Prof. Coordenação H4"}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b1', 'authenticated',
   'authenticated', 'orient.h4@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Profa. Orientação H4"}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b2', 'authenticated',
   'authenticated', 'pesq.h4@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Caio Pesquisador H4"}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b3', 'authenticated',
   'authenticated', 'pesq2.h4@lab.local', extensions.crypt('lab-local-123', extensions.gen_salt('bf')),
   now(), '{"provider":"email","providers":["email"]}'::jsonb,
   '{"full_name":"Lia Pesquisadora H4"}'::jsonb, now(), now(), '', '', '', '');

update public.profiles
   set academic_level = 'MESTRADO', terms_version = public.current_terms_version(), terms_accepted_at = now()
 where id in ('00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-0000000000b1',
              '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b3');

insert into public.laboratories (id, name, institution, coordinator_id) values
  ('10000000-0000-0000-0000-0000000000b4', 'Lab H4', 'UFPA', '00000000-0000-0000-0000-0000000000b0');

insert into public.umbrella_projects (id, lab_id, code, title, active) values
  ('20000000-0000-0000-0000-0000000000b4', '10000000-0000-0000-0000-0000000000b4', 'H4', 'Projeto do Lab H4', true);

insert into public.memberships (project_id, user_id, role, status) values
  ('20000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000b1', 'REVIEWER', 'ACTIVE'),
  ('20000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000b2', 'RESEARCHER', 'ACTIVE'),
  ('20000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000b3', 'RESEARCHER', 'ACTIVE');
