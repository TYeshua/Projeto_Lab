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

/** Selo de status: ícone + texto, raio 4 px, 13 px, peso 500. */
export function StatusTag(props: StatusTagProps) {
  const st = resolverStatus(props);
  return (
    <span
      data-situacao={st.situacao}
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-selo px-2 py-0.5 text-texto-meta font-medium whitespace-nowrap ${ESTILO[st.situacao].selo}`}
    >
      <IconeStatus nome={st.icone} size={14} />
      {st.rotulo}
    </span>
  );
}
