// Fase 2A (IA-2): regras puras do conector de assistentes de IA (servidor MCP do lab-manager).
import type { SituacaoDuasEtapas } from './duasEtapas';
import { supabaseConfig } from './supabase';

/** Endereço do conector MCP, para colar no Claude ou no ChatGPT. */
export function enderecoDoConector(base = supabaseConfig.url ?? ''): string {
  return `${base.replace(/\/$/, '')}/functions/v1/mcp`;
}

export type DecisaoConsentimento =
  { tipo: 'pode' } | { tipo: 'ativar-2fa' } | { tipo: 'confirmar-codigo' };

/**
 * Autorizar um assistente exige a verificação em duas etapas (aal2) de quem tem fator verificado
 * e dos papéis em que ela é obrigatória (coordenação, vice e administração), mesmo no prazo de
 * carência. Assim o token entregue ao assistente já sai com aal2 e as ferramentas de supervisão
 * funcionam; sem isso elas recusam (ai_researcher_progress, ai_pending_reviews). A sessão
 * aceita por aparelho confiável também pede o código: o assistente nunca herda essa confiança.
 */
export function decidirConsentimento(
  situacao: SituacaoDuasEtapas | null | undefined,
): DecisaoConsentimento {
  if (!situacao) return { tipo: 'pode' };
  if (situacao.required && !situacao.has_verified_factor) return { tipo: 'ativar-2fa' };
  // Aparelho confiável (H0) não basta: o consentimento só vale com o código digitado agora.
  if (
    (situacao.required || situacao.has_verified_factor) &&
    (situacao.aal !== 'aal2' || situacao.trusted_device === true)
  ) {
    return { tipo: 'confirmar-codigo' };
  }
  return { tipo: 'pode' };
}

/** Domínio para onde o assistente volta depois da decisão (mostrado na tela de consentimento). */
export function dominioDoRetorno(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

/** Só endereços http(s) servem para voltar ao assistente: nada de javascript: ou data:. */
export function retornoSeguro(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' ||
      (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))
    );
  } catch {
    return false;
  }
}
