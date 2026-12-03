import type { ReactNode } from 'react';
import { WarningCircle } from './icones';

export interface CampoBaseProps {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Rótulo visualmente oculto (o nome acessível continua). */
  rotuloOculto?: boolean;
}

export function MensagemDeErro({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 text-texto-pequeno font-medium text-atrasado-texto"
    >
      <WarningCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Estrutura de um campo: rótulo em cima, controle, dica e erro embaixo. */
export function Field({
  id,
  label,
  hint,
  error,
  rotuloOculto = false,
  children,
}: CampoBaseProps & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={rotuloOculto ? 'sr-only' : 'text-texto-pequeno font-medium text-tinta'}
      >
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-dica`} className="text-texto-meta text-tinta-suave">
          {hint}
        </p>
      ) : null}
      {error ? <MensagemDeErro id={`${id}-erro`}>{error}</MensagemDeErro> : null}
    </div>
  );
}

/** @deprecated nome da Fase 1C; use Field. */
export const FieldShell = Field;
