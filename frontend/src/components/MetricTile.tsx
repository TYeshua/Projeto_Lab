import type { ReactNode } from 'react';
import { Panel } from './Panel';
import { IconeStatus } from './StatusTag';

/**
 * Cartão de métrica: rótulo, valor grande em Mono, meta, situação com ícone e texto e o n.
 * `atingiu` null significa "sem dados suficientes".
 */
export function MetricTile({
  rotulo,
  valor,
  meta,
  atingiu,
  n,
  detalhe,
}: {
  rotulo: string;
  valor: string;
  meta: string;
  atingiu: boolean | null;
  n: number;
  detalhe?: ReactNode;
}) {
  const situacao =
    atingiu === null
      ? { texto: 'Sem dados suficientes', icone: 'Circle' as const, cor: 'text-tinta-suave' }
      : atingiu
        ? { texto: 'Meta atingida', icone: 'CheckCircle' as const, cor: 'text-petroleo-link' }
        : { texto: 'Abaixo da meta', icone: 'XCircle' as const, cor: 'text-atrasado-texto' };
  return (
    <Panel as="div" className="flex flex-col gap-2">
      <h3 className="text-texto-pequeno font-medium text-tinta">{rotulo}</h3>
      <p className="dado text-numero-grande font-medium text-tinta">{valor}</p>
      <p className="text-texto-meta text-tinta-suave">{meta}</p>
      <p className={`flex items-center gap-1.5 text-texto-meta font-medium ${situacao.cor}`}>
        <IconeStatus nome={situacao.icone} size={16} />
        {situacao.texto}
      </p>
      <p className="text-texto-meta text-tinta-suave">
        n = <span className="dado">{n}</span>
        {detalhe ? <> · {detalhe}</> : null}
      </p>
    </Panel>
  );
}
