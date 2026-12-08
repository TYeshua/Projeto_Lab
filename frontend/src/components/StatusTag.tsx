import {
  CheckCircle,
  Circle,
  CircleDashed,
  FlagBanner,
  HourglassMedium,
  PauseCircle,
  PencilSimpleLine,
  Prohibit,
  XCircle,
} from './icones';
import { MarcaDeConclusao, type SituacaoDaMarca } from './MarcaDeConclusao';
import { ESTILO, resolverStatus, type NomeIcone, type StatusTagProps } from './status';

const ICONES: Record<NomeIcone, typeof CheckCircle> = {
  CheckCircle,
  HourglassMedium,
  PencilSimpleLine,
  XCircle,
  FlagBanner,
  CircleDashed,
  Circle,
  PauseCircle,
  Prohibit,
};

export function IconeStatus({ nome, size = 16 }: { nome: NomeIcone; size?: number }) {
  const Icone = ICONES[nome];
  return <Icone size={size} aria-hidden="true" className="shrink-0" />;
}

/**
 * Selo de status: ícone + texto, raio 4 px, 13 px, peso 500. Com `marca`, o ícone é a marca
 * de conclusão, que muda de forma no lugar quando o estado muda (enviando → enviado).
 */
export function StatusTag({ marca, ...props }: StatusTagProps & { marca?: SituacaoDaMarca }) {
  const st = resolverStatus(props as StatusTagProps);
  return (
    <span
      data-situacao={st.situacao}
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-selo px-2 py-0.5 text-texto-meta font-medium whitespace-nowrap ${ESTILO[st.situacao].selo}`}
    >
      {marca ? (
        <MarcaDeConclusao situacao={marca} tamanho={14} />
      ) : (
        <IconeStatus nome={st.icone} size={14} />
      )}
      {st.rotulo}
    </span>
  );
}
