import { folhas } from '../plans/hierarquia';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Carregando,
  Data,
  EmptyState,
  ErrorState,
  LinkButton,
  Pagina,
  StatusTag,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { formatarPeriodo } from '../../lib/formatos';
import { useAuth } from '../auth/AuthContext';
import { ehEncarregadoDoPlano, equipeDoPlano, usePlan } from '../plans/planApi';
import { usePlanRole } from '../plans/usePlanRole';
import { CorrecaoPelaCoordenacao } from './CorrecaoPelaCoordenacao';
import { useReportBySlot, useReportSlots, useResubmitReport, useSubmitReport } from './reportApi';
import { ReportForm, type ReportFormSubmitData } from './ReportForm';
import { hojeIsoLocal, situacaoDoPrazo } from './reportUtils';
import { ReportViewSection } from './ReportViewSection';
import { Ajuda } from '../ajuda/Ajuda';

export function ReportSlotPage() {
  const { id = '', slotId = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const slots = useReportSlots(id, Boolean(id));
  const relatorio = useReportBySlot(slotId);
  const enviar = useSubmitReport(id);
  const reenviar = useResubmitReport(id);

  if (plano.isLoading || slots.isLoading || relatorio.isLoading) {
    return <Carregando forma="pagina" rotulo="Carregando o relatório…" />;
  }
  const erro = plano.error ?? slots.error ?? relatorio.error;
  if (erro || !plano.data) {
    return (
      <Pagina titulo="Relatório" largura="estreita">
        <ErrorState
          titulo="Não foi possível abrir este relatório."
          erro={erro}
          onRetry={() => {
            void plano.refetch();
            void slots.refetch();
            void relatorio.refetch();
          }}
        />
      </Pagina>
    );
  }

  const slot = (slots.data ?? []).find((s) => s.slot_id === slotId);
  if (!slot) {
    return (
      <Pagina titulo="Prazo não encontrado" largura="estreita">
        <EmptyState
          titulo="Este prazo não existe neste plano."
          descricao="Confira o link ou abra a lista de prazos do plano."
          acao={
            <LinkButton variante="secundario" to={`/planos/${id}/relatorios`}>
              Ver a lista de prazos
            </LinkButton>
          }
        />
      </Pagina>
    );
  }

  const { meta, draft } = plano.data;
  const hoje = hojeIsoLocal(new Date(), meta.project?.lab?.timezone);
  const situacao = situacaoDoPrazo(slot, hoje);
  const existing = relatorio.data ?? null;
  const meu = ehEncarregadoDoPlano(meta, user?.id);
  const equipe = equipeDoPlano(meta);

  const podeEnviarNovo =
    papel.dono && meta.status === 'APPROVED' && !existing && slot.period_start <= hoje;
  const podeReenviar = papel.dono && existing !== null && existing.status === 'NEEDS_ADJUSTMENT';
  const mostrarFormulario = podeEnviarNovo || podeReenviar;
  const periodo = formatarPeriodo(slot.period_start, slot.period_end);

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

  const erroDeEnvio = enviar.error ?? reenviar.error;
  const mensagemDeEnvio = erroDeEnvio
    ? mensagemParaUsuario(
        erroDeEnvio,
        'Não foi possível enviar o relatório. Seu texto continua aqui e salvo neste aparelho; verifique a conexão e tente de novo.',
      )
    : null;

  return (
    <Pagina
      largura="estreita"
      titulo={
        podeReenviar
          ? 'Corrigir e reenviar relatório'
          : podeEnviarNovo
            ? 'Escrever relatório'
            : 'Relatório do período'
      }
      trilha={[
        meu ? { rotulo: 'Meus planos', para: '/planos' } : { rotulo: 'Início', para: '/' },
        { rotulo: 'Plano', para: `/planos/${id}` },
        { rotulo: `Relatório de ${periodo}` },
      ]}
      aoLado={
        <>
          <StatusTag prazo={situacao} />
          <Ajuda chave="relatorio-periodico" nome="Relatório periódico" sobreFaixa />
        </>
      }
      contexto={
        <>
          <span className="dado text-sobre-petroleo">{periodo}</span> · prazo{' '}
          <Data valor={slot.due_date} className="text-sobre-petroleo" /> ·{' '}
          {draft.title.trim() || 'Plano sem título'}
        </>
      }
      acaoPrincipal={
        papel.supervisiona && existing && existing.status === 'SUBMITTED' ? (
          <LinkButton variante="vez" to={`/revisoes/${existing.id}`}>
            Revisar relatório
          </LinkButton>
        ) : undefined
      }
      acoes={
        <LinkButton variante="secundario" sobreFaixa to={`/planos/${id}/relatorios`}>
          Todos os prazos
        </LinkButton>
      }
    >
      {mostrarFormulario ? (
        <ReportForm
          planId={id}
          slotId={slot.slot_id}
          planStartDate={draft.start_date}
          periodStart={slot.period_start}
          periodEnd={slot.period_end}
          dueDate={slot.due_date}
          requireImage={meta.require_image}
          // Fase 2A (Bloco B): só folhas recebem relatório; o pai é a média delas.
          scheduleActivities={folhas(draft.activities)}
          equipe={equipe}
          existingReport={existing}
          submitting={enviar.isPending || reenviar.isPending}
          submitError={mensagemDeEnvio}
          onSubmitReport={handleFormSubmit}
        />
      ) : existing ? (
        <>
          <ReportViewSection report={existing} />
          {papel.comoCoordenacao && existing.researcher_id !== user?.id ? (
            <CorrecaoPelaCoordenacao report={existing} />
          ) : null}
        </>
      ) : (
        <EmptyState
          titulo={
            situacao === 'futuro'
              ? 'Este período ainda não começou.'
              : 'Ainda não há relatório enviado para este prazo.'
          }
          descricao={
            situacao === 'futuro' ? (
              <>
                O envio fica liberado a partir de <Data valor={slot.period_start} />.
              </>
            ) : undefined
          }
        />
      )}
    </Pagina>
  );
}
