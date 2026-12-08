import type { ComponentProps, ReactNode } from 'react';
import { describedBy } from './estilos';
import { MensagemDeErro } from './Field';
import { Check } from './icones';

/** Caixa de seleção com alvo de 44 px na linha inteira e marca desenhada. */
export function Checkbox({
  id,
  label,
  hint,
  error,
  className = '',
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
        <span className="relative mt-0.5 inline-flex size-5 shrink-0">
          <input
            id={id}
            type="checkbox"
            className="peer size-5 cursor-pointer appearance-none rounded-selo border border-linha-forte bg-gelo-superficie transition-colors duration-[var(--duracao-rapida)] checked:border-petroleo checked:bg-petroleo focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco disabled:cursor-not-allowed disabled:bg-gelo-2"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, hint, error)}
            {...props}
          />
          <Check
            size={14}
            weight="bold"
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] left-[3px] scale-50 text-sobre-acao opacity-0 transition-[opacity,scale] duration-[var(--duracao-media)] ease-saida peer-checked:scale-100 peer-checked:opacity-100"
          />
        </span>
        <span className="text-texto-pequeno text-tinta">{label}</span>
      </label>
      {hint ? (
        <p id={`${id}-dica`} className="pl-8 text-texto-meta text-tinta-suave">
          {hint}
        </p>
      ) : null}
      {error ? <MensagemDeErro id={`${id}-erro`}>{error}</MensagemDeErro> : null}
    </div>
  );
}
