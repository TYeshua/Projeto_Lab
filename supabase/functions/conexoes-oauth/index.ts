// Edge Function conexoes-oauth (verify_jwt = false: a rota de retorno do Google não traz o JWT do
// app; iniciar e desconectar validam o JWT por dentro). Usa o service role SÓ para gravar e apagar
// a conexão da própria pessoa em external_connections (sem grants para o app).
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { chaveDoAmbiente } from '../_shared/cofre.ts';
import { ESCOPO_PADRAO } from '../_shared/google.ts';
import type { DetalhesDoConvite } from '../_shared/convite.ts';
import { criarTratador } from './tratador.ts';

function exigir(nome: string): string {
  const v = Deno.env.get(nome);
  if (!v) throw new Error(`Secret ${nome} não configurado.`);
  return v;
}

const url = exigir('SUPABASE_URL');
const banco = createClient(url, exigir('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

Deno.serve(
  criarTratador({
    async usuario(req) {
      const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!jwt) return null;
      const { data } = await banco.auth.getUser(jwt);
      return data.user?.id ?? null;
    },
    chave: await chaveDoAmbiente(),
    google: {
      clientId: exigir('GOOGLE_CLIENT_ID'),
      clientSecret: exigir('GOOGLE_CLIENT_SECRET'),
      escopo: Deno.env.get('GOOGLE_ESCOPO_AGENDA') || ESCOPO_PADRAO,
    },
    redirectUri: `${url.replace(/\/$/, '')}/functions/v1/conexoes-oauth/retorno`,
    appUrl: exigir('APP_URL'),
    fetch,
    async salvar(c) {
      const { error } = await banco.from('external_connections').upsert({
        user_id: c.userId,
        provider: 'GOOGLE',
        account_email: c.email,
        scopes: c.escopos,
        token_ciphertext: c.token.ciphertext,
        token_iv: c.token.iv,
        status: 'ATIVA',
        last_error: null,
      }, { onConflict: 'user_id,provider' });
      if (error) throw error;
      await banco.from('audit_log').insert({
        table_name: 'external_connections',
        record_id: c.userId,
        action: 'CONEXAO_LIGADA',
        actor_id: c.userId,
        new_data: { provider: 'GOOGLE', escopos: c.escopos },
      });
    },
    async tokenAtual(userId) {
      const { data } = await banco.from('external_connections')
        .select('token_ciphertext, token_iv')
        .eq('user_id', userId).eq('provider', 'GOOGLE').maybeSingle();
      return data?.token_ciphertext && data.token_iv
        ? { ciphertext: data.token_ciphertext, iv: data.token_iv }
        : null;
    },
    async escopos(userId) {
      const { data } = await banco.from('external_connections')
        .select('scopes, status')
        .eq('user_id', userId).eq('provider', 'GOOGLE').maybeSingle();
      return data?.status === 'ATIVA' ? (data.scopes as string[] | null) ?? [] : [];
    },
    async prepararConvite(req, code, quantidade) {
      // Com o token DA PRÓPRIA PESSOA: a RPC confere se ela gerencia os convites (aal2).
      const doUsuario = createClient(url, exigir('SUPABASE_ANON_KEY'), {
        auth: { persistSession: false },
        global: { headers: { authorization: req.headers.get('authorization') ?? '' } },
      });
      const { data, error } = await doUsuario.rpc('prepare_invite_email', {
        p_code: code,
        p_quantidade: quantidade,
      });
      if (error) throw new Error(error.message);
      return data as DetalhesDoConvite;
    },
    async desligar(userId) {
      const { error } = await banco.from('external_connections')
        .update({ status: 'REVOGADA', token_ciphertext: null, token_iv: null })
        .eq('user_id', userId).eq('provider', 'GOOGLE');
      if (error) throw error;
      await banco.from('audit_log').insert({
        table_name: 'external_connections',
        record_id: userId,
        action: 'CONEXAO_DESLIGADA',
        actor_id: userId,
        new_data: { provider: 'GOOGLE' },
      });
    },
    agora: () => Date.now(),
  }),
);
