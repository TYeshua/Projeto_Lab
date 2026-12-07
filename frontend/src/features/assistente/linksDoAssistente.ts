// Fase 2A (IA-3b): "Perguntar à IA" — o app não chama modelo nenhum (custo zero). Ele abre o
// Claude ou o ChatGPT da própria pessoa com a pergunta pronta; o conector lab-manager responde.

export type Plataforma = 'claude' | 'chatgpt';

export const SUGESTOES = [
  'Quais pendências tenho esta semana?',
  'Faça um relatório das reuniões de hoje.',
  'O que há na minha agenda nos próximos 7 dias?',
  'Tenho avisos ou notificações sem ler?',
];

/** A pergunta vai com um prefixo que leva o assistente a usar o conector certo. */
export function perguntaParaOAssistente(texto: string): string {
  return `Usando o conector lab-manager: ${texto.trim()}`;
}

/** Endereço que abre uma conversa nova já com a pergunta. */
export function linkDoAssistente(plataforma: Plataforma, texto: string): string {
  const q = encodeURIComponent(perguntaParaOAssistente(texto));
  return plataforma === 'claude' ? `https://claude.ai/new?q=${q}` : `https://chatgpt.com/?q=${q}`;
}
