/** Contador em pílula, número em Mono. Pêssego só na navegação (o que é "sua vez"). */
export function CountBadge({
  valor,
  tom = 'neutro',
  rotulo,
}: {
  valor: number;
  tom?: 'navegacao' | 'neutro';
  /** Texto para leitores de tela, ex.: "21 relatórios aguardando". */
  rotulo?: string;
}) {
  const classes = tom === 'navegacao' ? 'bg-pessego text-sobre-pessego' : 'bg-gelo-3 text-tinta';
  return (
    <span
      className={`dado inline-flex min-w-6 items-center justify-center rounded-pilula px-1.5 text-texto-meta font-medium ${classes}`}
    >
      <span aria-hidden={rotulo ? true : undefined}>{valor}</span>
      {rotulo ? <span className="sr-only">{rotulo}</span> : null}
    </span>
  );
}
