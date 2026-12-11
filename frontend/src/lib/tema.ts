// Tema: segue o sistema por padrão; a escolha manual (Claro ou Escuro) fica neste aparelho.
import { useSyncExternalStore } from 'react';
import { faixaDaPaleta } from './paletaNaTela';

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

const CHAVE = 'lab-manager:tema';
const ouvintes = new Set<() => void>();
/** Cor da faixa superior em cada tema (a mesma do index.html). */
const COR_DA_FAIXA = { claro: '#053c4b', escuro: '#061116' } as const;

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
  // As duas <meta name="theme-color"> (claro e escuro) do index.html: com escolha manual,
  // as duas passam a usar a cor da faixa do tema escolhido.
  // Fase 2B (H7): com uma paleta, a cor da faixa é a dela.
  const faixa = faixaDaPaleta() ?? COR_DA_FAIXA;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.dataset.original ??= meta.content;
    const escuroDoSistema = (meta.getAttribute('media') ?? '').includes('dark');
    meta.content =
      pref === 'sistema'
        ? faixaDaPaleta()
          ? escuroDoSistema
            ? faixa.escuro
            : faixa.claro
          : meta.dataset.original
        : pref === 'escuro'
          ? faixa.escuro
          : faixa.claro;
  }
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
