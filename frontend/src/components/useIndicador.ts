import { useLayoutEffect, useRef, type DependencyList, type RefObject } from 'react';

/**
 * Forma do indicador:
 * - `sublinhado`: linha de 1 px de largura escalada em x até a largura do alvo (abas);
 * - `barra`: linha de 1 px de altura escalada em y até a altura do alvo (barra lateral);
 * - `bloco`: retângulo com a posição e o tamanho do alvo (fundo do item ativo).
 */
export type FormaDoIndicador = 'sublinhado' | 'barra' | 'bloco';

/**
 * Um indicador só, que desliza até o item ativo em vez de pular de um item para o outro
 * (o "glider" do Stepper e do GlideSelect). Devolve a ref do indicador, que fica dentro do
 * `recipiente` (position: relative), na mesma rolagem dele. Na primeira vez e quando o tamanho
 * muda ele só se posiciona; nas trocas de item a transição do CSS do próprio indicador faz o
 * movimento.
 */
export function useIndicador<T extends HTMLElement>(
  recipiente: RefObject<HTMLElement | null>,
  alvo: () => HTMLElement | null | undefined,
  forma: FormaDoIndicador | (() => FormaDoIndicador),
  deps: DependencyList,
): RefObject<T | null> {
  const indicador = useRef<T>(null);
  useLayoutEffect(() => {
    const caixa = recipiente.current;
    const marca = indicador.current;
    if (!caixa || !marca) return;
    const posicionar = (animar: boolean) => {
      const el = alvo();
      if (!el) {
        marca.style.opacity = '0';
        return;
      }
      const c = caixa.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const x = r.left - c.left + caixa.scrollLeft - caixa.clientLeft;
      const y = r.top - c.top + caixa.scrollTop - caixa.clientTop;
      const f = typeof forma === 'function' ? forma() : forma;
      marca.style.transition = animar ? '' : 'none';
      if (f === 'sublinhado') {
        marca.style.height = '';
        marca.style.width = '';
        marca.style.transform = `translateX(${x}px) scaleX(${r.width})`;
      } else if (f === 'barra') {
        marca.style.height = '';
        marca.style.width = '';
        marca.style.transform = `translateY(${y}px) scaleY(${r.height})`;
      } else {
        marca.style.width = `${r.width}px`;
        marca.style.height = `${r.height}px`;
        marca.style.transform = `translate(${x}px, ${y}px)`;
      }
      marca.style.opacity = '1';
      if (!animar) {
        void marca.offsetWidth;
        marca.style.transition = '';
      }
    };
    posicionar(marca.dataset.posto === '1');
    marca.dataset.posto = '1';
    if (typeof ResizeObserver === 'undefined') return;
    let primeira = true;
    const ro = new ResizeObserver(() => {
      if (!primeira) posicionar(false);
      primeira = false;
    });
    ro.observe(caixa);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return indicador;
}
