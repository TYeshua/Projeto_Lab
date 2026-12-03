/** Bloco estático com a forma do conteúdo final (sem brilho passando). */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block rounded-selo bg-gelo-3 ${className}`} />;
}

/**
 * Estado de carregamento de uma tela ou seção: blocos com a forma do conteúdo e um texto
 * para leitores de tela. O spinner fica só para ações de botão.
 */
export function Carregando({
  rotulo = 'Carregando…',
  forma = 'lista',
  linhas = 4,
}: {
  rotulo?: string;
  forma?: 'lista' | 'pagina' | 'painel';
  linhas?: number;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="w-full">
      <span className="sr-only">{rotulo}</span>
      {forma === 'pagina' ? (
        <div aria-hidden="true">
          <div className="bg-faixa px-4 py-6 lg:px-8 lg:py-8">
            <Skeleton className="h-3 w-40 bg-sobre-petroleo-suave/30" />
            <Skeleton className="mt-3 h-8 w-72 max-w-full bg-sobre-petroleo-suave/30" />
          </div>
          <div className="mx-auto max-w-[1200px] px-4 pt-8 lg:px-8">
            <ListaFalsa linhas={linhas} />
          </div>
        </div>
      ) : forma === 'painel' ? (
        <div aria-hidden="true" className="rounded-painel border border-linha p-5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="mt-4 h-3 w-full" />
          <Skeleton className="mt-2 h-3 w-4/5" />
        </div>
      ) : (
        <ListaFalsa linhas={linhas} />
      )}
    </div>
  );
}

function ListaFalsa({ linhas }: { linhas: number }) {
  return (
    <div aria-hidden="true" className="border-y border-linha">
      {Array.from({ length: linhas }, (_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 border-b border-linha px-3 py-4 last:border-b-0"
        >
          <div className="flex-1">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="mt-2 h-3 w-3/5" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  );
}

/** @deprecated "Loading" da Fase 1C; use Carregando. */
export function Loading({ label }: { label?: string }) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 lg:px-8">
      <Carregando rotulo={label} />
    </div>
  );
}
