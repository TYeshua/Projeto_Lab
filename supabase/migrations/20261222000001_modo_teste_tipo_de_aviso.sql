-- Modo teste — T1: tipo de aviso do Modo teste (laboratório de teste apagado, prazo vencendo).
-- Numa migração própria porque o valor novo do enum só pode ser usado depois de gravado.
alter type public.notification_kind add value if not exists 'MODO_TESTE';
