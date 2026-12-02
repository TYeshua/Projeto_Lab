/** Para onde mandar o usuário depois do login: convite pendente > página pedida > início. */
export function destinoDepoisDoLogin(fromState: unknown, pendingInvite: string | null): string {
  if (pendingInvite) {
    return `/convite/${encodeURIComponent(pendingInvite)}`;
  }
  if (
    fromState &&
    typeof fromState === 'object' &&
    'from' in fromState &&
    typeof (fromState as { from: unknown }).from === 'string'
  ) {
    const from = (fromState as { from: string }).from;
    // Só caminhos internos; evita redirecionar para fora do app.
    if (from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/entrar')) {
      return from;
    }
  }
  return '/';
}
