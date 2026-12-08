// Classes e utilitários compartilhados pelos componentes (fora dos arquivos .tsx para o
// fast refresh funcionar).

import type { ReactNode } from 'react';

// ---------------------------------------------------------------- botões

export type VarianteBotao = 'principal' | 'vez' | 'secundario' | 'discreto' | 'perigo';
const BASE_BOTAO =
  'relative inline-flex min-h-11 items-center justify-center gap-2 rounded-controle px-4 text-texto-pequeno font-medium whitespace-nowrap select-none transition-[color,background-color,border-color,scale] duration-[var(--duracao-rapida)] ease-saida active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:active:scale-100';

const DESATIVADO =
  'disabled:border-transparent disabled:bg-gelo-3 disabled:text-tinta-suave aria-disabled:border-transparent aria-disabled:bg-gelo-3 aria-disabled:text-tinta-suave';

const VARIANTES: Record<VarianteBotao, string> = {
  principal: `bg-petroleo text-sobre-acao hover:bg-petroleo-hover ${DESATIVADO}`,
  vez: `bg-pessego text-sobre-pessego font-semibold hover:brightness-95 ${DESATIVADO}`,
  secundario: `border border-linha-forte bg-gelo-superficie text-tinta hover:bg-gelo-2 ${DESATIVADO}`,
  discreto: 'text-petroleo-link hover:bg-gelo-2 disabled:text-tinta-suave',
  perigo: `border border-atrasado-texto bg-gelo-superficie text-atrasado-texto hover:bg-atrasado-tint ${DESATIVADO}`,
};

/** Secundária sobre a faixa petróleo do cabeçalho: contorno claro. */
const SOBRE_FAIXA =
  'border border-sobre-petroleo-suave bg-transparent text-sobre-petroleo hover:bg-sobre-petroleo/10';

export interface BotaoProps {
  variante?: VarianteBotao;
  icone?: ReactNode;
  carregando?: boolean;
  /** Botão secundário dentro da faixa petróleo do PageHeader. */
  sobreFaixa?: boolean;
  /** Ocupa a largura toda (celular). */
  largo?: boolean;
}

export function classesDeBotao({
  variante = 'principal',
  sobreFaixa = false,
  largo = false,
  className = '',
}: BotaoProps & { className?: string }) {
  const cor = sobreFaixa && variante === 'secundario' ? SOBRE_FAIXA : VARIANTES[variante];
  return `${BASE_BOTAO} ${cor} ${largo ? 'w-full' : ''} ${className}`;
}

// ---------------------------------------------------------------- campos

/** Ids de dica e erro ligados ao campo por aria-describedby. */
export function describedBy(id: string, hint?: ReactNode, error?: string): string | undefined {
  const ids = [hint ? `${id}-dica` : null, error ? `${id}-erro` : null].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

/** Controle: fundo gelo-superficie, borda linha-forte e anel petróleo de 2 px no foco. */
export const CLASSES_CONTROLE =
  'min-h-11 w-full rounded-controle border border-linha-forte bg-gelo-superficie px-3 text-texto text-tinta placeholder:text-tinta-suave transition-[border-color,box-shadow] duration-[var(--duracao-rapida)] focus-visible:border-petroleo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco disabled:cursor-not-allowed disabled:bg-gelo-2 disabled:text-tinta-suave aria-invalid:border-atrasado-texto';

// ---------------------------------------------------------------- página

export const LARGURA = {
  larga: 'max-w-[1200px]',
  estreita: 'max-w-[760px]',
} as const;

// ---------------------------------------------------------------- avatar

/** Iniciais do nome (primeiro e último). */
export function iniciais(nome: string): string {
  const partes = nome
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 2 || /^[A-ZÀ-Ý]/.test(p));
  if (partes.length === 0) return '?';
  const primeira = partes[0]?.[0] ?? '';
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '';
  return `${primeira}${ultima}`.toUpperCase();
}
