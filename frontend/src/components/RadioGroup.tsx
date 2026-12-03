import type { ReactNode } from 'react';
import { MensagemDeErro } from './Field';

export interface OpcaoRadio<T extends string> {
  valor: T;
  rotulo: ReactNode;
  dica?: ReactNode;
}

/** Grupo de opções exclusivas: fieldset + legend, cada opção com alvo de 44 px. */
export function RadioGroup<T extends string>({
  nome,
  legenda,
  opcoes,
  valor,
  onChange,
  error,
  horizontal = false,
}: {
  nome: string;
  legenda: string;
  opcoes: OpcaoRadio<T>[];
  valor: T;
  onChange: (valor: T) => void;
  error?: string;
  horizontal?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={error ? `${nome}-erro` : undefined}>
      <legend className="mb-1 text-texto-pequeno font-medium text-tinta">{legenda}</legend>
      <div className={horizontal ? 'flex flex-wrap gap-x-6' : 'flex flex-col'}>
        {opcoes.map((o) => {
          const id = `${nome}-${o.valor}`;
          return (
            <label
              key={o.valor}
              htmlFor={id}
              className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5"
            >
              <input
                id={id}
                type="radio"
                name={nome}
                value={o.valor}
                checked={valor === o.valor}
                onChange={() => onChange(o.valor)}
                className="mt-0.5 size-5 shrink-0 cursor-pointer appearance-none rounded-pilula border border-linha-forte bg-gelo-superficie transition-[border-width] duration-[var(--duracao-rapida)] checked:border-[6px] checked:border-petroleo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
              />
              <span className="flex flex-col">
                <span className="text-texto-pequeno text-tinta">{o.rotulo}</span>
                {o.dica ? <span className="text-texto-meta text-tinta-suave">{o.dica}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
      {error ? <MensagemDeErro id={`${nome}-erro`}>{error}</MensagemDeErro> : null}
    </fieldset>
  );
}
