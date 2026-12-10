// Fase 2B (H0.3): login com o Google pelo próprio Supabase Auth. Carregado só no clique, para não
// pesar em /entrar. Pede só identidade (openid email profile): a agenda é outra conexão.
import { db } from '../../lib/db';
import { supabaseConfig } from '../../lib/supabase';

/**
 * Leva ao Google e volta para /entrar com a sessão. Devolve uma mensagem quando não dá para
 * seguir (provedor desligado no servidor ou falha de rede); em caso de sucesso, a página sai.
 */
export async function entrarComGoogle(): Promise<string | null> {
  // Sem o provedor ligado, o Supabase mostraria um JSON de erro no lugar da página.
  try {
    const resposta = await fetch(`${supabaseConfig.url ?? ''}/auth/v1/settings`, {
      headers: { apikey: supabaseConfig.anonKey ?? '' },
    });
    const ajustes = (await resposta.json()) as { external?: { google?: boolean } };
    if (!ajustes.external?.google) {
      return 'A entrada com o Google ainda não está ligada neste servidor. Entre com e-mail e senha.';
    }
  } catch {
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  }
  const { error } = await db().auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/entrar`,
      scopes: 'openid email profile',
    },
  });
  return error ? 'Não foi possível abrir o Google. Tente de novo.' : null;
}
