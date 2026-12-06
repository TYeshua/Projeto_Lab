// Fica fora de lib/duasEtapas.ts porque vai no pacote da tela de entrada (AuthProvider): o
// resto das regras de 2FA só carrega depois do login.

interface SessaoMinima {
  access_token: string;
  user: { factors?: { status: string }[] | null };
}

/**
 * Fase 2A (A4): a conta tem fator verificado e o token ainda é aal1 (só a senha). É a mesma
 * conta do getAuthenticatorAssuranceLevel do supabase-js, feita de forma síncrona: o token e a
 * lista de fatores já estão na sessão, e a tela não precisa esperar para decidir.
 */
export function sessaoIncompleta(sessao: SessaoMinima | null | undefined): boolean {
  if (!sessao?.user.factors?.some((f) => f.status === 'verified')) return false;
  try {
    const corpo = sessao.access_token.split('.')[1] ?? '';
    const aal = (JSON.parse(atob(corpo.replace(/-/g, '+').replace(/_/g, '/'))) as { aal?: string })
      .aal;
    return aal !== 'aal2';
  } catch {
    return true;
  }
}
