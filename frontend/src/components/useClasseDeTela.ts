import { useSyncExternalStore } from 'react';

/**
 * Classes de tamanho (Fase 1E, seção 4.2), como as do iOS: dependem da largura **e** da altura.
 * - compacta: largura < 600 px (celular em pé) — barra superior + barra inferior;
 * - media: 600–1023 px (tablet em pé) — trilho lateral de 80 px;
 * - expandida: ≥ 1024 px (tablet deitado, desktop) — barra lateral de 248 px;
 * - baixa: paisagem com altura ≤ 500 px (celular deitado) — prevalece sobre a largura.
 *
 * É a única fonte em JavaScript para decidir o shell; o resto da adaptação é CSS
 * (variantes `md:`, `lg:`, `baixa:` e container queries).
 */
export type ClasseDeTela = 'compacta' | 'media' | 'expandida' | 'baixa';

export const CONSULTAS = {
  baixa: '(orientation: landscape) and (max-height: 31.25rem)',
  expandida: '(min-width: 64rem)',
  media: '(min-width: 37.5rem)',
} as const;

function ler(): ClasseDeTela {
  const mm = typeof window !== 'undefined' ? window.matchMedia : undefined;
  if (!mm) return 'expandida';
  if (mm(CONSULTAS.baixa).matches) return 'baixa';
  if (mm(CONSULTAS.expandida).matches) return 'expandida';
  if (mm(CONSULTAS.media).matches) return 'media';
  return 'compacta';
}

function assinar(aviso: () => void): () => void {
  const listas = Object.values(CONSULTAS)
    .map((q) => window.matchMedia?.(q))
    .filter((mq): mq is MediaQueryList => Boolean(mq));
  listas.forEach((mq) => mq.addEventListener('change', aviso));
  return () => listas.forEach((mq) => mq.removeEventListener('change', aviso));
}

export function useClasseDeTela(): ClasseDeTela {
  return useSyncExternalStore(assinar, ler, () => 'expandida');
}

const CONSULTA_TOQUE = '(pointer: coarse)';

/** Verdadeiro quando a entrada principal é o dedo (pointer: coarse). */
export function useToque(): boolean {
  return useSyncExternalStore(
    (aviso) => {
      const mq = window.matchMedia?.(CONSULTA_TOQUE);
      mq?.addEventListener('change', aviso);
      return () => mq?.removeEventListener('change', aviso);
    },
    () => window.matchMedia?.(CONSULTA_TOQUE).matches ?? false,
    () => false,
  );
}
