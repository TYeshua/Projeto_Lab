import { APP_NAME } from '../lib/marca';

/**
 * Marca: grade 3 × 3 de quadrados com cantos de 1 px (sete na cor do texto, um petróleo
 * claro e um pêssego, "a vez") e o nome em Plex Mono 500, minúsculo.
 */
export function MarcaGrade({
  tamanho = 20,
  sobre = 'faixa',
}: {
  tamanho?: number;
  sobre?: 'faixa' | 'gelo';
}) {
  const cor = sobre === 'faixa' ? 'var(--sobre-petroleo)' : 'var(--tinta)';
  const passo = 7;
  return (
    <svg
      aria-hidden="true"
      width={tamanho}
      height={tamanho}
      viewBox="0 0 20 20"
      className="shrink-0"
    >
      {Array.from({ length: 9 }, (_, i) => {
        const x = (i % 3) * passo;
        const y = Math.floor(i / 3) * passo;
        const fill = i === 7 ? 'var(--pessego)' : i === 8 ? 'var(--petroleo-tint)' : cor;
        return <rect key={i} x={x} y={y} width={6} height={6} rx={1} fill={fill} />;
      })}
    </svg>
  );
}

export function Logo({
  sobre = 'faixa',
  soIcone = false,
  tamanho = 20,
}: {
  sobre?: 'faixa' | 'gelo';
  soIcone?: boolean;
  tamanho?: number;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <MarcaGrade tamanho={tamanho} sobre={sobre} />
      {soIcone ? (
        <span className="sr-only" translate="no">
          {APP_NAME}
        </span>
      ) : (
        <span
          translate="no"
          className={`font-mono text-texto font-medium tracking-tight ${
            sobre === 'faixa' ? 'text-sobre-petroleo' : 'text-tinta'
          }`}
        >
          {APP_NAME}
        </span>
      )}
    </span>
  );
}
