import { Data, LevelTag, ResourceRow, StatusTag } from '../../components';
import { formatarPeriodo } from '../../lib/formatos';
import type { ReviewQueueItem } from '../../types/domain';

/** Linha da fila de revisão: a linha inteira abre a revisão; `destaque` marca o próximo. */
export function LinhaDaFila({
  item,
  destaque = false,
}: {
  item: ReviewQueueItem;
  destaque?: boolean;
}) {
  return (
    <ResourceRow
      para={`/revisoes/${item.id}`}
      destaque={destaque}
      selecionado={destaque}
      titulo={item.researcher?.full_name ?? 'Pesquisador(a)'}
      aoLadoDoTitulo={<LevelTag level={item.researcher?.academic_level} />}
      contexto={
        <>
          <span className="dado" translate="no">
            {item.plan?.project_code}
          </span>{' '}
          · {item.plan?.title}
        </>
      }
      meta={
        <>
          {item.slot ? (
            <span className="dado">
              {formatarPeriodo(item.slot.period_start, item.slot.period_end)}
            </span>
          ) : null}
          <span>
            enviado <Data valor={item.resubmitted_at ?? item.submitted_at} formato="relativa" />
          </span>
        </>
      }
      status={
        item.resubmitted_at ? (
          <StatusTag situacao="aguardando" rotulo="Reenviado" icone="HourglassMedium" />
        ) : item.is_late ? (
          <StatusTag situacao="atrasado" rotulo="Enviado com atraso" />
        ) : (
          <StatusTag relatorio="SUBMITTED" />
        )
      }
    />
  );
}
