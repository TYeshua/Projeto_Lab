import type { ReactNode } from 'react';

/** Interruptor liga/desliga (role="switch"), com o rótulo clicável e alvo de 44 px. */
export function Switch({
  id,
  label,
  hint,
  ligado,
  onChange,
  disabled,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  ligado: boolean;
  onChange: (ligado: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex min-h-11 items-start justify-between gap-4 py-2">
      <span className="flex flex-col">
        <label htmlFor={id} className="cursor-pointer text-texto-pequeno font-medium text-tinta">
          {label}
        </label>
        {hint ? (
          <span id={`${id}-dica`} className="text-texto-meta text-tinta-suave">
            {hint}
          </span>
        ) : null}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-describedby={hint ? `${id}-dica` : undefined}
        disabled={disabled}
        onClick={() => onChange(!ligado)}
        className={`group relative inline-flex h-7 w-12 shrink-0 items-center rounded-pilula border transition-colors duration-[var(--duracao-rapida)] disabled:cursor-not-allowed disabled:opacity-60 ${
          ligado ? 'border-petroleo bg-petroleo' : 'border-linha-forte bg-gelo-3'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-pilula bg-gelo-superficie transition-[translate,width] duration-[var(--duracao-lenta)] ease-[cubic-bezier(0.34,1.4,0.64,1)] group-enabled:group-active:w-6 ${
            ligado ? 'translate-x-6 group-enabled:group-active:translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}
