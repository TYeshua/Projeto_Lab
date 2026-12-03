import type { InputHTMLAttributes } from 'react';
import { CLASSES_CONTROLE, describedBy } from './estilos';
import { Field, type CampoBaseProps } from './Field';

export function TextField({
  id,
  label,
  hint,
  error,
  rotuloOculto,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & CampoBaseProps) {
  return (
    <Field id={id} label={label} hint={hint} error={error} rotuloOculto={rotuloOculto}>
      <input
        id={id}
        className={`${CLASSES_CONTROLE} ${props.type === 'date' || props.type === 'number' ? 'dado' : ''} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...props}
      />
    </Field>
  );
}
