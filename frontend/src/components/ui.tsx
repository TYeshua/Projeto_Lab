import type {
  ComponentProps,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { AcademicLevel, PlanStatus } from '../types/domain';
import { ACADEMIC_LEVEL_LABEL } from '../lib/academicLevel';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-petroleo text-sobre-petroleo hover:bg-petroleo-hover disabled:bg-gelo-3',
  secondary:
    'border border-linha-forte bg-gelo-superficie text-tinta hover:bg-gelo-2 disabled:text-tinta-suave',
  danger:
    'border border-atrasado-texto bg-gelo-superficie text-atrasado-texto hover:bg-atrasado-tint',
  ghost: 'text-petroleo-link hover:bg-petroleo-tint',
};

const BUTTON_BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-controle px-4 text-texto-pequeno font-semibold transition-colors disabled:cursor-not-allowed';

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`${BUTTON_BASE} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}

export function LinkButton({
  variant = 'primary',
  className = '',
  ...props
}: LinkProps & { variant?: Variant }) {
  return <Link className={`${BUTTON_BASE} ${VARIANT_CLASSES[variant]} ${className}`} {...props} />;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-painel border border-linha bg-gelo-superficie p-5 sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-titulo-secao font-bold tracking-tight sm:text-titulo-pagina">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-texto-pequeno text-tinta-suave sm:text-texto">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function FieldShell({ id, label, hint, error, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-texto-pequeno font-semibold text-tinta">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-dica`} className="text-texto-meta text-tinta-suave">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={`${id}-erro`}
          className="text-texto-meta font-semibold text-atrasado-texto"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

const INPUT_CLASSES =
  'min-h-11 w-full rounded-controle border border-linha-forte bg-gelo-superficie px-3 text-texto text-tinta placeholder:text-tinta-suave disabled:bg-gelo-2';

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  if (error) return `${id}-erro`;
  if (hint) return `${id}-dica`;
  return undefined;
}

export function TextField({
  id,
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        className={INPUT_CLASSES}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...props}
      />
    </FieldShell>
  );
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  rows = 4,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <textarea
        id={id}
        rows={rows}
        className={`${INPUT_CLASSES} py-2 leading-relaxed`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({
  id,
  label,
  hint,
  error,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        className={INPUT_CLASSES}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  children: ReactNode;
}) {
  const classes = {
    info: 'border-linha bg-petroleo-tint text-petroleo-link',
    success: 'border-petroleo bg-petroleo-tint text-petroleo-link',
    warning: 'border-ajuste-texto bg-ajuste-tint text-ajuste-texto',
    error: 'border-atrasado-texto bg-atrasado-tint text-atrasado-texto',
  }[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-controle border px-4 py-3 text-texto-pequeno ${classes}`}
    >
      {children}
    </div>
  );
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 py-10 text-tinta-suave"
    >
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-pilula border-2 border-linha-forte border-t-petroleo"
      />
      {label}
    </div>
  );
}

const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  DRAFT: 'Rascunho',
  SUBMITTED: 'Aguardando homologação',
  NEEDS_REVISION: 'Ajustes pedidos',
  APPROVED: 'Homologado',
  COMPLETED: 'Concluído',
  SUSPENDED: 'Suspenso',
  CANCELLED: 'Cancelado',
};

const PLAN_STATUS_STYLE: Record<PlanStatus, { classes: string; icon: string }> = {
  DRAFT: { classes: 'bg-gelo-2 text-tinta-suave', icon: '○' },
  SUBMITTED: { classes: 'bg-petroleo-tint text-petroleo-link', icon: '•' },
  NEEDS_REVISION: { classes: 'bg-ajuste-tint text-ajuste-texto', icon: '!' },
  APPROVED: { classes: 'bg-petroleo-hover text-sobre-petroleo', icon: '✓' },
  COMPLETED: { classes: 'border border-petroleo text-petroleo-link', icon: '✓' },
  SUSPENDED: { classes: 'bg-gelo-3 text-tinta', icon: '‖' },
  CANCELLED: { classes: 'bg-atrasado-tint text-atrasado-texto', icon: '×' },
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const style = PLAN_STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pilula px-2.5 py-1 text-texto-meta font-semibold whitespace-nowrap ${style.classes}`}
    >
      <span aria-hidden="true">{style.icon}</span>
      {PLAN_STATUS_LABEL[status]}
    </span>
  );
}

export function AcademicLevelBadge({ level }: { level: AcademicLevel | null | undefined }) {
  if (!level) return null;
  return (
    <span className="inline-flex items-center rounded-pilula bg-gelo-2 px-2 py-0.5 text-texto-meta font-semibold text-tinta-suave whitespace-nowrap">
      {ACADEMIC_LEVEL_LABEL[level]}
    </span>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className="h-2.5 w-full overflow-hidden rounded-pilula bg-gelo-3"
    >
      <div className="h-full rounded-pilula bg-petroleo" style={{ width: `${clamped}%` }} />
    </div>
  );
}
