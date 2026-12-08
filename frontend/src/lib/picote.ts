// O "Shredder" do lab-manager: depois que uma exclusão é confirmada e o servidor aceitou, o
// item desce por uma fenda na própria borda de baixo e sai do outro lado em tiras, que se
// soltam, giram um pouco e somem caindo. O item de verdade some do lugar e a lista fecha o
// buraco. Tudo é desenho por cima da página (aria-hidden): a mudança real é a da lista.
// Com movimento reduzido (ou sem Web Animations), nada é desenhado.

import { EASE_SAIDA, movimentoReduzido } from './movimento';

const QUEDA = 150;
const LARGURA_DA_TIRA = 14;
const QUEDA_MS = 560;

/** Primeiro fundo opaco do elemento para cima: as tiras são do "papel" que se vê. */
function fundoVisivel(el: Element): string {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const cor = getComputedStyle(n).backgroundColor;
    if (cor && cor !== 'transparent' && !/rgba?\(.*,\s*0\)$/.test(cor)) return cor;
  }
  return 'var(--gelo-superficie)';
}

/** Cópia só visual: sem ids (não duplicam os da página) e fora do foco e do leitor de tela. */
function copiar(el: HTMLElement, largura: number, altura: number, fundo: string): HTMLElement {
  const copia = el.cloneNode(true) as HTMLElement;
  copia.removeAttribute('id');
  copia.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  const cs = getComputedStyle(el);
  Object.assign(copia.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    margin: '0',
    width: `${largura}px`,
    height: `${altura}px`,
    boxSizing: 'border-box',
    background: fundo,
    color: cs.color,
    font: cs.font,
    transform: 'none',
    transition: 'none',
    animation: 'none',
  });
  return copia;
}

/**
 * Fotografa o elemento agora (antes da exclusão) e devolve a função que toca o picote depois
 * que a exclusão der certo. Devolve null se não houver o que picotar.
 */
export function prepararPicote(seletor: string): (() => void) | null {
  if (movimentoReduzido()) return null;
  const el = document.querySelector<HTMLElement>(seletor);
  if (!el || typeof el.animate !== 'function') return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;
  const W = r.width;
  const H = r.height;
  const fundo = fundoVisivel(el);
  const raio = getComputedStyle(el).borderRadius;
  const papel = copiar(el, W, H, fundo);
  papel.style.borderRadius = raio;
  const n = Math.max(6, Math.min(28, Math.round(W / LARGURA_DA_TIRA)));
  const larguraDaTira = W / n;
  const tiras = Array.from({ length: n }, (_, i) => {
    const tira = document.createElement('div');
    Object.assign(tira.style, {
      position: 'absolute',
      top: `${-H}px`,
      left: `${i * larguraDaTira}px`,
      width: `${Math.ceil(larguraDaTira) + 0.5}px`,
      height: `${H}px`,
      overflow: 'hidden',
      transformOrigin: '50% 0',
    });
    const copia = copiar(el, W, H, fundo);
    copia.style.left = `${-i * larguraDaTira}px`;
    tira.append(copia);
    return tira;
  });

  return () => {
    // A velocidade dos rolos: uma linha comum (64 px) passa em ~300 ms.
    const alimentar = Math.min(560, Math.max(260, H * 4.5));
    const total = alimentar + QUEDA_MS;

    const raiz = document.createElement('div');
    raiz.setAttribute('aria-hidden', 'true');
    raiz.inert = true;
    Object.assign(raiz.style, {
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${W}px`,
      height: `${H + QUEDA}px`,
      pointerEvents: 'none',
      zIndex: '65',
    });

    // Acima da fenda: o papel descendo e sumindo na linha de baixo.
    const boca = document.createElement('div');
    Object.assign(boca.style, {
      position: 'absolute',
      inset: `0 0 auto 0`,
      height: `${H}px`,
      overflow: 'hidden',
    });
    boca.append(papel);

    // Abaixo da fenda: as tiras, que só aparecem depois de passar por ela.
    const saida = document.createElement('div');
    Object.assign(saida.style, {
      position: 'absolute',
      left: '0',
      top: `${H}px`,
      width: `${W}px`,
      height: `${QUEDA}px`,
      clipPath: 'inset(0 -64px -64px -64px)',
    });
    saida.append(...tiras);

    const fenda = document.createElement('div');
    Object.assign(fenda.style, {
      position: 'absolute',
      left: '-6px',
      right: '-6px',
      top: `${H - 1.5}px`,
      height: '3px',
      borderRadius: '9999px',
      background: 'var(--linha-forte)',
    });

    raiz.append(boca, saida, fenda);
    document.body.append(raiz);
    el.style.visibility = 'hidden';

    const rolos = 'cubic-bezier(0.45, 0, 0.75, 1)';
    papel.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${H}px)` }], {
      duration: alimentar,
      easing: rolos,
      fill: 'forwards',
    });
    fenda.animate(
      [
        { opacity: 0, transform: 'translateX(0)' },
        { opacity: 1, transform: 'translateX(0.5px)', offset: 0.08 },
        { opacity: 1, transform: 'translateX(-0.5px)', offset: 0.3 },
        { opacity: 1, transform: 'translateX(0.5px)', offset: 0.5 },
        { opacity: 1, transform: 'translateX(0)', offset: alimentar / total },
        { opacity: 0, transform: 'translateX(0)' },
      ],
      { duration: total, fill: 'forwards' },
    );
    const fimDaAlimentacao = alimentar / total;
    const animacoes = tiras.map((tira) => {
      const lado = Math.random() < 0.5 ? -1 : 1;
      const giro = lado * (4 + Math.random() * 12);
      const deriva = lado * Math.random() * 16;
      const cai = QUEDA * (0.6 + Math.random() * 0.4);
      return tira.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg) scaleX(1)', opacity: 1, easing: rolos },
          {
            transform: `translate(0, ${H}px) rotate(${giro * 0.15}deg) scaleX(1)`,
            opacity: 1,
            offset: fimDaAlimentacao,
            easing: 'cubic-bezier(0.55, 0, 1, 0.45)',
          },
          {
            transform: `translate(${deriva}px, ${H + cai}px) rotate(${giro}deg) scaleX(0.7)`,
            opacity: 0,
          },
        ],
        { duration: total, fill: 'forwards' },
      );
    });

    // Enquanto as tiras caem, a lista fecha o espaço do item.
    window.setTimeout(() => {
      if (!el.isConnected) return;
      el.style.overflow = 'hidden';
      el.animate(
        [
          { height: `${H}px`, opacity: 0 },
          {
            height: '0px',
            paddingTop: '0px',
            paddingBottom: '0px',
            marginTop: '0px',
            marginBottom: '0px',
            opacity: 0,
            borderWidth: '0px',
          },
        ],
        { duration: 280, easing: EASE_SAIDA, fill: 'forwards' },
      );
    }, alimentar * 0.6);

    void Promise.all(animacoes.map((a) => a.finished)).finally(() => raiz.remove());
  };
}
