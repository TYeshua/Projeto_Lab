import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { EASE_SAIDA, movimentoReduzido } from '../lib/movimento';

const INTENCAO = 10;
const LIMIAR = 0.4;
const PETELECO = 0.5;
const SAIDA_MS = 200;

/**
 * Linha de lista que, no toque, desliza para a esquerda e revela uma ação (o SwipeRow):
 * passando de 40% da largura (ou com um peteleco) a ação acontece e a linha sai pela
 * esquerda. Só o dedo e a caneta deslizam; mouse e teclado usam o botão visível da própria
 * linha, que continua lá. A rolagem vertical da página segue normal (touch-action: pan-y).
 */
export function LinhaDeslizavel({
  children,
  acao,
  sair = false,
}: {
  children: ReactNode;
  acao: { rotulo: string; icone: ReactNode; aoConfirmar: () => void };
  /** Depois da ação a linha fecha (ela sai da lista); senão volta pela direita. */
  sair?: boolean;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const gesto = useRef<{
    id: number;
    x0: number;
    y0: number;
    pegou: boolean;
    armado: boolean;
    amostras: [number, number][];
  } | null>(null);
  const arrastou = useRef(false);
  const [armado, setArmado] = useState(false);
  const [fechando, setFechando] = useState(false);

  const mover = (x: number, transicao = '') => {
    const el = face.current;
    if (!el) return;
    el.style.transition = transicao;
    el.style.transform = x ? `translateX(${x}px)` : '';
  };

  const confirmar = (largura: number) => {
    mover(-largura, `transform ${SAIDA_MS}ms ${EASE_SAIDA}`);
    window.setTimeout(() => {
      acao.aoConfirmar();
      if (sair) {
        setFechando(true);
        return;
      }
      // Volta pela direita, já com a ação feita.
      mover(largura);
      void face.current?.offsetWidth;
      mover(0, `transform 320ms ${EASE_SAIDA}`);
      setArmado(false);
    }, SAIDA_MS);
  };

  const aoApertar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || gesto.current || fechando) return;
    arrastou.current = false;
    gesto.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      pegou: false,
      armado: false,
      amostras: [],
    };
  };
  const aoMover = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    const largura = raiz.current?.offsetWidth ?? 0;
    if (!g || g.id !== e.pointerId || !largura) return;
    const dx = e.clientX - g.x0;
    if (!g.pegou) {
      const dy = e.clientY - g.y0;
      if (Math.abs(dx) < INTENCAO || Math.abs(dx) < Math.abs(dy)) return;
      g.pegou = true;
      arrastou.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Sem captura, o gesto segue enquanto o dedo estiver na linha.
      }
    }
    // Para a direita resiste (não há ação daquele lado).
    const x = dx < 0 ? dx : (dx * 0.25) / (1 + dx / 120);
    mover(x, 'none');
    const passou = -x > largura * LIMIAR;
    if (passou !== g.armado) {
      g.armado = passou;
      setArmado(passou);
      if (passou) navigator.vibrate?.(8);
    }
    g.amostras.push([performance.now(), x]);
    if (g.amostras.length > 4) g.amostras.shift();
  };
  const aoSoltar = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    gesto.current = null;
    if (!g.pegou) return;
    const largura = raiz.current?.offsetWidth ?? 0;
    const [t0, x0] = g.amostras[0] ?? [0, 0];
    const [t1, x1] = g.amostras[g.amostras.length - 1] ?? [0, 0];
    const v = (x1 - x0) / Math.max(1, t1 - t0);
    if (e.type === 'pointerup' && (g.armado || (v < -PETELECO && -x1 > 60))) {
      if (movimentoReduzido()) {
        mover(0);
        acao.aoConfirmar();
        if (sair) setFechando(true);
        return;
      }
      confirmar(largura);
      return;
    }
    setArmado(false);
    mover(0, `transform 320ms ${EASE_SAIDA}`);
  };

  return (
    <div
      ref={raiz}
      data-fechando={fechando ? '' : undefined}
      className="grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-200 ease-saida data-[fechando]:grid-rows-[0fr] data-[fechando]:opacity-0"
    >
      <div className="relative min-h-0 overflow-hidden">
        {/* A ação revelada atrás da linha. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-end gap-2 bg-petroleo px-5 text-texto-pequeno font-semibold text-sobre-acao"
        >
          <span
            className={`inline-flex items-center gap-2 transition-[scale,opacity] duration-[var(--duracao-media)] ease-saida ${
              armado ? 'scale-100 opacity-100' : 'scale-90 opacity-70'
            }`}
          >
            {acao.icone}
            {acao.rotulo}
          </span>
        </div>
        <div
          ref={face}
          onPointerDown={aoApertar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          onClickCapture={(e) => {
            // Um arraste não vira clique no link da linha.
            if (arrastou.current) {
              e.preventDefault();
              e.stopPropagation();
              arrastou.current = false;
            }
          }}
          className="relative touch-pan-y bg-gelo-superficie"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
