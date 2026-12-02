import { useLocation, useParams } from 'react-router-dom';
import { Alert, Card, LinkButton, Loading, PageHeader, PlanStatusBadge } from '../../components/ui';
import { usePlan, useUpcomingSlots } from './planApi';
import { StatusChangeCard } from './StatusChangeCard';
import { PlanView } from './PlanView';
import { usePlanRole } from './usePlanRole';

const FREQUENCIA: Record<string, string> = {
  WEEKLY: 'semanal',
  BIWEEKLY: 'quinzenal',
  MONTHLY: 'mensal',
};
const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

function dataBr(iso: string) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

export function PlanViewPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const prazos = useUpcomingSlots(id, plano.data?.meta.status);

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
          <h2 className="text-base font-bold">Relatórios</h2>
          <p className="mt-1 text-sm">
            Frequência {FREQUENCIA[meta.report_frequency]}
            {meta.due_weekday !== null ? `, prazo na ${DIAS[meta.due_weekday]}` : ''}
            {meta.due_day_of_month !== null ? `, prazo no dia ${meta.due_day_of_month}` : ''}
            {meta.require_image ? ' · imagem obrigatória' : ''} · {prazos.data.total} relatórios
            previstos.
          </p>
          {prazos.data.proximos.length > 0 ? (
            <p className="mt-1 text-sm text-muted">
              Próximos prazos: {prazos.data.proximos.map((p) => dataBr(p.due_date)).join(', ')}
            </p>
          ) : null}
        </Card>
      ) : null}
      {podeMudarSituacao ? <StatusChangeCard planId={id} status={meta.status} /> : null}
      <Card>
        <PlanView draft={draft} projectLabel={projectLabel} />
      </Card>
    </main>
  );
}
