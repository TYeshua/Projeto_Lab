import type {
  AcademicLevel,
  ActivityCategory,
  ObjectiveType,
  PlanStatus,
  ReportFrequency,
} from '../../types/domain';

export interface ObjectiveDraft {
  id: string;
  type: ObjectiveType;
  description: string;
  position: number;
}

export interface StepDraft {
  id: string;
  objective_id: string | null;
  title: string;
  description: string;
  position: number;
}

/** Fase 2A (Bloco B): nível pela profundidade na hierarquia do cronograma. */
export type ScheduleLevel = 'MACRO' | 'ETAPA' | 'SUBETAPA' | 'MICRO';

export interface ActivityDraft {
  id: string;
  step_id: string | null;
  title: string;
  category: ActivityCategory;
  /** Meses da vigência (1 = mês do início), calculados das datas quando há datas. */
  start_month: number;
  end_month: number;
  position: number;
  /** Fase 2A (Bloco B): hierarquia, datas e marco. */
  parent_id: string | null;
  level: ScheduleLevel;
  start_date: string | null;
  end_date: string | null;
  is_milestone: boolean;
  responsible_id: string | null;
  /** Encarregados específicos desta atividade (vazio = toda a equipe do plano). */
  assignee_ids?: string[];
}

/** Fase 2A (Bloco B): a sucessora depende da predecessora (FS: termina para começar). */
export interface DependencyDraft {
  id: string;
  predecessor_id: string;
  successor_id: string;
  kind: 'FS' | 'SS' | 'FF' | 'SF';
}

export interface ReferenceDraft {
  id: string;
  citation: string;
  position: number;
}

/** Campos simples do plano editados no formulário (datas em ISO YYYY-MM-DD ou ''). */
export interface PlanFields {
  title: string;
  call_notice: string;
  /** Fase 2A: modalidade da bolsa (ScholarshipModality) ou ''. */
  grant_modality: string;
  /** Desde a Fase 2A, observação livre sobre a bolsa. */
  grant_type: string;
  knowledge_area: string;
  start_date: string;
  end_date: string;
  summary: string;
  introduction: string;
  justification: string;
  general_objective: string;
}

export const PLAN_FIELD_KEYS: (keyof PlanFields)[] = [
  'title',
  'call_notice',
  'grant_modality',
  'grant_type',
  'knowledge_area',
  'start_date',
  'end_date',
  'summary',
  'introduction',
  'justification',
  'general_objective',
];

/** Plano completo no mesmo formato do snapshot do banco e da entrada do engine. */
export interface PlanDraft extends PlanFields {
  objectives: ObjectiveDraft[];
  steps: StepDraft[];
  activities: ActivityDraft[];
  dependencies: DependencyDraft[];
  references: ReferenceDraft[];
}

export interface PlanMeta {
  id: string;
  project_id: string;
  /** Nulo só enquanto o plano criado pela coordenação aguarda o convite (Fase 2B, H1.1). */
  researcher_id: string | null;
  /** Quem criou o plano pela coordenação (H1.1); nulo quando o próprio bolsista criou. */
  created_by?: string | null;
  status: PlanStatus;
  updated_at: string;
  report_frequency: ReportFrequency | null;
  due_weekday: number | null;
  due_day_of_month: number | null;
  require_image: boolean;
  editor_last_tab?: number | null;
  project: {
    id: string;
    code: string;
    title: string;
    lab_id: string;
    lab?: { id: string; name: string; timezone: string } | null;
  } | null;
  researcher: { full_name: string; academic_level: AcademicLevel | null } | null;
  /** Convite pessoal do plano que aguarda o bolsista (só a coordenação lê). */
  pending_invite?: { code: string; expires_at: string; invited_email: string | null } | null;
  /** Co-encarregados adicionais além do responsável principal (planos compartilhados). */
  co_members?: {
    user_id: string;
    user: { full_name: string; academic_level: AcademicLevel | null } | null;
  }[];
}

export const TABS = [
  { n: 1, titulo: 'Dados institucionais' },
  { n: 2, titulo: 'Fundamentação' },
  { n: 3, titulo: 'Escopo e metas' },
  { n: 4, titulo: 'Metodologia' },
  { n: 5, titulo: 'Cronograma' },
  { n: 6, titulo: 'Referências' },
] as const;

/** Campos que podem receber comentário e o rótulo mostrado ao usuário, por aba. */
export const CAMPOS_POR_ABA: Record<number, { campo: string; rotulo: string }[]> = {
  1: [
    { campo: 'call_notice', rotulo: 'Edital' },
    { campo: 'grant_modality', rotulo: 'Modalidade da bolsa' },
    { campo: 'grant_type', rotulo: 'Observação sobre a bolsa' },
    { campo: 'knowledge_area', rotulo: 'Grande área' },
    { campo: 'start_date', rotulo: 'Início da vigência' },
    { campo: 'end_date', rotulo: 'Fim da vigência' },
  ],
  2: [
    { campo: 'title', rotulo: 'Título' },
    { campo: 'summary', rotulo: 'Resumo' },
    { campo: 'introduction', rotulo: 'Introdução' },
    { campo: 'justification', rotulo: 'Justificativa' },
  ],
  3: [
    { campo: 'general_objective', rotulo: 'Objetivo geral' },
    { campo: 'objectives', rotulo: 'Objetivos específicos' },
    { campo: 'expected_results', rotulo: 'Resultados esperados' },
  ],
  4: [{ campo: 'steps', rotulo: 'Etapas da metodologia' }],
  5: [{ campo: 'activities', rotulo: 'Atividades do cronograma' }],
  6: [{ campo: 'references', rotulo: 'Referências' }],
};

export function rotuloDoCampo(campo: string | null): string {
  if (!campo) return 'Comentário geral';
  for (const lista of Object.values(CAMPOS_POR_ABA)) {
    const achado = lista.find((c) => c.campo === campo);
    if (achado) return achado.rotulo;
  }
  return campo;
}

export const CATEGORIA_LABEL: Record<ActivityCategory, string> = {
  METHODOLOGY: 'Metodologia',
  PUBLICATION: 'Publicação',
  IP_SOFTWARE: 'Propriedade intelectual',
  INSTITUTIONAL: 'Institucional',
};

export function emptyDraft(): PlanDraft {
  return {
    title: '',
    call_notice: '',
    grant_modality: '',
    grant_type: '',
    knowledge_area: '',
    start_date: '',
    end_date: '',
    summary: '',
    introduction: '',
    justification: '',
    general_objective: '',
    objectives: [],
    steps: [],
    activities: [],
    dependencies: [],
    references: [],
  };
}

export interface ValidationItem {
  aba: number;
  campo: string;
  mensagem: string;
}

export interface ValidationResult {
  erros: ValidationItem[];
  avisos: ValidationItem[];
  total_meses: number | null;
  completude: number;
}
