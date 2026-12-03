// Fonte única dos status de plano, prazo e relatório (tabela 4.2 da Fase 1D).
// Sempre ícone + texto; pêssego nunca é status (só o fundo claro "pessego-tint" da vez).

import type { PlanStatus, ReportStatus } from '../types/domain';
import type { SituacaoPrazo } from '../features/reports/reportUtils';

/** As sete situações visuais da tabela 4.2, mais "neutro" para estados de plano sem prazo. */
export type Situacao =
  'validado' | 'aguardando' | 'ajuste' | 'atrasado' | 'desvio' | 'vez' | 'futuro' | 'neutro';

export type NomeIcone =
  | 'CheckCircle'
  | 'HourglassMedium'
  | 'PencilSimpleLine'
  | 'XCircle'
  | 'FlagBanner'
  | 'CircleDashed'
  | 'Circle'
  | 'PauseCircle'
  | 'Prohibit';

export interface EstiloSituacao {
  /** Fundo e texto do selo. */
  selo: string;
  /** Quadrado da grade de prazos: fundo e borda (≥ 3:1 contra o gelo). */
  quadrado: string;
  icone: NomeIcone;
}

export const ESTILO: Record<Situacao, EstiloSituacao> = {
  validado: {
    selo: 'bg-petroleo-tint text-petroleo-link',
    quadrado: 'bg-petroleo border border-petroleo-link',
    icone: 'CheckCircle',
  },
  aguardando: {
    selo: 'bg-aguardando-tint text-aguardando-texto',
    quadrado: 'bg-aguardando-solido border border-aguardando-texto',
    icone: 'HourglassMedium',
  },
  ajuste: {
    selo: 'bg-ajuste-tint text-ajuste-texto',
    quadrado: 'bg-ajuste-solido border border-ajuste-texto',
    icone: 'PencilSimpleLine',
  },
  atrasado: {
    selo: 'bg-atrasado-tint text-atrasado-texto',
    quadrado: 'bg-atrasado-solido hachura border border-atrasado-texto',
    icone: 'XCircle',
  },
  desvio: {
    selo: 'bg-desvio-tint text-desvio-texto',
    quadrado: 'bg-desvio-solido border border-desvio-texto',
    icone: 'FlagBanner',
  },
  vez: {
    selo: 'bg-pessego-tint text-tinta',
    quadrado: 'bg-pessego border-2 border-petroleo',
    icone: 'CircleDashed',
  },
  futuro: {
    // Fundo sólido: o selo também aparece sobre a faixa petróleo do cabeçalho.
    selo: 'bg-gelo-superficie text-tinta-suave ring-1 ring-inset ring-linha',
    quadrado: 'bg-transparent border border-dashed border-linha-forte',
    icone: 'Circle',
  },
  neutro: {
    selo: 'bg-gelo-3 text-tinta-suave',
    quadrado: 'bg-gelo-3 border border-linha-forte',
    icone: 'Circle',
  },
};

export interface Status {
  situacao: Situacao;
  rotulo: string;
  icone: NomeIcone;
}

const s = (situacao: Situacao, rotulo: string, icone?: NomeIcone): Status => ({
  situacao,
  rotulo,
  icone: icone ?? ESTILO[situacao].icone,
});

export const STATUS_PLANO: Record<PlanStatus, Status> = {
  DRAFT: s('futuro', 'Rascunho'),
  SUBMITTED: s('aguardando', 'Aguardando homologação'),
  NEEDS_REVISION: s('ajuste', 'Ajustes pedidos'),
  APPROVED: s('validado', 'Homologado'),
  COMPLETED: s('validado', 'Concluído'),
  SUSPENDED: s('neutro', 'Suspenso', 'PauseCircle'),
  CANCELLED: s('neutro', 'Cancelado', 'Prohibit'),
};

export const STATUS_PRAZO: Record<SituacaoPrazo, Status> = {
  futuro: s('futuro', 'Futuro'),
  aberto: s('vez', 'Em aberto'),
  atrasado: s('atrasado', 'Atrasado'),
  enviado: s('aguardando', 'Aguardando revisão'),
  ajuste: s('ajuste', 'Ajuste pedido'),
  desvio: s('desvio', 'Desvio de escopo'),
  validado: s('validado', 'Validado'),
};

export const STATUS_RELATORIO: Record<ReportStatus, Status> = {
  SUBMITTED: s('aguardando', 'Aguardando revisão'),
  VALIDATED: s('validado', 'Validado'),
  NEEDS_ADJUSTMENT: s('ajuste', 'Ajuste pedido'),
  SCOPE_ALERT: s('desvio', 'Desvio de escopo'),
};

export type StatusTagProps =
  | { plano: PlanStatus }
  | { prazo: SituacaoPrazo }
  | { relatorio: ReportStatus }
  | { situacao: Situacao; rotulo: string; icone?: NomeIcone };

export function resolverStatus(props: StatusTagProps): Status {
  if ('plano' in props) return STATUS_PLANO[props.plano];
  if ('prazo' in props) return STATUS_PRAZO[props.prazo];
  if ('relatorio' in props) return STATUS_RELATORIO[props.relatorio];
  return {
    situacao: props.situacao,
    rotulo: props.rotulo,
    icone: props.icone ?? ESTILO[props.situacao].icone,
  };
}
