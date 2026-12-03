import { useSyncExternalStore } from 'react';

/**
 * Teclado virtual (Fase 1E, seção 5.4). Num aparelho de toque, com um campo de texto focado,
 * o teclado está aberto: o shell esconde a barra inferior e as barras de ação deixam de ser
 * fixas. O estado também fica em <html data-teclado="aberto"> para a variante `teclado:`.
 *
 * Quando o visualViewport encolhe (o teclado subiu), o campo focado é centralizado para nunca
 * ficar atrás do teclado.
 */
const TIPOS_SEM_TECLADO = new Set([
  'button',
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'submit',
  'reset',
  'image',
  'hidden',
]);

function abreTeclado(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !TIPOS_SEM_TECLADO.has(el.type);
  return false;
}

const ouvintes = new Set<() => void>();
let aberto = false;
let instalado = false;

function definir(valor: boolean) {
  if (valor === aberto) return;
  aberto = valor;
  if (valor) document.documentElement.dataset.teclado = 'aberto';
  else delete document.documentElement.dataset.teclado;
  ouvintes.forEach((f) => f());
}

function instalar() {
  if (instalado || typeof window === 'undefined') return;
  instalado = true;
  const toque = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
  document.addEventListener('focusin', (e) => {
    if (toque() && abreTeclado(e.target as Element)) definir(true);
  });
  document.addEventListener('focusout', () => {
    // O foco pode ir direto para outro campo: decide no próximo quadro.
    requestAnimationFrame(() => definir(toque() && abreTeclado(document.activeElement)));
  });
  window.visualViewport?.addEventListener('resize', () => {
    if (!aberto) return;
    const ativo = document.activeElement;
    if (ativo instanceof HTMLElement) ativo.scrollIntoView?.({ block: 'center' });
  });
}

export function useTecladoAberto(): boolean {
  return useSyncExternalStore(
    (aviso) => {
      instalar();
      ouvintes.add(aviso);
      return () => ouvintes.delete(aviso);
    },
    () => aberto,
    () => false,
  );
}
