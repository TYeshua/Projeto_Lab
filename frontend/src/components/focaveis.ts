import type { KeyboardEvent as EventoReact } from 'react';

export const SELETOR_FOCAVEL =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function focaveis(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)].filter(
    (el) => !el.hasAttribute('inert') && el.getAttribute('aria-hidden') !== 'true',
  );
}

/** Mantém o Tab dentro do container (diálogos e folhas). */
export function prenderTab(evento: KeyboardEvent | EventoReact, container: HTMLElement) {
  if (evento.key !== 'Tab') return;
  const lista = focaveis(container);
  if (lista.length === 0) {
    evento.preventDefault();
    container.focus();
    return;
  }
  const primeiro = lista[0] as HTMLElement;
  const ultimo = lista[lista.length - 1] as HTMLElement;
  const ativo = document.activeElement;
  if (evento.shiftKey && (ativo === primeiro || ativo === container)) {
    evento.preventDefault();
    ultimo.focus();
  } else if (!evento.shiftKey && ativo === ultimo) {
    evento.preventDefault();
    primeiro.focus();
  }
}
