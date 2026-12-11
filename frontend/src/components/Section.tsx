import { useId, type ReactNode } from 'react';

/** Seção da página: divisória acima, título de 20 px, ação opcional à direita. */
export function Section({
  titulo,
  descricao,
  acao,
  ajuda,
  children,
  primeira = false,
  id,
  nivel = 2,
  className = '',
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  acao?: ReactNode;
  /** Fase 2B (H8): botão "?" de ajuda, ao lado do título. */
  ajuda?: ReactNode;
  children?: ReactNode;
  /** A primeira seção da página não tem divisória acima. */
  primeira?: boolean;
  id?: string;
  nivel?: 2 | 3;
  className?: string;
}) {
  const auto = useId();
  const tituloId = id ?? `secao-${auto}`;
  const H = nivel === 2 ? 'h2' : 'h3';
  return (
    <section
      aria-labelledby={tituloId}
      className={`${primeira ? '' : 'mt-10 border-t border-linha pt-6'} ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <H
              id={tituloId}
              className={
                nivel === 2
                  ? 'text-titulo-secao font-semibold text-tinta'
                  : 'text-texto-destaque font-semibold text-tinta'
              }
            >
              {titulo}
            </H>
            {ajuda}
          </div>
          {descricao ? (
            <p className="medida mt-1 text-texto-pequeno text-tinta-suave">{descricao}</p>
          ) : null}
        </div>
        {acao ? <div className="flex flex-wrap items-center gap-2">{acao}</div> : null}
      </div>
      {children}
    </section>
  );
}
