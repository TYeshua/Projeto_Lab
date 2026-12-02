-- Remove do projeto Supabase NA NUVEM os dados fictícios do seed que foram aplicados por engano
-- com `supabase db reset --remote` na Fase 0. Apaga SOMENTE os UUIDs fixos do seed.
-- Como usar: revise, cole no SQL Editor do painel do Supabase e execute. Não roda sozinho.
begin;

delete from public.work_plans
 where id in ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002',
              '40000000-0000-0000-0000-000000000003');

delete from public.memberships
 where id in ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002',
              '30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004');

delete from public.umbrella_projects
 where id in ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');

delete from public.laboratories
 where id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002');

-- Os perfis (public.profiles) somem junto, por on delete cascade.
delete from auth.users
 where id in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002',
              '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004',
              '00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000006')
   and email like '%@lab.local';

-- Confira o resultado antes de confirmar:
select count(*) as usuarios_seed_restantes from auth.users where email like '%@lab.local';

commit;
