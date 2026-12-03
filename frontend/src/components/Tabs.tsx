import { useRef, type ReactNode } from 'react';

export interface Aba {
  id: string;
  rotulo: ReactNode;
  /** Texto extra (ex.: contagem de comentários) depois do rótulo. */
  extra?: ReactNode;
}

/**
 * Abas (padrão WAI-ARIA, ativação automática): setas esquerda/direita, Home e End;
 * só a aba ativa entra na ordem do Tab. Sublinhado de 2 px petróleo no item ativo.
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
  const indice = Math.max(
    0,
    abas.findIndex((a) => a.id === ativa),
  );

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
        role="tablist"
        aria-label={rotulo}
        className="flex snap-x gap-1 overflow-x-auto border-b border-linha [scrollbar-width:thin]"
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
              className={`-mb-px inline-flex min-h-11 shrink-0 snap-start items-center gap-2 border-b-2 px-3 text-texto-pequeno whitespace-nowrap transition-colors duration-[var(--duracao-media)] focus-visible:-outline-offset-2 ${
                selecionada
                  ? 'border-petroleo font-semibold text-tinta'
                  : 'border-transparent font-medium text-tinta-suave hover:text-tinta'
              }`}
            >
              {a.rotulo}
              {a.extra}
            </button>
          );
        })}
      </div>
      <div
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
