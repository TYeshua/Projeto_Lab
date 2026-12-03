import type { ReactNode } from 'react';

export interface Coluna<T> {
  chave: string;
  titulo: string;
  /** Números à direita, em Mono. */
  numerico?: boolean;
  render: (linha: T) => ReactNode;
  /** Coluna principal: no celular vira o título do item. */
  principal?: boolean;
}

/**
 * Tabela para comparação: cabeçalho fixo gelo-2, números à direita em Mono, sem zebra,
 * <caption> visualmente oculto e scope nos cabeçalhos. Abaixo de 768 px a mesma tabela
 * vira uma lista "chave: valor" por item (sem rolagem lateral e sem DOM duplicado).
 */
export function DataTable<T>({
  legenda,
  colunas,
  linhas,
  chave,
  vazio,
}: {
  legenda: string;
  colunas: Coluna<T>[];
  linhas: T[];
  chave: (linha: T) => string;
  vazio?: ReactNode;
}) {
  if (linhas.length === 0 && vazio) return <>{vazio}</>;
  return (
    <div className="tabela-responsiva">
      <table className="w-full border-collapse text-left text-texto-pequeno">
        <caption className="sr-only">{legenda}</caption>
        <thead className="sticky top-0 z-10 bg-gelo-2">
          <tr>
            {colunas.map((c) => (
              <th
                key={c.chave}
                scope="col"
                className={`border-b border-linha px-3 py-2.5 text-texto-meta font-medium text-tinta-suave ${
                  c.numerico ? 'text-right' : ''
                }`}
              >
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={chave(linha)} className="border-b border-linha">
              {colunas.map((c) =>
                c.principal ? (
                  <th
                    key={c.chave}
                    scope="row"
                    data-rotulo={c.titulo}
                    className="px-3 py-3 text-left font-medium text-tinta"
                  >
                    {c.render(linha)}
                  </th>
                ) : (
                  <td
                    key={c.chave}
                    data-rotulo={c.titulo}
                    className={`px-3 py-3 text-tinta ${c.numerico ? 'dado text-right' : ''}`}
                  >
                    {c.render(linha)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
