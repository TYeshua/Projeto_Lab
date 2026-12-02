export const ALLOWED_ENGINE_FUNCTIONS = [
  'versao',
  'slots',
  'status_pesquisador',
  'exemplo_diagnostico',
  'validar_plano',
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
