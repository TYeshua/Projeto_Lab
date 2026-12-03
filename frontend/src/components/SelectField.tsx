import type { SelectHTMLAttributes } from 'react';
import { CLASSES_CONTROLE, describedBy } from './estilos';
import { Field, type CampoBaseProps } from './Field';
import { CaretDown } from './icones';

/** Select nativo (melhor no celular) com seta própria. */
export function SelectField({
  id,
  label,
  hint,
  error,
  rotuloOculto,
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & CampoBaseProps) {
  return (
    <Field id={id} label={label} hint={hint} error={error} rotuloOculto={rotuloOculto}>
      <div className="relative">
        <select
          id={id}
          className={`${CLASSES_CONTROLE} cursor-pointer appearance-none pr-10 ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...props}
        >
          {children}
        </select>
        <CaretDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-tinta-suave"
        />
      </div>
    </Field>
  );
}
