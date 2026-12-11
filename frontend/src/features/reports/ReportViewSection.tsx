import { ArrowSquareOut } from '../../components/icones';
import { BarraProgresso, Data, IconeStatus, StatusTag } from '../../components';
import type { PeriodicReportDetail, ReportReviewRow } from '../../types/domain';
import { ImageGallery } from './ImageGallery';
import {
  enviadoComAtraso,
  hojeIsoLocal,
  REVIEW_ACTION_LABEL,
  situacaoDoPrazo,
} from './reportUtils';

const ICONE_ACAO = {
  VALIDATE: { nome: 'CheckCircle', cor: 'text-petroleo-link' },
  REQUEST_ADJUSTMENT: { nome: 'PencilSimpleLine', cor: 'text-ajuste-texto' },
  FLAG_SCOPE: { nome: 'FlagBanner', cor: 'text-desvio-texto' },
} as const;

/** Histórico de revisões de um relatório (mais antigas primeiro). */
export function HistoricoDeRevisoes({
  revisoes,
  fuso,
}: {
  revisoes: ReportReviewRow[];
  fuso?: string;
}) {
  if (revisoes.length === 0) {
    return <p className="text-texto-pequeno text-tinta-suave">Nenhuma revisão registrada ainda.</p>;
  }
  return (
    <ol className="flex flex-col">
      {revisoes.map((rev) => {
        const icone = ICONE_ACAO[rev.action];
        return (
          <li key={rev.id} className="border-b border-linha py-3 first:pt-0 last:border-b-0">
            <p
              className={`flex items-center gap-1.5 text-texto-pequeno font-semibold ${icone.cor}`}
            >
              <IconeStatus nome={icone.nome} size={16} />
              {REVIEW_ACTION_LABEL[rev.action]}
            </p>
            <p className="mt-0.5 text-texto-meta text-tinta-suave">
              {rev.reviewer?.full_name ?? 'Supervisor'} ·{' '}
              <Data valor={rev.created_at} fuso={fuso} formato="dataHora" />
            </p>
            {rev.comment ? (
              <p className="mt-1.5 text-texto-pequeno whitespace-pre-line wrap-break-word text-tinta">
                {rev.comment}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function Bloco({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div>
      <h3 className="text-texto-pequeno font-semibold text-tinta-suave">{titulo}</h3>
      <p className="medida mt-1 text-texto whitespace-pre-line wrap-break-word text-tinta">
        {texto}
      </p>
    </div>
  );
}

/**
 * Relatório enviado: situação, relato, atividades com progresso, evidências e (opcionalmente)
 * o histórico de revisões, que na tela de revisão fica no painel de decisão.
 */
export function ReportViewSection({
  report,
  mostrarHistorico = true,
}: {
  report: PeriodicReportDetail;
  mostrarHistorico?: boolean;
}) {
  const labTz = report.plan?.project?.lab?.timezone;
  const atrasado = enviadoComAtraso(report.submitted_at, report.slot?.due_date, labTz);
  const situacao = report.slot
    ? situacaoDoPrazo(
        {
          period_start: report.slot.period_start,
          due_date: report.slot.due_date,
          report_status: report.status,
        },
        hojeIsoLocal(new Date(), labTz),
      )
    : 'enviado';

  const links = report.evidences.filter((e) => e.type === 'EXTERNAL_LINK' && e.url);
  const images = report.evidences.filter((e) => e.type === 'IMAGE' && e.storage_path);
  const titulo = 'text-titulo-secao font-semibold text-tinta';

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-texto-pequeno text-tinta-suave">
        <StatusTag prazo={situacao} />
        {atrasado ? <StatusTag situacao="atrasado" rotulo="Enviado após o prazo" /> : null}
        <span>
          Enviado <Data valor={report.submitted_at} fuso={labTz} formato="dataHora" />
        </span>
        {report.resubmitted_at ? (
          <span>
            · reenviado <Data valor={report.resubmitted_at} fuso={labTz} formato="dataHora" />
          </span>
        ) : null}
      </div>

      <section aria-labelledby="relato" className="flex flex-col gap-4">
        <h2 id="relato" className={titulo}>
          Relato do período
        </h2>
        <Bloco titulo="O que fiz" texto={report.did_text} />
        {report.blocked_text ? <Bloco titulo="O que travou" texto={report.blocked_text} /> : null}
        {report.next_text ? <Bloco titulo="Próximo passo" texto={report.next_text} /> : null}
      </section>

      <section aria-labelledby="atividades-relatadas" className="border-t border-linha pt-6">
        <h2 id="atividades-relatadas" className={titulo}>
          Atividades relatadas ({report.activities.length})
        </h2>
        <ul className="mt-3 flex flex-col gap-4">
          {report.activities.map((a) => {
            const nome = a.is_out_of_scope
              ? (a.out_of_scope_title ?? 'Atividade fora do plano')
              : (a.activity?.title ?? 'Atividade do cronograma');
            return (
              <li key={a.id}>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-texto-pequeno">
                  <span className="font-medium wrap-break-word text-tinta">{nome}</span>
                  {a.is_out_of_scope ? (
                    <StatusTag situacao="desvio" rotulo="Fora do plano" icone="FlagBanner" />
                  ) : null}
                </div>
                {a.reported_progress !== null ? (
                  <BarraProgresso
                    valor={a.reported_progress}
                    label={`Progresso relatado de ${nome}`}
                    mostrarValor
                  />
                ) : (
                  <p className="text-texto-meta text-tinta-suave">Sem percentual informado.</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {images.length > 0 || links.length > 0 ? (
        <section aria-labelledby="evidencias" className="border-t border-linha pt-6">
          <h2 id="evidencias" className={titulo}>
            Evidências
          </h2>
          {images.length > 0 ? (
            <div className="mt-3">
              <h3 className="mb-2 text-texto-pequeno font-semibold text-tinta-suave">
                Imagens ({images.length})
              </h3>
              <ImageGallery evidences={images} />
            </div>
          ) : null}
          {links.length > 0 ? (
            <div className="mt-5">
              <h3 className="mb-2 text-texto-pequeno font-semibold text-tinta-suave">
                Links ({links.length})
              </h3>
              <ul className="flex flex-col border-y border-linha">
                {links.map((link) => (
                  <li key={link.id} className="border-b border-linha py-2.5 last:border-b-0">
                    <a
                      href={link.url as string}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-texto-pequeno font-medium break-all text-petroleo-link underline underline-offset-2"
                    >
                      {link.caption || link.url}
                      <ArrowSquareOut size={14} aria-hidden="true" className="shrink-0" />
                      <span className="sr-only">(abre em nova aba)</span>
                    </a>
                    {link.caption ? (
                      <p className="dado text-texto-meta break-all text-tinta-suave">{link.url}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {mostrarHistorico ? (
        <section aria-labelledby="historico" className="border-t border-linha pt-6">
          <h2 id="historico" className={titulo}>
            Histórico de revisões ({report.reviews.length})
          </h2>
          <div className="mt-3">
            <HistoricoDeRevisoes revisoes={report.reviews} fuso={labTz} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
