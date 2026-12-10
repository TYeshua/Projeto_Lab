// Verificação em duas etapas (Fase 2A, A4): regras puras usadas pelas guardas e pelas telas.

/** Resposta de public.my_mfa_status(). */
export interface SituacaoDuasEtapas {
  aal: 'aal1' | 'aal2';
  has_verified_factor: boolean;
  required: boolean;
  reasons: ('COORDENACAO' | 'ADMINISTRACAO')[];
  grace_until: string | null;
  blocked: boolean;
  recovery_codes_left: number;
  /** Fase 2B (H0): o código foi digitado nesta sessão (token aal2). */
  code_verified?: boolean;
  /** Fase 2B (H0): a sessão vale aal2 por um aparelho confiável, sem o código. */
  trusted_device?: boolean;
}

export type DecisaoDuasEtapas =
  | { tipo: 'seguir' }
  | { tipo: 'lembrar'; ate: string }
  | { tipo: 'exigir-cadastro'; motivos: SituacaoDuasEtapas['reasons'] };

/**
 * O que a guarda faz com a situação de 2FA da pessoa. Sem resposta (demonstração ou banco de
 * telas), segue. Com fator verificado, quem cuida da segunda etapa é a sessão (aal), não esta
 * decisão.
 */
export function decidirDuasEtapas(
  situacao: SituacaoDuasEtapas | null | undefined,
  agora: Date = new Date(),
): DecisaoDuasEtapas {
  if (!situacao || !situacao.required || situacao.has_verified_factor) return { tipo: 'seguir' };
  const ate = situacao.grace_until ? new Date(situacao.grace_until) : null;
  if (ate && ate.getTime() > agora.getTime())
    return { tipo: 'lembrar', ate: situacao.grace_until! };
  return { tipo: 'exigir-cadastro', motivos: situacao.reasons };
}

export { sessaoIncompleta } from './sessaoIncompleta';

/** Código do aplicativo: 6 dígitos, aceitando espaços digitados ou colados. */
export function normalizarCodigoTotp(bruto: string): string {
  return bruto.replace(/\D/g, '');
}

export function codigoTotpValido(bruto: string): boolean {
  return normalizarCodigoTotp(bruto).length === 6;
}

/** Código de recuperação: 10 caracteres do alfabeto sem ambíguos, com ou sem hífen. */
export function codigoRecuperacaoValido(bruto: string): boolean {
  return /^[2-9A-HJ-NP-Z]{10}$/.test(bruto.toUpperCase().replace(/[^A-Z0-9]/g, ''));
}

/** Chave do aplicativo em grupos de 4, para digitar sem se perder. */
export function agruparChave(segredo: string): string {
  return segredo.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

export const ROTULO_MOTIVO: Record<SituacaoDuasEtapas['reasons'][number], string> = {
  COORDENACAO: 'coordenação ou vice-coordenação de laboratório',
  ADMINISTRACAO: 'administração da plataforma',
};
