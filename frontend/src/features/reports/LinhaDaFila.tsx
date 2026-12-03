import { useState } from 'react';
import { Data, IconeStatus, LevelTag, ResourceRow, StatusTag } from '../../components';
import { formatarPeriodo } from '../../lib/formatos';
import type { ReviewQueueItem } from '../../types/domain';

/** Meta do piloto: revisar em até 72 h. */
const LIMITE_MS = 72 * 60 * 60 * 1000;

/**
 * Linha da fila de revisão: a linha inteira abre a revisão. `destaque` marca o mais antigo
 * (o próximo a revisar). A fila inteira aguarda revisão, então só aparece selo quando há algo
 * a mais a saber: reenviado ou enviado com atraso.
 */
export function LinhaDaFila({
  item,
  destaque = false,
}: {
  item: ReviewQueueItem;
  destaque?: boolean;
}) {
  const enviadoEm = item.resubmitted_at ?? item.submitted_at;
  const [agora] = useState(() => Date.now());
  const passou72h = agora - new Date(enviadoEm).getTime() > LIMITE_MS;
  return (
    <ResourceRow
      para={`/revisoes/${item.id}`}
      destaque={destaque}
      selecionado={destaque}
      rotuloDoDestaque="Mais antigo, o próximo a revisar"
      titulo={item.researcher?.full_name ?? 'Pesquisador(a)'}
      aoLadoDoTitulo={
        <>
          <LevelTag level={item.researcher?.academic_level} />
          {destaque ? (
            <span aria-hidden="true" className="text-texto-meta font-medium text-tinta">
              Mais antigo
            </span>
          ) : null}
        </>
      }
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
          <span
            className={
              passou72h ? 'inline-flex items-center gap-1 font-medium text-atrasado-texto' : ''
            }
          >
            {passou72h ? <IconeStatus nome="XCircle" size={14} /> : null}
            enviado <Data valor={enviadoEm} formato="relativa" />
            {passou72h ? <span className="sr-only"> (mais de 72 h)</span> : null}
          </span>
        </>
      }
      status={
        item.resubmitted_at ? (
          <StatusTag situacao="aguardando" rotulo="Reenviado" icone="HourglassMedium" />
        ) : item.is_late ? (
          <StatusTag situacao="atrasado" rotulo="Enviado com atraso" />
        ) : null
      }
    />
  );
}
