import type { CSSProperties } from 'react';
import { formatarPercentual } from '../lib/formatos';

/** Progresso 0–100: trilho gelo-3, preenchimento petróleo (progresso é dado, não ação). */
export function BarraProgresso({
  valor,
  label,
  mostrarValor = false,
}: {
  valor: number;
  label: string;
  mostrarValor?: boolean;
}) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v)}
        aria-valuetext={formatarPercentual(v)}
        className="h-1.5 w-full overflow-hidden rounded-pilula bg-gelo-3"
      >
        <div
          className="h-full w-(--valor) rounded-pilula bg-petroleo transition-[width] duration-700 ease-saida starting:w-0"
          style={{ '--valor': `${v}%` } as CSSProperties}
        />
      </div>
      {mostrarValor ? (
        <span className="dado w-12 shrink-0 text-right text-texto-meta text-tinta">
          {formatarPercentual(v)}
        </span>
      ) : null}
    </div>
  );
}
