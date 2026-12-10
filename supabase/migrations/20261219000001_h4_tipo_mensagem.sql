-- Fase 2B — H4: tipo de aviso "mensagem recebida". Fica numa migração própria porque o valor novo
-- do enum só pode ser usado depois de gravado (a migração seguinte já o usa).
alter type public.notification_kind add value if not exists 'MENSAGEM';
