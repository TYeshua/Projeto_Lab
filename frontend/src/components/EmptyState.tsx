import type { ReactNode } from 'react';

/**
 * Estado vazio: uma frase do que é a tela, uma frase do próximo passo e uma ação.
 * Sem ilustração.
 */
export function EmptyState({
  titulo,
  descricao,
  acao,
}: {
  titulo: string;
  descricao?: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <div className="rounded-painel border border-dashed border-linha-forte/60 px-5 py-7">
      <p className="font-medium text-tinta">{titulo}</p>
      {descricao ? (
        <p className="medida mt-1 text-texto-pequeno text-tinta-suave">{descricao}</p>
      ) : null}
      {acao ? <div className="mt-4 flex flex-wrap gap-2">{acao}</div> : null}
    </div>
  );
}
