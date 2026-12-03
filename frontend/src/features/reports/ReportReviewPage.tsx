import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  ErrorState,
  LinkButton,
  Pagina,
  Panel,
  Sheet,
  TextAreaField,
} from '../../components';
import { ArrowRight } from '../../components/icones';
import { useClasseDeTela } from '../../components/useClasseDeTela';
import { mensagemParaUsuario } from '../../lib/db';
import { formatarPeriodo } from '../../lib/formatos';
import type { PeriodicReportDetail, ReviewAction } from '../../types/domain';
import { useReportDetail, useReviewQueue, useReviewReport } from './reportApi';
import { HistoricoDeRevisoes, ReportViewSection } from './ReportViewSection';

function PainelDeDecisao({
  report,
  podeDecidir,
  proximoId,
  aoDecidir,
}: {
  report: PeriodicReportDetail;
  podeDecidir: boolean;
  proximoId: string | null;
  aoDecidir: () => void;
}) {
  const navigate = useNavigate();
  const revisar = useReviewReport();
  const fila = useReviewQueue();
  const [comment, setComment] = useState('');
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [acaoEmCurso, setAcaoEmCurso] = useState<ReviewAction | null>(null);

  async function decidir(action: ReviewAction): Promise<void> {
    setErroLocal(null);
    const trimmed = comment.trim();
    if ((action === 'REQUEST_ADJUSTMENT' || action === 'FLAG_SCOPE') && trimmed.length === 0) {
      setErroLocal(
        action === 'REQUEST_ADJUSTMENT'
          ? 'Escreva um comentário explicando o ajuste pedido.'
          : 'Escreva um comentário explicando o desvio de escopo sinalizado.',
      );
      document.getElementById('revisao-comentario')?.focus();
      return;
    }
    const restantes = (fila.data ?? []).filter((item) => item.id !== report.id);
    setAcaoEmCurso(action);
    try {
      await revisar.mutateAsync({
        reportId: report.id,
        planId: report.plan_id,
        slotId: report.slot_id,
        action,
        comment: trimmed,
      });
    } catch {
      setAcaoEmCurso(null);
      return;
    }
    setComment('');
    setAcaoEmCurso(null);
    aoDecidir();
    const proximo = restantes[0];
    if (proximo) navigate(`/revisoes/${proximo.id}`, { replace: true });
    else
      navigate('/revisoes', { replace: true, state: { aviso: 'Revisão registrada. Fila vazia.' } });
  }

  const ocupado = revisar.isPending;
  return (
    <div className="flex flex-col gap-6">
      {podeDecidir ? (
        <section aria-labelledby="decisao-titulo" className="flex flex-col gap-4">
          <h2 id="decisao-titulo" className="text-titulo-secao font-semibold text-tinta">
            Decisão
          </h2>
          <TextAreaField
            id="revisao-comentario"
            label="Comentário para o pesquisador"
            hint="Opcional para validar; obrigatório para pedir ajuste ou sinalizar desvio de escopo."
            maxLength={2000}
            rows={4}
            placeholder="Ex.: Detalhe os parâmetros usados ou adicione o gráfico da etapa 2…"
            value={comment}
            error={erroLocal ?? undefined}
            onChange={(e) => setComment(e.target.value)}
          />
          {revisar.error ? (
            <Aviso tom="erro">
              {mensagemParaUsuario(
                revisar.error,
                'Não foi possível registrar a revisão. Verifique a conexão e tente de novo.',
              )}
            </Aviso>
          ) : null}
          <div className="flex flex-col gap-2">
            <Button
              largo
              disabled={ocupado}
              carregando={acaoEmCurso === 'VALIDATE'}
              onClick={() => void decidir('VALIDATE')}
            >
              Validar relatório
            </Button>
            <Button
              variante="secundario"
              largo
              disabled={ocupado}
              carregando={acaoEmCurso === 'REQUEST_ADJUSTMENT'}
              onClick={() => void decidir('REQUEST_ADJUSTMENT')}
            >
              Pedir ajuste
            </Button>
            <Button
              variante="secundario"
              largo
              disabled={ocupado}
              carregando={acaoEmCurso === 'FLAG_SCOPE'}
              onClick={() => void decidir('FLAG_SCOPE')}
            >
              Sinalizar desvio de escopo
            </Button>
          </div>
        </section>
      ) : (
        <Aviso tom="info">Este relatório não está aguardando revisão no momento.</Aviso>
      )}

      <section aria-labelledby="historico-titulo" className="border-t border-linha pt-5">
        <h2 id="historico-titulo" className="mb-3 text-texto font-semibold text-tinta">
          Histórico de revisões ({report.reviews.length})
        </h2>
        <HistoricoDeRevisoes revisoes={report.reviews} fuso={report.plan?.project?.lab?.timezone} />
      </section>

      {proximoId ? (
        <LinkButton variante="discreto" to={`/revisoes/${proximoId}`} className="-ml-4 self-start">
          Próximo da fila
          <ArrowRight size={16} aria-hidden="true" />
        </LinkButton>
      ) : null}
    </div>
  );
}

export function ReportReviewPage() {
  const { reportId = '' } = useParams();
  const relatorio = useReportDetail(reportId);
  const fila = useReviewQueue();
  const classe = useClasseDeTela();
  const larga = classe === 'expandida';
  const [folha, setFolha] = useState(false);

  if (relatorio.isLoading) return <Carregando forma="pagina" rotulo="Carregando o relatório…" />;
  if (relatorio.error || !relatorio.data) {
    return (
      <Pagina
        titulo="Revisão de relatório"
        trilha={[{ rotulo: 'Fila de revisão', para: '/revisoes' }, { rotulo: 'Relatório' }]}
      >
        <ErrorState
          titulo="Não foi possível abrir este relatório."
          erro={relatorio.error}
          onRetry={() => void relatorio.refetch()}
          acao={
            <LinkButton variante="discreto" to="/revisoes">
              Voltar para a fila
            </LinkButton>
          }
        />
      </Pagina>
    );
  }

  const report = relatorio.data;
  const podeDecidir = report.status === 'SUBMITTED';
  const itens = fila.data ?? [];
  const posicao = itens.findIndex((i) => i.id === report.id);
  const proximo = itens.find((i) => i.id !== report.id) ?? null;
  const periodo = report.slot
    ? formatarPeriodo(report.slot.period_start, report.slot.period_end)
    : '';

  const painel = (
    <PainelDeDecisao
      report={report}
      podeDecidir={podeDecidir}
      proximoId={proximo?.id ?? null}
      aoDecidir={() => setFolha(false)}
    />
  );

  return (
    <Pagina
      titulo={report.researcher?.full_name ?? 'Revisão de relatório'}
      tituloDaAba="Revisão de relatório"
      trilha={[
        { rotulo: 'Fila de revisão', para: '/revisoes' },
        { rotulo: `Relatório de ${periodo}` },
      ]}
      aoLado={
        posicao >= 0 ? (
          <span className="dado text-texto-pequeno text-sobre-petroleo-suave">
            {posicao + 1} de {itens.length}
          </span>
        ) : null
      }
      contexto={
        <>
          <span className="dado text-sobre-petroleo">{periodo}</span> ·{' '}
          <span className="dado" translate="no">
            {report.plan?.project?.code}
          </span>{' '}
          {report.plan?.title ?? 'Plano de trabalho'}
        </>
      }
      acoes={
        <LinkButton variante="secundario" sobreFaixa to={`/planos/${report.plan_id}`}>
          Ver plano
        </LinkButton>
      }
      rodape={
        larga ? null : classe === 'media' ? (
          // Tablet em pé: só o botão, flutuando no canto inferior direito.
          <div className="barra-de-acao pointer-events-none flex justify-end px-pagina pb-4">
            <Button
              variante={podeDecidir ? 'vez' : 'secundario'}
              onClick={() => setFolha(true)}
              className="pointer-events-auto shadow-flutuante"
            >
              {podeDecidir ? 'Decidir' : 'Ver histórico'}
            </Button>
          </div>
        ) : (
          <div className="barra-de-acao flex items-center justify-between gap-3 border-t border-linha bg-gelo-superficie px-pagina py-2 baixa:py-1.5 md:py-3">
            <p className="text-texto-meta text-tinta-suave">
              {podeDecidir ? 'Aguardando sua decisão' : 'Revisão já registrada'}
            </p>
            <Button variante={podeDecidir ? 'vez' : 'secundario'} onClick={() => setFolha(true)}>
              {podeDecidir ? 'Decidir' : 'Ver histórico'}
            </Button>
          </div>
        )
      }
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <ReportViewSection report={report} mostrarHistorico={false} />
        </div>
        {larga ? (
          <aside aria-label="Decisão da revisão" className="lg:sticky lg:top-6 lg:self-start">
            <Panel tom={podeDecidir ? 'vez' : 'superficie'} as="div" className="sm:p-5">
              {painel}
            </Panel>
          </aside>
        ) : null}
      </div>
      {larga ? null : (
        <Sheet lateral aberto={folha} onFechar={() => setFolha(false)} titulo="Decisão da revisão">
          {painel}
        </Sheet>
      )}
    </Pagina>
  );
}
