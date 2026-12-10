// Fica fora de lib/duasEtapas.ts porque vai no pacote da tela de entrada (AuthProvider): o
// resto das regras de 2FA só carrega depois do login.

interface SessaoMinima {
  access_token: string;
  user: { factors?: { status: string }[] | null };
}

/** Corpo do token (aal e session_id), ou null se não der para ler. */
function corpoDoToken(token: string): { aal?: string; session_id?: string } | null {
  try {
    const corpo = token.split('.')[1] ?? '';
    return JSON.parse(atob(corpo.replace(/-/g, '+').replace(/_/g, '/'))) as {
      aal?: string;
      session_id?: string;
    };
  } catch {
    return null;
  }
}

/** session_id do token (o mesmo que o banco usa para a sessão confiável). */
export function idDaSessao(sessao: SessaoMinima | null | undefined): string | null {
  return (sessao && corpoDoToken(sessao.access_token)?.session_id) || null;
}

/**
 * Fase 2A (A4): a conta tem fator verificado e o token ainda é aal1 (só a senha). É a mesma
 * conta do getAuthenticatorAssuranceLevel do supabase-js, feita de forma síncrona: o token e a
 * lista de fatores já estão na sessão, e a tela não precisa esperar para decidir.
 *
 * Fase 2B (H0): `confiaveis` são as sessões que o banco confirmou como elevadas por um aparelho
 * confiável (trust_session_from_device devolveu true); para session_aal() elas valem aal2.
 */
export function sessaoIncompleta(
  sessao: SessaoMinima | null | undefined,
  confiaveis?: ReadonlySet<string>,
): boolean {
  if (!sessao?.user.factors?.some((f) => f.status === 'verified')) return false;
  const corpo = corpoDoToken(sessao.access_token);
  if (!corpo) return true;
  if (corpo.aal === 'aal2') return false;
  return !(corpo.session_id && confiaveis?.has(corpo.session_id));
}
