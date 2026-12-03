import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert, Card, LinkButton, Loading, PageHeader } from '../../components/ui';
import { usePlan } from '../plans/planApi';
import { useReportSlots } from './reportApi';
import { hojeIsoLocal, situacaoDoPrazo } from './reportUtils';
import { SlotStatusBadge } from './SlotStatusBadge';
import { formatarData } from '../../lib/formatos';

export function PlanReportsPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const plano = usePlan(id);
  const slots = useReportSlots(id, Boolean(id));

  if (plano.isLoading || slots.isLoading) return <Loading />;
  const erro = plano.error ?? slots.error;
  if (erro || !plano.data) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <Alert tone="error">{erro?.message ?? 'Plano não encontrado.'}</Alert>
      </main>
    );
  }

  const { meta, draft } = plano.data;
  const lista = slots.data ?? [];
  const hoje = hojeIsoLocal(new Date(), meta.project?.lab?.timezone);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      {aviso ? (
        <div className="mb-4">
          <Alert tone="success">{aviso}</Alert>
        </div>
      ) : null}

      <PageHeader
        title="Prazos e relatórios"
        subtitle={
          <>
            {draft.title.trim() || 'Plano sem título'}
            {meta.researcher?.full_name ? ` · ${meta.researcher.full_name}` : ''}
          </>
        }
        actions={
          <LinkButton variant="secondary" to={`/planos/${id}`}>
            Voltar ao plano
          </LinkButton>
        }
      />

      <Card>
        <h2 className="text-texto-destaque font-bold">Calendário de entregas ({lista.length})</h2>
        {lista.length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
            Nenhum prazo gerado para este plano ainda. Os prazos são criados na homologação.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-linha">
            {lista.map((slot) => {
              const situacao = situacaoDoPrazo(slot, hoje);
              const acao =
                situacao === 'aberto' || situacao === 'atrasado'
                  ? 'Escrever relatório'
                  : situacao === 'ajuste'
                    ? 'Corrigir e reenviar'
                    : slot.report_id
                      ? 'Ver relatório'
                      : 'Ver prazo';
              return (
                <li
                  key={slot.slot_id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/planos/${id}/relatorios/${slot.slot_id}`}
                      className="text-texto-pequeno font-semibold text-petroleo-link hover:underline"
                    >
                      Período {formatarData(slot.period_start)} a {formatarData(slot.period_end)}
                    </Link>
                    <p className="mt-0.5 text-texto-meta text-tinta-suave">
                      Prazo: {formatarData(slot.due_date)}
                      {slot.submitted_at ? ` · Enviado em ${formatarData(slot.submitted_at)}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SlotStatusBadge situacao={situacao} />
                    <LinkButton
                      variant={
                        situacao === 'aberto' || situacao === 'atrasado' || situacao === 'ajuste'
                          ? 'primary'
                          : 'secondary'
                      }
                      to={`/planos/${id}/relatorios/${slot.slot_id}`}
                    >
                      {acao}
                    </LinkButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </main>
  );
}
