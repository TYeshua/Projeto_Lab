/** Mensagens do Supabase Auth em português simples. */
export function traduzirErroAuth(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed'))
    return 'Confirme seu e-mail antes de entrar. Procure a mensagem na sua caixa de entrada.';
  if (m.includes('user already registered'))
    return 'Já existe uma conta com este e-mail. Tente entrar.';
  if (m.includes('password should be at least'))
    return 'A senha precisa ter pelo menos 8 caracteres.';
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  // Mensagem desconhecida: nunca mostra o texto técnico (em inglês) do Supabase.
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}
