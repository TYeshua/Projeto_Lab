import { iniciais } from './estilos';

export function Avatar({
  nome,
  tamanho = 'medio',
  tom = 'gelo',
}: {
  nome: string;
  tamanho?: 'pequeno' | 'medio' | 'grande';
  tom?: 'gelo' | 'petroleo';
}) {
  const dim =
    tamanho === 'pequeno'
      ? 'size-7 text-texto-meta'
      : tamanho === 'grande'
        ? 'size-20 text-titulo-secao'
        : 'size-9 text-texto-pequeno';
  const cor = tom === 'petroleo' ? 'bg-petroleo-tint text-petroleo-link' : 'bg-gelo-3 text-tinta';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-pilula font-semibold ${dim} ${cor}`}
    >
      {iniciais(nome)}
    </span>
  );
}
