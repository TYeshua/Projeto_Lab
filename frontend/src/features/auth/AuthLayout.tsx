import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GradeDePrazos, Logo, usePageTitle } from '../../components';
import type { PrazoGrade } from '../../components/logicaDaGrade';
import { FRASE_DO_PRODUTO } from '../../lib/marca';
import type { ReportStatus } from '../../types/domain';

/**
 * Grade decorativa da tela de entrada: um padrão fixo de 30 semanas (sem nomes nem números),
 * com a maior parte validada, um ajuste, um aguardando, a vez e as semanas futuras.
 */
const PADRAO: (ReportStatus | null | 'vez' | 'futuro')[] = [
  ...Array<ReportStatus>(11).fill('VALIDATED'),
  'NEEDS_ADJUSTMENT',
  ...Array<ReportStatus>(5).fill('VALIDATED'),
  'SUBMITTED',
  'vez',
  ...Array<'futuro'>(11).fill('futuro'),
];
const HOJE_DECORATIVO = '2026-12-02';
const PRAZOS_DECORATIVOS: PrazoGrade[] = PADRAO.map((s, i) => {
  // Semana i começa 18 semanas antes da semana "da vez" (30 nov.).
  const inicio = new Date(Date.UTC(2026, 10, 30) + (i - 18) * 7 * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const mais = (n: number) => iso(new Date(inicio.getTime() + n * 86_400_000));
  return {
    slot_id: `decorativo-${i}`,
    period_start: iso(inicio),
    period_end: mais(6),
    due_date: mais(4),
    report_status: s === 'vez' || s === 'futuro' ? null : s,
  };
});

/**
 * Tela dividida das páginas de entrada: 5/12 em petróleo escuro (marca, frase do produto e
 * a grade de prazos decorativa) e 7/12 em gelo com o formulário (até 400 px). No celular,
 * uma faixa petróleo curta com a marca e a frase, e o formulário abaixo.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  usePageTitle(title);
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-12">
      <aside className="bg-faixa-escura text-sobre-petroleo lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div className="px-4 pt-5 pb-6 lg:p-0">
          <Link
            to="/entrar"
            aria-label="lab-manager, ir para a entrada"
            className="inline-flex rounded-controle focus-visible:outline-pessego"
          >
            <Logo />
          </Link>
          <p className="mt-4 max-w-[26ch] font-serif text-texto-destaque font-medium text-sobre-petroleo lg:mt-16 lg:text-titulo-pagina-lg lg:leading-tight">
            {FRASE_DO_PRODUTO}
          </p>
        </div>
        <div className="hidden lg:block">
          <GradeDePrazos prazos={PRAZOS_DECORATIVOS} hoje={HOJE_DECORATIVO} variante="decorativa" />
        </div>
      </aside>
      <main className="flex flex-1 justify-center px-4 pt-8 pb-16 lg:col-span-7 lg:items-center lg:px-8">
        <div className="w-full max-w-[400px]">
          <h1 className="titulo-pagina text-tinta">{title}</h1>
          {subtitle ? <div className="mt-2 text-texto text-tinta-suave">{subtitle}</div> : null}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
