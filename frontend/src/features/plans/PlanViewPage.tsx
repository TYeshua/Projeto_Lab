import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert, Card, LinkButton, Loading, PageHeader, PlanStatusBadge } from '../../components/ui';
import { useActivityProgress, useReportSlots } from '../reports/reportApi';
import { hojeIsoLocal, situacaoDoPrazo } from '../reports/reportUtils';
import { SlotStatusBadge } from '../reports/SlotStatusBadge';
import { usePlan, useUpcomingSlots } from './planApi';
import { PlanView } from './PlanView';
import { StatusChangeCard } from './StatusChangeCard';
import { usePlanRole } from './usePlanRole';
import { formatarData } from '../../lib/formatos';

const FREQUENCIA: Record<string, string> = {
  WEEKLY: 'semanal',
  BIWEEKLY: 'quinzenal',
  MONTHLY: 'mensal',
};
const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

export function PlanViewPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const prazos = useUpcomingSlots(id, plano.data?.meta.status);
  const temRelatorios =
    plano.data?.meta.status === 'APPROVED' ||
    plano.data?.meta.status === 'SUSPENDED' ||
    plano.data?.meta.status === 'COMPLETED';
  const slots = useReportSlots(id, temRelatorios);
  const progresso = useActivityProgress(id, temRelatorios);

  if (plano.isLoading) return <Loading />;
  if (plano.error || !plano.data) {
    return (
      <main className="p-6">
        <Alert tone="error">{plano.error?.message ?? 'Plano não encontrado.'}</Alert>
      </main>
    );
  }
  const { meta, draft } = plano.data;
  const projectLabel = meta.project ? `${meta.project.code} · ${meta.project.title}` : '';
  const podeEditar = papel.dono && (meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION');
  const podeRevisar =
    papel.supervisiona && (meta.status === 'SUBMITTED' || meta.status === 'NEEDS_REVISION');
  const podeMudarSituacao =
    papel.supervisiona && (meta.status === 'APPROVED' || meta.status === 'SUSPENDED');

  const hoje = hojeIsoLocal(new Date(), meta.project?.lab?.timezone);
  const todosSlots = slots.data ?? [];
  const enviados = todosSlots
    .filter((s) => s.report_id !== null)
    .sort((a, b) => b.period_start.localeCompare(a.period_start))
    .slice(0, 5);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      {aviso ? (
        <div className="mb-4">
          <Alert tone="success">{aviso}</Alert>
        </div>
      ) : null}
      <PageHeader
        title={draft.title.trim() || 'Plano sem título'}
        subtitle={
          <>
            {meta.researcher?.full_name ?? ''} · {projectLabel}
          </>
        }
        actions={
          <>
            {podeEditar ? <LinkButton to={`/planos/${id}/editar`}>Editar plano</LinkButton> : null}
            {podeRevisar ? (
              <LinkButton to={`/planos/${id}/revisar`}>Revisar plano</LinkButton>
            ) : null}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <PlanStatusBadge status={meta.status} />
      </div>
      {meta.report_frequency && prazos.data ? (
        <Card className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-texto font-bold">Relatórios</h2>
            <LinkButton variant="secondary" to={`/planos/${id}/relatorios`}>
              Ver todos os prazos
            </LinkButton>
          </div>
          <p className="mt-1 text-texto-pequeno">
            Frequência {FREQUENCIA[meta.report_frequency]}
            {meta.due_weekday !== null ? `, prazo na ${DIAS[meta.due_weekday]}` : ''}
            {meta.due_day_of_month !== null ? `, prazo no dia ${meta.due_day_of_month}` : ''}
            {meta.require_image ? ' · imagem obrigatória' : ''} · {prazos.data.total} relatórios
            previstos.
          </p>
          {prazos.data.proximos.length > 0 ? (
            <p className="mt-1 text-texto-pequeno text-tinta-suave">
              Próximos prazos:{' '}
              {prazos.data.proximos.map((p) => formatarData(p.due_date)).join(', ')}
            </p>
          ) : null}

          {enviados.length > 0 ? (
            <ul className="mt-4 divide-y divide-linha border-t border-linha">
              {enviados.map((s) => (
                <li
                  key={s.slot_id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-texto-pequeno"
                >
                  <Link
                    to={`/planos/${id}/relatorios/${s.slot_id}`}
                    className="font-semibold text-petroleo-link hover:underline"
                  >
                    {formatarData(s.period_start)} a {formatarData(s.period_end)}
                  </Link>
                  <SlotStatusBadge situacao={situacaoDoPrazo(s, hoje)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-texto-pequeno text-tinta-suave">
              Nenhum relatório enviado ainda.
            </p>
          )}
        </Card>
      ) : null}
      {podeMudarSituacao ? <StatusChangeCard planId={id} status={meta.status} /> : null}
      <Card>
        <PlanView
          draft={draft}
          projectLabel={projectLabel}
          progressoPorAtividade={temRelatorios ? progresso.data?.map : undefined}
        />
      </Card>
    </main>
  );
}
