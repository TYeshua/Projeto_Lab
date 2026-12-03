import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Card, LinkButton, Loading, PageHeader } from '../../components/ui';
import { usePlan } from '../plans/planApi';
import { usePlanRole } from '../plans/usePlanRole';
import { useReportBySlot, useReportSlots, useResubmitReport, useSubmitReport } from './reportApi';
import { ReportForm, type ReportFormSubmitData } from './ReportForm';
import { hojeIsoLocal, situacaoDoPrazo } from './reportUtils';
import { ReportViewSection } from './ReportViewSection';
import { SlotStatusBadge } from './SlotStatusBadge';
import { formatarData } from '../../lib/formatos';

export function ReportSlotPage() {
  const { id = '', slotId = '' } = useParams();
  const navigate = useNavigate();
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const slots = useReportSlots(id, Boolean(id));
  const relatorio = useReportBySlot(slotId);
  const enviar = useSubmitReport(id);
  const reenviar = useResubmitReport(id);

  if (plano.isLoading || slots.isLoading || relatorio.isLoading) return <Loading />;
  const erro = plano.error ?? slots.error ?? relatorio.error;
  if (erro || !plano.data) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <Alert tone="error">{erro?.message ?? 'Plano não encontrado.'}</Alert>
      </main>
    );
  }

  const slot = (slots.data ?? []).find((s) => s.slot_id === slotId);
  if (!slot) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <Alert tone="error">Prazo de relatório não encontrado neste plano.</Alert>
        <div className="mt-4">
          <LinkButton variant="secondary" to={`/planos/${id}/relatorios`}>
            Voltar para a lista de prazos
          </LinkButton>
        </div>
      </main>
    );
  }

  const { meta, draft } = plano.data;
  const hoje = hojeIsoLocal(new Date(), meta.project?.lab?.timezone);
  const situacao = situacaoDoPrazo(slot, hoje);
  const existing = relatorio.data ?? null;

  const podeEnviarNovo =
    papel.dono && meta.status === 'APPROVED' && !existing && slot.period_start <= hoje;

  const podeReenviar = papel.dono && existing !== null && existing.status === 'NEEDS_ADJUSTMENT';

  const mostrarFormulario = podeEnviarNovo || podeReenviar;

  async function handleFormSubmit(data: ReportFormSubmitData): Promise<void> {
    if (podeReenviar && existing) {
      await reenviar.mutateAsync({
        reportId: existing.id,
        slotId: slot!.slot_id,
        didText: data.didText,
        blockedText: data.blockedText,
        nextText: data.nextText,
        activities: data.activities,
        evidences: data.evidences,
        removedStoragePaths: data.removedStoragePaths,
      });
      navigate(`/planos/${id}/relatorios`, {
        replace: true,
        state: { aviso: 'Relatório reenviado para revisão.' },
      });
      return;
    }

    await enviar.mutateAsync({
      slotId: slot!.slot_id,
      reportId: data.reportId,
      didText: data.didText,
      blockedText: data.blockedText,
      nextText: data.nextText,
      activities: data.activities,
      evidences: data.evidences,
      composeSeconds: data.composeSeconds,
    });
    navigate(`/planos/${id}/relatorios`, {
      replace: true,
      state: { aviso: 'Relatório enviado com sucesso.' },
    });
  }

  const mutationError = enviar.error?.message ?? reenviar.error?.message ?? null;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <PageHeader
        title={
          podeReenviar
            ? 'Corrigir e reenviar relatório'
            : podeEnviarNovo
              ? 'Escrever relatório'
              : 'Relatório do período'
        }
        subtitle={
          <>
            {draft.title.trim() || 'Plano sem título'} · Período {formatarData(slot.period_start)} a{' '}
            {formatarData(slot.period_end)}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {papel.supervisiona && existing && existing.status === 'SUBMITTED' ? (
              <LinkButton to={`/revisoes/${existing.id}`}>Revisar relatório</LinkButton>
            ) : null}
            <LinkButton variant="secondary" to={`/planos/${id}/relatorios`}>
              Todos os prazos
            </LinkButton>
          </div>
        }
      />

      {mostrarFormulario ? (
        <ReportForm
          planId={id}
          slotId={slot.slot_id}
          planStartDate={draft.start_date}
          periodStart={slot.period_start}
          periodEnd={slot.period_end}
          dueDate={slot.due_date}
          requireImage={meta.require_image}
          scheduleActivities={draft.activities}
          existingReport={existing}
          submitting={enviar.isPending || reenviar.isPending}
          submitError={mutationError}
          onSubmitReport={handleFormSubmit}
        />
      ) : existing ? (
        <ReportViewSection report={existing} />
      ) : (
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <SlotStatusBadge situacao={situacao} />
            <span className="text-texto-pequeno text-tinta-suave">
              Prazo: {formatarData(slot.due_date)}
            </span>
          </div>
          <p className="mt-3 text-texto-pequeno text-tinta">
            {situacao === 'futuro'
              ? `Este período começa em ${formatarData(slot.period_start)}. O envio será liberado a partir dessa data.`
              : 'Ainda não há relatório enviado para este prazo.'}
          </p>
        </Card>
      )}
    </main>
  );
}
