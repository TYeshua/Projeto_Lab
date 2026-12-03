import type { TextareaHTMLAttributes } from 'react';
import { CLASSES_CONTROLE, describedBy } from './estilos';
import { Field, type CampoBaseProps } from './Field';

export function TextAreaField({
  id,
  label,
  hint,
  error,
  rotuloOculto,
  rows = 4,
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & CampoBaseProps) {
  return (
    <Field id={id} label={label} hint={hint} error={error} rotuloOculto={rotuloOculto}>
      <textarea
        id={id}
        rows={rows}
        className={`${CLASSES_CONTROLE} py-2.5 leading-relaxed ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...props}
      />
    </Field>
  );
}
