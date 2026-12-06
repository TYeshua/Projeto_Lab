export const ALLOWED_ENGINE_FUNCTIONS = [
  'versao',
  'slots',
  'status_pesquisador',
  'exemplo_diagnostico',
  'validar_plano',
  'metricas_piloto',
] as const;

export type AllowedEngineFunction = (typeof ALLOWED_ENGINE_FUNCTIONS)[number];

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface EngineManifestFile {
  path: string;
  sha256: string;
}

export interface EngineManifest {
  version: string;
  files: EngineManifestFile[];
}

export interface EngineErrorEnvelope {
  erro: {
    tipo: string;
    mensagem: string;
  };
}

export interface EngineVersionResult {
  engine: string;
  python: string;
}

export interface EngineSlotItem {
  period_start: string;
  period_end: string;
  due_date: string;
}

export interface EngineSlotsResult {
  slots: EngineSlotItem[];
}

export type SemaphoreState = 'NO_PRAZO' | 'ATENCAO' | 'CRITICO';

export interface ResearcherStatusResult {
  mes: number;
  planejado: number;
  realizado: number;
  gap: number;
  semaforo: SemaphoreState;
}

export interface EngineFunctionMap {
  versao: {
    args: undefined;
    result: EngineVersionResult;
  };
  slots: {
    args: {
      inicio: string;
      fim: string;
      frequencia: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
      dia_corte: number;
    };
    result: EngineSlotsResult | EngineErrorEnvelope;
  };
  status_pesquisador: {
    args: {
      inicio: string;
      hoje: string;
      total_meses: number;
      atividades: Array<{
        /** Fase 2A (Bloco B): com id e parent_id, só as folhas entram na conta. */
        id?: string;
        parent_id?: string | null;
        start_month: number;
        end_month: number;
        progresso_validado: number;
      }>;
      silencio: number;
      pct_fora: number;
      limites?: {
        atencao?: number;
        critico?: number;
        fora_do_plano?: number;
      };
    };
    result: ResearcherStatusResult | EngineErrorEnvelope;
  };
  exemplo_diagnostico: {
    args: undefined;
    result: ResearcherStatusResult;
  };
  validar_plano: {
    args: PlanValidationInput;
    result: PlanValidationResult | EngineErrorEnvelope;
  };
  metricas_piloto: {
    args: PilotFactsPayload;
    result: PilotMetricsResult | EngineErrorEnvelope;
  };
}

export interface PilotFactSlot {
  pesquisador_id: string;
  pesquisador_nome: string;
  nivel: string | null;
  projeto_id: string;
  projeto_codigo: string;
  plano_id: string;
  slot_id: string;
  vencimento: string;
  status: string | null;
  enviado_em: string | null;
  enviado_data_local: string | null;
  primeira_revisao_em: string | null;
  tempo_preenchimento_s: number | null;
}

export interface PilotFactPlan {
  plano_id: string;
  pesquisador_id: string;
  nivel: string | null;
  projeto_id: string;
  status: string;
  ultima_aba: number | null;
  criado_em: string;
  atualizado_em: string;
}

export interface PilotFactsPayload {
  fuso: string;
  hoje: string;
  agora: string;
  prazos: PilotFactSlot[];
  planos: PilotFactPlan[];
}

export interface PilotMetricBase {
  valor: number | null;
  meta: number;
  atingiu: boolean | null;
  n: number;
}

export interface PilotLevelGroup {
  nivel: string;
  esperados: number;
  no_prazo: number;
  entregues_no_prazo_pct: number | null;
  tempo_preenchimento_mediana_s: number | null;
  tempo_preenchimento_n: number;
  tempo_revisao_mediana_h: number | null;
  pendentes_72h: number;
  planos_criados: number;
  planos_parados_7d: number;
}

export interface PilotResearcherGroup {
  pesquisador_id: string;
  pesquisador_nome: string;
  nivel: string;
  esperados: number;
  no_prazo: number;
  entregues_no_prazo_pct: number | null;
  tempo_preenchimento_mediana_s: number | null;
  tempo_preenchimento_n: number;
  tempo_revisao_mediana_h: number | null;
  pendentes_72h: number;
}

export interface PilotMetricsResult {
  entregues_no_prazo: PilotMetricBase & { no_prazo: number };
  tempo_preenchimento: PilotMetricBase & { p75: number | null };
  tempo_revisao: PilotMetricBase & { pendentes_72h: number };
  desistencia_cadastro: PilotMetricBase & {
    parados_total: number;
    por_aba: Array<{ aba: number; parados: number; pct: number | null }>;
  };
  por_nivel: PilotLevelGroup[];
  por_pesquisador: PilotResearcherGroup[];
}

/** Plano no formato do snapshot (ver build_plan_snapshot no banco). */
export type PlanValidationInput = Record<string, unknown>;

export interface PlanValidationItem {
  aba: number;
  campo: string;
  mensagem: string;
}

export interface PlanValidationResult {
  erros: PlanValidationItem[];
  avisos: PlanValidationItem[];
  total_meses: number | null;
  completude: number;
}

export function isEngineError(value: unknown): value is EngineErrorEnvelope {
  return typeof value === 'object' && value !== null && 'erro' in value;
}

export interface WorkerRequestMessage<K extends AllowedEngineFunction = AllowedEngineFunction> {
  id: string;
  fn: K | string;
  args?: EngineFunctionMap[K]['args'];
}

export interface WorkerSuccessMessage<T = unknown> {
  id: string;
  ok: true;
  result: T;
  loadTimeMs?: number;
}

export interface WorkerErrorMessage {
  id: string;
  ok: false;
  error: string;
}

export type WorkerResponseMessage<T = unknown> = WorkerSuccessMessage<T> | WorkerErrorMessage;

/** Etapas do carregamento do motor, na ordem. */
export type EtapaDoMotor = 'nucleo' | 'python' | 'motor' | 'pronto';

/** Progresso do carregamento, enviado pelo worker (sem `id`: não responde a um pedido). */
export interface WorkerProgressMessage {
  tipo: 'progresso';
  etapa: EtapaDoMotor;
  /** Na etapa "motor": o módulo que acabou de chegar, quantos já chegaram e o total. */
  arquivo?: string;
  feitos?: number;
  total?: number;
}
