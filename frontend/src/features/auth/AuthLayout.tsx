import type { ReactNode } from 'react';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-4 py-10 sm:py-16">
      <div className="rounded-painel border border-linha bg-gelo-superficie p-6 sm:p-8">
        <h1 className="text-titulo-secao font-bold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-texto-pequeno text-tinta-suave">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
