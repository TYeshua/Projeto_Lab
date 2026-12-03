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
  primary: 'bg-accent text-white hover:bg-accent-dark disabled:bg-slate-400',
  secondary: 'border border-slate-300 bg-white text-ink hover:bg-slate-50 disabled:text-slate-400',
  danger: 'border border-late bg-white text-late-ink hover:bg-late-soft',
  ghost: 'text-accent hover:bg-accent-soft',
};

const BUTTON_BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed';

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
    <section className={`rounded-2xl border border-line bg-white p-5 sm:p-6 ${className}`}>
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
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted sm:text-base">{subtitle}</p> : null}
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
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-dica`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-erro`} className="text-xs font-semibold text-late-ink" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const INPUT_CLASSES =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-ink placeholder:text-slate-500 disabled:bg-slate-100';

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
    info: 'border-accent-soft bg-accent-soft/50 text-accent-dark',
    success: 'border-accent-dark bg-accent-soft text-accent-dark',
    warning: 'border-warn bg-warn-soft text-warn-ink',
    error: 'border-late bg-late-soft text-late-ink',
  }[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm ${classes}`}
    >
      {children}
    </div>
  );
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 py-10 text-muted">
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-accent"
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
  DRAFT: { classes: 'bg-slate-100 text-slate-700', icon: '○' },
  SUBMITTED: { classes: 'bg-accent-soft text-accent-dark', icon: '•' },
  NEEDS_REVISION: { classes: 'bg-warn-soft text-warn-ink', icon: '!' },
  APPROVED: { classes: 'bg-accent-dark text-white', icon: '✓' },
  COMPLETED: { classes: 'border border-accent-dark text-accent-dark', icon: '✓' },
  SUSPENDED: { classes: 'bg-slate-200 text-slate-800', icon: '‖' },
  CANCELLED: { classes: 'bg-late-soft text-late-ink', icon: '×' },
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const style = PLAN_STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${style.classes}`}
    >
      <span aria-hidden="true">{style.icon}</span>
      {PLAN_STATUS_LABEL[status]}
    </span>
  );
}

export function AcademicLevelBadge({ level }: { level: AcademicLevel | null | undefined }) {
  if (!level) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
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
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${clamped}%` }} />
    </div>
  );
}
