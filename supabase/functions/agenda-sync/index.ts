// Edge Function agenda-sync (verify_jwt = true: só quem tem um JWT válido do projeto chama — o
// app, a função mcp com o token do assistente, ou o pg_cron com a chave guardada no Vault).
// Usa o service role SÓ para a fila e para o pacote de cada reunião (funções internas).
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { chaveDoAmbiente } from '../_shared/cofre.ts';
import { criarTratador, type ItemDaFila, type Pacote } from './tratador.ts';

function exigir(nome: string): string {
  const v = Deno.env.get(nome);
  if (!v) throw new Error(`Secret ${nome} não configurado.`);
  return v;
}

const banco = createClient(exigir('SUPABASE_URL'), exigir('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

Deno.serve(
  criarTratador({
    async reservar(limite) {
      const { data, error } = await banco.rpc('agenda_sync_claim', { p_limit: limite });
      if (error) throw error;
      return (data as ItemDaFila[] | null) ?? [];
    },
    async pacote(eventId) {
      const { data, error } = await banco.rpc('_agenda_sync_payload', { p_event: eventId });
      if (error) throw error;
      return (data as Pacote | null) ?? null;
    },
    async conexao(userId) {
      const { data } = await banco.from('external_connections')
        .select('token_ciphertext, token_iv, status')
        .eq('user_id', userId).eq('provider', 'GOOGLE').maybeSingle();
      return data?.status === 'ATIVA' && data.token_ciphertext && data.token_iv
        ? { ciphertext: data.token_ciphertext, iv: data.token_iv }
        : null;
    },
    async registrar(itemId, r) {
      const { error } = await banco.rpc('_agenda_sync_result', {
        p_outbox: itemId,
        p_ok: r.ok,
        p_error: r.erro ?? null,
        p_external_id: r.externalId ?? null,
        p_etag: r.etag ?? null,
        p_meeting_url: r.meetingUrl ?? null,
        p_reconectar: r.reconectar ?? false,
        p_sem_conexao: r.semConexao ?? false,
      });
      if (error) throw error;
    },
    chave: await chaveDoAmbiente(),
    google: { clientId: exigir('GOOGLE_CLIENT_ID'), clientSecret: exigir('GOOGLE_CLIENT_SECRET') },
    appUrl: exigir('APP_URL'),
    fetch,
  }),
);
