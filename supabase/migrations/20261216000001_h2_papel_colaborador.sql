-- Fase 2B — H2: papel de colaborador (sem plano nem relatório periódico).
-- Sozinho nesta migração: um valor novo de enum só pode ser usado depois de confirmado.
alter type public.member_role add value if not exists 'COLLABORATOR';
