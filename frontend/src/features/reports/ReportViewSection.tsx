import { Alert, Card, ProgressBar } from '../../components/ui';
import type { PeriodicReportDetail } from '../../types/domain';
import { ImageGallery } from './ImageGallery';
import {
  enviadoComAtraso,
  hojeIsoLocal,
  REVIEW_ACTION_LABEL,
  situacaoDoPrazo,
} from './reportUtils';
import { SlotStatusBadge } from './SlotStatusBadge';
import { formatarData } from '../../lib/formatos';

export function ReportViewSection({ report }: { report: PeriodicReportDetail }) {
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <SlotStatusBadge situacao={situacao} />
        {report.resubmitted_at ? (
          <span className="inline-flex items-center rounded-pilula bg-ajuste-tint px-2.5 py-1 text-texto-meta font-semibold text-ajuste-texto">
            Reenviado em {formatarData(report.resubmitted_at)}
          </span>
        ) : null}
        {atrasado ? (
          <span className="inline-flex items-center rounded-pilula bg-atrasado-solido px-2.5 py-1 text-texto-meta font-semibold text-sobre-petroleo">
            × Enviado após o prazo ({formatarData(report.submitted_at)})
          </span>
        ) : (
          <span className="text-texto-meta text-tinta-suave">
            Enviado em {formatarData(report.submitted_at)}
          </span>
        )}
      </div>

      <Card>
        <h2 className="text-texto-destaque font-bold">Relato do período</h2>
        <div className="mt-4 flex flex-col gap-4 text-texto-pequeno leading-relaxed">
          <div>
            <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
              O que fiz
            </p>
            <p className="mt-1 whitespace-pre-line break-words">{report.did_text}</p>
          </div>
          {report.blocked_text ? (
            <div>
              <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
                O que travou
              </p>
              <p className="mt-1 whitespace-pre-line break-words">{report.blocked_text}</p>
            </div>
          ) : null}
          {report.next_text ? (
            <div>
              <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
                Próximo passo
              </p>
              <p className="mt-1 whitespace-pre-line break-words">{report.next_text}</p>
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <h2 className="text-texto-destaque font-bold">
          Atividades relatadas ({report.activities.length})
        </h2>
        <ul className="mt-3 divide-y divide-linha">
          {report.activities.map((a) => {
            const titulo = a.is_out_of_scope
              ? (a.out_of_scope_title ?? 'Atividade fora do plano')
              : (a.activity?.title ?? 'Atividade do cronograma');
            return (
              <li key={a.id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-texto-pequeno font-semibold break-words">{titulo}</p>
                    {a.is_out_of_scope ? (
                      <span className="mt-0.5 inline-block rounded-pilula bg-ajuste-tint px-2 py-0.5 text-texto-meta font-semibold text-ajuste-texto">
                        Fora do plano
                      </span>
                    ) : null}
                  </div>
                  <span className="font-mono text-texto-pequeno font-semibold text-tinta">
                    {a.reported_progress !== null ? `${a.reported_progress}%` : 'Sem %'}
                  </span>
                </div>
                {a.reported_progress !== null ? (
                  <ProgressBar value={a.reported_progress} label={`Progresso de ${titulo}`} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>

      {images.length > 0 || links.length > 0 ? (
        <Card>
          <h2 className="text-texto-destaque font-bold">Evidências</h2>
          {images.length > 0 ? (
            <div className="mt-4">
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
              <ul className="flex flex-col gap-2">
                {links.map((link) => (
                  <li
                    key={link.id}
                    className="rounded-controle border border-linha bg-gelo px-3 py-2"
                  >
                    <a
                      href={link.url as string}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-texto-pequeno font-semibold text-petroleo-link underline break-all"
                    >
                      {link.caption || link.url}
                    </a>
                    {link.caption ? (
                      <p className="text-texto-meta text-tinta-suave break-all">{link.url}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="text-texto-destaque font-bold">
          Histórico de revisões ({report.reviews.length})
        </h2>
        {report.reviews.length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
            Nenhuma revisão registrada ainda.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {report.reviews.map((rev) => (
              <li key={rev.id}>
                <Alert
                  tone={
                    rev.action === 'VALIDATE'
                      ? 'success'
                      : rev.action === 'FLAG_SCOPE'
                        ? 'error'
                        : 'warning'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{REVIEW_ACTION_LABEL[rev.action]}</strong>
                    <span className="text-texto-meta">
                      {rev.reviewer?.full_name ?? 'Revisor'} · {formatarData(rev.created_at)}
                    </span>
                  </div>
                  {rev.comment ? (
                    <p className="mt-1 whitespace-pre-line break-words">{rev.comment}</p>
                  ) : null}
                </Alert>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
