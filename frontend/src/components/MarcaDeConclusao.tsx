/** Os quatro estados da marca. */
export type SituacaoDaMarca = 'pendente' | 'andamento' | 'feito' | 'falhou';

/**
 * Marca de conclusão que muda de forma no lugar: anel tracejado (pendente) → arco girando
 * (andamento) → os traços se fundem num anel cheio e o visto se desenha (feito), ou um X
 * (falhou). Só desenho: quem usa dá o nome acessível ao botão ou ao texto ao lado.
 */
export function MarcaDeConclusao({
  situacao,
  tamanho = 20,
  className = '',
}: {
  situacao: SituacaoDaMarca;
  tamanho?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={tamanho}
      height={tamanho}
      data-situacao={situacao}
      className={`marca-de-conclusao shrink-0 overflow-visible ${className}`}
    >
      <g className="marca-giro">
        <circle className="marca-fundo" cx="12" cy="12" r="9.25" />
        <circle
          className="marca-anel"
          cx="12"
          cy="12"
          r="9.25"
          pathLength={100}
          transform="rotate(-90 12 12)"
        />
      </g>
      <path className="marca-visto" d="M7.75 12.4 10.6 15.25 16.5 9.1" pathLength={1} />
      <path className="marca-x" d="M9 9l6 6M15 9l-6 6" pathLength={1} />
    </svg>
  );
}
