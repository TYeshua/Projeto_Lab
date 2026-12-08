// Dicas dos botões só com ícone (o WarmTooltip): uma camada única no <body>. A primeira dica
// espera 400 ms (passar o mouse sem querer não abre nada); depois, enquanto o grupo está
// "quente", a próxima abre na hora e a dica desliza de um ícone para o outro. Pelo teclado
// (foco visível) abre na hora. Só reforça o nome: o botão continua com aria-label, então a
// camada fica aria-hidden e não é lida duas vezes.

import type { FocusEvent, KeyboardEvent, PointerEvent } from 'react';

export type LadoDaDica = 'direita' | 'cima' | 'baixo';

const ATRASO_MS = 400;
const JANELA_QUENTE_MS = 300;
const GRACA_MS = 80;
const DISTANCIA = 8;
const MARGEM = 8;

let camada: HTMLDivElement | null = null;
let corpo: HTMLSpanElement | null = null;
let aberta: HTMLElement | null = null;
let quenteAte = 0;
let timerAbrir = 0;
let timerFechar = 0;

function criarCamada() {
  if (camada) return camada;
  camada = document.createElement('div');
  camada.setAttribute('aria-hidden', 'true');
  camada.className = 'dica-camada pointer-events-none fixed top-0 left-0 z-[70]';
  corpo = document.createElement('span');
  corpo.className =
    'dica-corpo block rounded-selo bg-tinta px-2 py-1 text-texto-meta font-medium whitespace-nowrap text-gelo shadow-flutuante';
  camada.append(corpo);
  document.body.append(camada);
  const fecharJa = () => esconder(true);
  window.addEventListener('scroll', fecharJa, { capture: true, passive: true });
  window.addEventListener('resize', fecharJa);
  return camada;
}

function mostrar(alvo: HTMLElement, texto: string, lado: LadoDaDica, modo: 'frio' | 'quente') {
  window.clearTimeout(timerAbrir);
  window.clearTimeout(timerFechar);
  const c = criarCamada();
  if (!corpo) return;
  const deslizar = modo === 'quente' && aberta !== null && aberta !== alvo;
  c.dataset.lado = lado;
  c.toggleAttribute('data-instantanea', modo === 'quente');
  c.toggleAttribute('data-deslizando', deslizar);
  corpo.textContent = texto;
  const r = alvo.getBoundingClientRect();
  const w = c.offsetWidth;
  const h = c.offsetHeight;
  let x: number;
  let y: number;
  if (lado === 'direita') {
    x = r.right + DISTANCIA;
    y = r.top + r.height / 2 - h / 2;
  } else {
    x = r.left + r.width / 2 - w / 2;
    y = lado === 'cima' ? r.top - DISTANCIA - h : r.bottom + DISTANCIA;
  }
  x = Math.min(Math.max(MARGEM, x), window.innerWidth - MARGEM - w);
  y = Math.min(Math.max(MARGEM, y), window.innerHeight - MARGEM - h);
  c.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  c.setAttribute('data-aberta', '');
  aberta = alvo;
}

function esconder(imediato = false) {
  window.clearTimeout(timerAbrir);
  window.clearTimeout(timerFechar);
  const fechar = () => {
    if (!camada || !aberta) return;
    camada.removeAttribute('data-aberta');
    camada.removeAttribute('data-deslizando');
    aberta = null;
    quenteAte = performance.now() + JANELA_QUENTE_MS;
  };
  if (imediato) fechar();
  else timerFechar = window.setTimeout(fechar, GRACA_MS);
}

const quente = () => aberta !== null || performance.now() < quenteAte;

/**
 * Props para espalhar no botão ou link: `<button {...dica('Expandir')} />`. Sem estado do
 * React: a camada é uma só para a página inteira.
 */
export function dica(texto: string, lado: LadoDaDica = 'direita') {
  return {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse') return;
      const alvo = e.currentTarget;
      if (quente()) mostrar(alvo, texto, lado, 'quente');
      else {
        window.clearTimeout(timerAbrir);
        timerAbrir = window.setTimeout(() => {
          if (alvo.isConnected) mostrar(alvo, texto, lado, 'frio');
        }, ATRASO_MS);
      }
    },
    onPointerLeave: () => esconder(),
    onPointerDown: () => esconder(true),
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (e.currentTarget.matches(':focus-visible'))
        mostrar(e.currentTarget, texto, lado, 'quente');
    },
    onBlur: () => esconder(true),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Escape') esconder(true);
    },
  };
}
