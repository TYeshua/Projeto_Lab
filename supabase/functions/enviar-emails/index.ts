// Edge Function enviar-emails (verify_jwt = true: chamada pelo pg_cron e pelo pg_net com a chave
// guardada no Vault). Usa o service role SÓ para a fila de e-mails (funções internas email_*).
// Fase 2B, H5: a quarta função autorizada a usar a chave de serviço, como o agenda-sync.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { criarTratador, type ItemDaFila } from './tratador.ts';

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
    async montarResumos() {
      const { data, error } = await banco.rpc('email_build_digests', {});
      if (error) throw error;
      return (data as number | null) ?? 0;
    },
    async reservar(limite) {
      const { data, error } = await banco.rpc('email_claim', { p_limit: limite });
      if (error) throw error;
      return (data as ItemDaFila[] | null) ?? [];
    },
    async registrar(id, ok, erro) {
      const { error } = await banco.rpc('email_result', {
        p_id: id,
        p_ok: ok,
        p_error: erro ?? null,
      });
      if (error) throw error;
    },
    brevo: { chave: exigir('BREVO_API_KEY'), remetente: exigir('EMAIL_REMETENTE') },
    appUrl: exigir('APP_URL'),
    fetch,
    // Fase 2B (H6): o logo do laboratório no e-mail, com link assinado por 30 dias.
    async linkDoLogo(caminho) {
      const { data, error } = await banco.storage
        .from('laboratorios')
        .createSignedUrl(caminho, 60 * 60 * 24 * 30);
      return error ? null : data.signedUrl;
    },
  }),
);
