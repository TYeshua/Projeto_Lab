// Fase 2B (H7): aplica a paleta na página. Fica fora do gerador (lib/paletas.ts) para não pesar
// em /entrar: na abertura, só lê o CSS já gerado que ficou guardado neste aparelho e o põe na
// página antes da primeira pintura (sem piscar a paleta padrão).

const CHAVE = 'lab-manager:paleta';
const ID_DO_ESTILO = 'paleta-do-app';

export interface PaletaAplicada {
  /** CSS gerado por cssDaPaleta (null = paleta padrão do index.css). */
  css: string | null;
  faixa?: { claro: string; escuro: string };
}

let atual: PaletaAplicada = { css: null };

/** Cor da faixa da paleta em uso, para a barra do navegador (meta theme-color). */
export function faixaDaPaleta(): { claro: string; escuro: string } | null {
  return atual.css && atual.faixa ? atual.faixa : null;
}

export function aplicarPaleta(p: PaletaAplicada, guardar = true) {
  if (typeof document === 'undefined') return;
  atual = p;
  const raiz = document.documentElement;
  let estilo = document.getElementById(ID_DO_ESTILO);
  if (!p.css) {
    estilo?.remove();
    raiz.removeAttribute('data-paleta');
  } else {
    if (!estilo) {
      estilo = document.createElement('style');
      estilo.id = ID_DO_ESTILO;
      document.head.appendChild(estilo);
    }
    if (estilo.textContent !== p.css) estilo.textContent = p.css;
    raiz.setAttribute('data-paleta', '');
  }
  if (!guardar) return;
  try {
    if (p.css) window.localStorage.setItem(CHAVE, JSON.stringify(p));
    else window.localStorage.removeItem(CHAVE);
  } catch {
    // Sem armazenamento: vale só nesta visita.
  }
}

/** Na abertura do app: a última paleta usada neste aparelho. */
export function aplicarPaletaGuardada() {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return;
    const p = JSON.parse(bruto) as PaletaAplicada;
    if (typeof p.css === 'string') aplicarPaleta(p, false);
  } catch {
    // Valor estragado: fica a paleta padrão.
  }
}
