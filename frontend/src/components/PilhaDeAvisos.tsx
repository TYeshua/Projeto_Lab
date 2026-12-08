import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { animar, EASE_SAIDA, movimentoReduzido } from '../lib/movimento';
import { IconButton } from './Button';
import { CheckCircle, X } from './icones';
import { DURACAO_TOAST_MS, type ItemToast } from './Toast';

// Deslizar para baixo dispensa (o aviso sai pelo mesmo lado por onde entrou). Um peteleco
// basta: acima de 0,11 px/ms sai mesmo sem chegar aos 40 px.
const PETELECO = 0.11;
const DISTANCIA = 40;
const ZONA_MORTA = 3;
const SAIDA_MS = 200;

type Motivo = 'mouse' | 'foco' | 'arraste' | 'aba-oculta';

/** Para cima o aviso resiste: anda cada vez menos quanto mais se puxa. */
function elastico(d: number): number {
  return (d * 24 * 0.55) / (24 + 0.55 * Math.abs(d));
}

function AvisoFlutuante({ aviso, onFechar }: { aviso: ItemToast; onFechar: (id: number) => void }) {
  const [saindo, setSaindo] = useState(false);
  const cartao = useRef<HTMLDivElement>(null);
  const pavio = useRef<HTMLElement>(null);
  const relogio = useRef({
    restante: DURACAO_TOAST_MS,
    desde: 0,
    timer: 0,
    pausas: new Set<Motivo>(),
  });
  const queima = useRef<Animation | null>(null);
  const arraste = useRef<{
    id: number;
    y0: number;
    pegou: boolean;
    amostras: [number, number][];
  } | null>(null);
  const fechado = useRef(false);

  const fecharJa = () => {
    if (fechado.current) return;
    fechado.current = true;
    window.clearTimeout(relogio.current.timer);
    onFechar(aviso.id);
  };

  const sair = (imediato = false) => {
    if (fechado.current || saindo) return;
    window.clearTimeout(relogio.current.timer);
    queima.current?.pause();
    if (imediato || movimentoReduzido()) {
      fecharJa();
      return;
    }
    setSaindo(true);
    window.setTimeout(fecharJa, SAIDA_MS + 40);
  };
  const sairRef = useRef(sair);

  // O tempo para enquanto o mouse está em cima, o foco está dentro, o dedo arrasta ou a aba
  // está escondida; o pavio para junto.
  const retomar = () => {
    const r = relogio.current;
    if (r.pausas.size > 0 || r.timer || fechado.current) return;
    r.desde = performance.now();
    r.timer = window.setTimeout(() => sairRef.current(), Math.max(0, r.restante));
    queima.current?.play();
  };
  const pausar = (motivo: Motivo) => {
    const r = relogio.current;
    r.pausas.add(motivo);
    if (r.timer) {
      window.clearTimeout(r.timer);
      r.timer = 0;
      r.restante -= performance.now() - r.desde;
    }
    queima.current?.pause();
  };
  const soltar = (motivo: Motivo) => {
    relogio.current.pausas.delete(motivo);
    retomar();
  };
  const controle = useRef({ retomar, pausar, soltar });
  // As versões mais recentes, para o timer e para os eventos do documento.
  useLayoutEffect(() => {
    sairRef.current = sair;
    controle.current = { retomar, pausar, soltar };
  });

  useEffect(() => {
    const r = relogio.current;
    queima.current = animar(
      pavio.current,
      [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }],
      {
        duration: DURACAO_TOAST_MS,
        easing: 'linear',
        fill: 'forwards',
      },
    );
    if (document.hidden) controle.current.pausar('aba-oculta');
    controle.current.retomar();
    const visibilidade = () =>
      document.hidden
        ? controle.current.pausar('aba-oculta')
        : controle.current.soltar('aba-oculta');
    document.addEventListener('visibilitychange', visibilidade);
    return () => {
      document.removeEventListener('visibilitychange', visibilidade);
      window.clearTimeout(r.timer);
      queima.current?.cancel();
    };
  }, []);

  const aoApertar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || arraste.current || saindo || (e.target as HTMLElement).closest('button'))
      return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sem captura o arraste ainda funciona enquanto o dedo fica sobre o aviso.
    }
    arraste.current = { id: e.pointerId, y0: e.clientY, pegou: false, amostras: [] };
    pausar('arraste');
  };
  const aoMover = (e: PointerEvent<HTMLDivElement>) => {
    const a = arraste.current;
    const el = cartao.current;
    if (!a || a.id !== e.pointerId || !el) return;
    const d = e.clientY - a.y0;
    if (!a.pegou) {
      if (Math.abs(d) < ZONA_MORTA) return;
      a.pegou = true;
      el.style.transition = 'none';
    }
    const y = d >= 0 ? d : elastico(d);
    el.style.transform = `translateY(${y}px)`;
    a.amostras.push([performance.now(), y]);
    if (a.amostras.length > 4) a.amostras.shift();
  };
  const aoSoltar = (e: PointerEvent<HTMLDivElement>) => {
    const a = arraste.current;
    const el = cartao.current;
    if (!a || a.id !== e.pointerId || !el) return;
    arraste.current = null;
    soltar('arraste');
    if (!a.pegou) return;
    const [t0, y0] = a.amostras[0] ?? [0, 0];
    const [t1, y1] = a.amostras[a.amostras.length - 1] ?? [0, 0];
    const velocidade = performance.now() - t1 > 100 ? 0 : (y1 - y0) / Math.max(1, t1 - t0);
    if (y1 > 0 && (velocidade > PETELECO || (y1 >= DISTANCIA && velocidade >= 0))) {
      // Sai pelo caminho em que o dedo levou, na velocidade do gesto.
      el.style.transition = `transform ${SAIDA_MS}ms ${EASE_SAIDA}, opacity ${SAIDA_MS}ms ${EASE_SAIDA}`;
      el.style.transform = `translateY(${y1 + el.offsetHeight}px)`;
      el.style.opacity = '0';
      window.clearTimeout(relogio.current.timer);
      setSaindo(true);
      window.setTimeout(fecharJa, SAIDA_MS + 40);
      return;
    }
    el.style.transition = `transform 320ms ${EASE_SAIDA}`;
    el.style.transform = '';
    // Devolve a transição da classe (a saída pelo tempo usa translate e opacity).
    window.setTimeout(() => {
      if (!arraste.current) el.style.transition = '';
    }, 340);
  };

  return (
    // A linha da grade fecha junto com a saída, e os avisos de baixo sobem sem salto.
    <div
      data-saindo={saindo ? '' : undefined}
      className="grid w-full max-w-sm grid-rows-[1fr] transition-[grid-template-rows] duration-200 ease-saida data-[saindo]:grid-rows-[0fr]"
    >
      <div className="min-h-0 pt-2">
        <div
          ref={cartao}
          role="status"
          onPointerDown={aoApertar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') pausar('mouse');
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') soltar('mouse');
          }}
          onFocus={() => pausar('foco')}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) soltar('foco');
          }}
          onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              sair(true);
            }
          }}
          data-saindo={saindo ? '' : undefined}
          className="pointer-events-auto relative flex w-full cursor-grab touch-none items-center gap-3 overflow-hidden rounded-painel border border-linha bg-gelo-superficie py-1 pr-1 pl-4 text-texto-pequeno text-tinta shadow-flutuante transition-[translate,opacity] duration-300 ease-saida select-none starting:translate-y-full starting:opacity-0 active:cursor-grabbing data-[saindo]:translate-y-full data-[saindo]:opacity-0 data-[saindo]:duration-200"
        >
          <CheckCircle size={20} aria-hidden="true" className="shrink-0 text-petroleo-link" />
          <span className="flex-1">{aviso.texto}</span>
          <IconButton
            rotulo="Fechar aviso"
            icone={<X size={16} />}
            // Pelo teclado (detail 0) fecha na hora; com o mouse, sai deslizando.
            onClick={(e) => sair(e.detail === 0)}
          />
          {/* Pavio: o tempo que falta, queimando da direita para a esquerda. */}
          <i
            ref={pavio}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left bg-pessego motion-reduce:hidden"
          />
        </div>
      </div>
    </div>
  );
}

/** Os avisos visíveis (até três), do mais antigo ao mais novo. */
export default function PilhaDeAvisos({
  itens,
  onFechar,
}: {
  itens: ItemToast[];
  onFechar: (id: number) => void;
}) {
  return (
    <>
      {itens.map((t) => (
        <AvisoFlutuante key={t.id} aviso={t} onFechar={onFechar} />
      ))}
    </>
  );
}
