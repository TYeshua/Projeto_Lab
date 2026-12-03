import { SITUACAO_META, type SituacaoPrazo } from './reportUtils';

export function SlotStatusBadge({ situacao }: { situacao: SituacaoPrazo }) {
  const meta = SITUACAO_META[situacao];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pilula px-2.5 py-1 text-texto-meta font-semibold whitespace-nowrap ${meta.classes}`}
    >
      <span aria-hidden="true">{meta.icon}</span>
      {meta.label}
    </span>
  );
}
