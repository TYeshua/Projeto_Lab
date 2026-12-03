// Tema: segue o sistema por padrão; a escolha manual (Claro ou Escuro) fica neste aparelho.
import { useSyncExternalStore } from 'react';

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

const CHAVE = 'lab-manager:tema';
const ouvintes = new Set<() => void>();

function ler(): PreferenciaTema {
  try {
    const v = window.localStorage.getItem(CHAVE);
    return v === 'claro' || v === 'escuro' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

/** Aplica a preferência no <html> (data-tema) e atualiza a cor da barra do navegador. */
export function aplicarTema(pref: PreferenciaTema = ler()) {
  const raiz = document.documentElement;
  if (pref === 'sistema') raiz.removeAttribute('data-tema');
  else raiz.setAttribute('data-tema', pref);
}

export function definirTema(pref: PreferenciaTema) {
  try {
    if (pref === 'sistema') window.localStorage.removeItem(CHAVE);
    else window.localStorage.setItem(CHAVE, pref);
  } catch {
    // Sem armazenamento: vale só nesta sessão.
  }
  aplicarTema(pref);
  ouvintes.forEach((f) => f());
}

export function useTema(): [PreferenciaTema, (p: PreferenciaTema) => void] {
  const pref = useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    ler,
    () => 'sistema' as PreferenciaTema,
  );
  return [pref, definirTema];
}

export const ROTULO_TEMA: Record<PreferenciaTema, string> = {
  claro: 'Claro',
  escuro: 'Escuro',
  sistema: 'Do sistema',
};
