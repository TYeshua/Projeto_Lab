import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  LinkButton,
  Loading,
  PageHeader,
  TextAreaField,
} from '../../components/ui';
import type { ReviewAction } from '../../types/domain';
import { useReportDetail, useReviewQueue, useReviewReport } from './reportApi';

import { ReportViewSection } from './ReportViewSection';
import { formatarData } from '../../lib/formatos';

export function ReportReviewPage() {
  const { reportId = '' } = useParams();
  const navigate = useNavigate();
  const relatorio = useReportDetail(reportId);
  const fila = useReviewQueue();
  const revisar = useReviewReport();

  const [comment, setComment] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  if (relatorio.isLoading) return <Loading />;
  if (relatorio.error || !relatorio.data) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <Alert tone="error">{relatorio.error?.message ?? 'Relatório não encontrado.'}</Alert>
        <div className="mt-4">
          <LinkButton variant="secondary" to="/revisoes">
            Voltar para a fila de revisão
          </LinkButton>
        </div>
      </main>
    );
  }

  const report = relatorio.data;
  const podeDecidir = report.status === 'SUBMITTED';

  async function handleAction(action: ReviewAction): Promise<void> {
    setLocalError(null);
    const trimmed = comment.trim();
    if ((action === 'REQUEST_ADJUSTMENT' || action === 'FLAG_SCOPE') && trimmed.length === 0) {
      setLocalError(
        action === 'REQUEST_ADJUSTMENT'
          ? 'Escreva um comentário explicando o ajuste pedido.'
          : 'Escreva um comentário explicando o desvio de escopo sinalizado.',
      );
      return;
    }

    const restantes = (fila.data ?? []).filter((item) => item.id !== report.id);
    await revisar.mutateAsync({
      reportId: report.id,
      planId: report.plan_id,
      slotId: report.slot_id,
      action,
      comment: trimmed,
    });
    setComment('');

    const proximo = restantes[0];
    if (proximo) {
      navigate(`/revisoes/${proximo.id}`, { replace: true });
    } else {
      navigate('/revisoes', {
        replace: true,
        state: { aviso: 'Revisão registrada. Fila vazia.' },
      });
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Revisão de relatório"
        subtitle={
          <>
            {report.researcher?.full_name ?? 'Pesquisador(a)'} ·{' '}
            {report.plan?.title ?? 'Plano de trabalho'}
            {report.slot
              ? ` · ${formatarData(report.slot.period_start)} a ${formatarData(report.slot.period_end)}`
              : ''}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <LinkButton variant="secondary" to={`/planos/${report.plan_id}`}>
              Ver plano
            </LinkButton>
            <LinkButton variant="secondary" to="/revisoes">
              Voltar à fila
            </LinkButton>
          </div>
        }
      />

      <div className="flex flex-col gap-6">
        <ReportViewSection report={report} />

        {podeDecidir ? (
          <Card>
            <h2 className="text-texto-destaque font-bold">Decisão da revisão</h2>
            <p className="mt-1 text-texto-pequeno text-tinta-suave">
              O comentário é opcional para validar e obrigatório para pedir ajuste ou sinalizar
              desvio de escopo.
            </p>

            <div className="mt-4">
              <TextAreaField
                id="revisao-comentario"
                label="Comentário para o pesquisador"
                maxLength={2000}
                rows={4}
                placeholder="Ex.: Detalhe melhor os parâmetros usados ou adicione o gráfico da etapa 2."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>

            {localError ? (
              <div className="mt-3">
                <Alert tone="error">{localError}</Alert>
              </div>
            ) : null}
            {revisar.error ? (
              <div className="mt-3">
                <Alert tone="error">{revisar.error.message}</Alert>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                variant="primary"
                disabled={revisar.isPending}
                onClick={() => void handleAction('VALIDATE')}
              >
                Validar
              </Button>
              <Button
                variant="secondary"
                disabled={revisar.isPending}
                onClick={() => void handleAction('REQUEST_ADJUSTMENT')}
              >
                Pedir ajuste
              </Button>
              <Button
                variant="danger"
                disabled={revisar.isPending}
                onClick={() => void handleAction('FLAG_SCOPE')}
              >
                Sinalizar desvio de escopo
              </Button>
            </div>
          </Card>
        ) : (
          <Alert tone="info">Este relatório não está aguardando revisão no momento.</Alert>
        )}
      </div>
    </main>
  );
}
