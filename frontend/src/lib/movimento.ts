// Refinos visuais: o que os componentes animados por script (Web Animations) precisam saber.
// O CSS já zera transições e animações com prefers-reduced-motion (index.css); o que é
// disparado por element.animate() não passa por ele, então cada componente consulta aqui.

/** Curva forte de saída: entradas e respostas a toque e clique. Igual a --ease-saida. */
export const EASE_SAIDA = 'cubic-bezier(0.23, 1, 0.32, 1)';
/** Curva de movimento na tela (algo que desliza de um ponto a outro). Igual a --ease-movimento. */
export const EASE_MOVIMENTO = 'cubic-bezier(0.77, 0, 0.175, 1)';

export function movimentoReduzido(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/** element.animate() quando existe (o jsdom dos testes não tem) e o movimento não foi reduzido. */
export function animar(
  el: Element | null | undefined,
  quadros: Keyframe[],
  opcoes: KeyframeAnimationOptions,
): Animation | null {
  if (!el || typeof el.animate !== 'function' || movimentoReduzido()) return null;
  return el.animate(quadros, opcoes);
}
