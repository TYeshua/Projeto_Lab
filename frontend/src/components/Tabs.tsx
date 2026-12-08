import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { animar, EASE_SAIDA } from '../lib/movimento';
import { useIndicador } from './useIndicador';

export interface Aba {
  id: string;
  rotulo: ReactNode;
  /** Texto extra (ex.: contagem de comentários) depois do rótulo. */
  extra?: ReactNode;
}

/**
 * Abas (padrão WAI-ARIA, ativação automática): setas esquerda/direita, Home e End;
 * só a aba ativa entra na ordem do Tab. Sublinhado de 2 px petróleo no item ativo, que
 * desliza de uma aba para a outra; o conteúdo novo entra pelo lado da aba escolhida.
 */
export function Tabs({
  rotulo,
  abas,
  ativa,
  onMudar,
  idBase,
  children,
}: {
  rotulo: string;
  abas: Aba[];
  ativa: string;
  onMudar: (id: string) => void;
  idBase: string;
  /** Conteúdo do painel da aba ativa. */
  children: ReactNode;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lista = useRef<HTMLDivElement>(null);
  const indice = Math.max(
    0,
    abas.findIndex((a) => a.id === ativa),
  );

  // Um sublinhado só, que anda até a aba ativa.
  const sublinhado = useIndicador<HTMLSpanElement>(lista, () => refs.current[ativa], 'sublinhado', [
    ativa,
    abas.length,
  ]);

  // O painel entra pelo lado para onde se andou (aba à direita: vem da direita).
  const painel = useRef<HTMLDivElement>(null);
  const anterior = useRef(indice);
  useLayoutEffect(() => {
    const lado = Math.sign(indice - anterior.current);
    anterior.current = indice;
    if (!lado) return;
    animar(
      painel.current,
      [
        { opacity: 0, transform: `translateX(${lado * 12}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: EASE_SAIDA },
    );
  }, [indice]);

  const ir = (i: number) => {
    const aba = abas[(i + abas.length) % abas.length];
    if (!aba) return;
    onMudar(aba.id);
    refs.current[aba.id]?.focus();
    refs.current[aba.id]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <div>
      <div
        ref={lista}
        role="tablist"
        aria-label={rotulo}
        className="relative flex snap-x gap-1 overflow-x-auto border-b border-linha [scrollbar-width:thin]"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            ir(indice + 1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            ir(indice - 1);
          } else if (e.key === 'Home') {
            e.preventDefault();
            ir(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            ir(abas.length - 1);
          }
        }}
      >
        {abas.map((a) => {
          const selecionada = a.id === ativa;
          return (
            <button
              key={a.id}
              ref={(el) => {
                refs.current[a.id] = el;
              }}
              id={`${idBase}-aba-${a.id}`}
              type="button"
              role="tab"
              aria-selected={selecionada}
              aria-controls={`${idBase}-painel`}
              tabIndex={selecionada ? 0 : -1}
              onClick={() => onMudar(a.id)}
              className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-2 px-3 text-texto-pequeno whitespace-nowrap transition-colors duration-[var(--duracao-media)] focus-visible:-outline-offset-2 ${
                selecionada
                  ? 'font-semibold text-tinta'
                  : 'font-medium text-tinta-suave hover:text-tinta'
              }`}
            >
              {a.rotulo}
              {a.extra}
            </button>
          );
        })}
        <span
          ref={sublinhado}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-px origin-left bg-petroleo opacity-0 transition-transform duration-[var(--duracao-lenta)] ease-movimento"
        />
      </div>
      <div
        ref={painel}
        id={`${idBase}-painel`}
        role="tabpanel"
        aria-labelledby={`${idBase}-aba-${ativa}`}
        tabIndex={0}
        className="pt-5 focus-visible:outline-offset-4"
      >
        {children}
      </div>
    </div>
  );
}
