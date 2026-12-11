import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type {
  AcademicLevel,
  FieldComment,
  PlanStatus,
  PlanTeamMember,
  ReportFrequency,
} from '../../types/domain';
import type { EngineSlotItem } from '../../types/engine';
import { useAuth } from '../auth/AuthContext';
import { CHILD_KEYS, isEmptyDiff, type PlanDiff } from './planDiff';
import { hojeIsoLocal } from '../reports/reportUtils';
import {
  PLAN_FIELD_KEYS,
  type ActivityDraft,
  type DependencyDraft,
  type ObjectiveDraft,
  type PlanDraft,
  type PlanFields,
  type PlanMeta,
  type ReferenceDraft,
  type StepDraft,
  type ValidationItem,
} from './planTypes';

const PLAN_SELECT = `
  id, project_id, researcher_id, created_by, status, updated_at, report_frequency, due_weekday, due_day_of_month, require_image, editor_last_tab,
  title, call_notice, grant_modality, grant_type, knowledge_area, start_date, end_date, summary, introduction, justification, general_objective,
  project:umbrella_projects(id, code, title, lab_id, lab:laboratories(id, name, timezone)),
  researcher:profiles!work_plans_researcher_id_fkey(full_name, academic_level),
  pending_invite:invites!work_plans_pending_invite_id_fkey(code, expires_at, invited_email),
  co_members:work_plan_members(user_id, user:profiles!work_plan_members_user_id_fkey(full_name, academic_level)),
  objectives:plan_objectives(id, type, description, position),
  steps:methodology_steps(id, objective_id, title, description, position),
  activities:schedule_activities(id, step_id, title, category, start_month, end_month, position, parent_id, level, start_date, end_date, is_milestone, responsible_id, assignees:schedule_activity_assignees(user_id)),
  dependencies:schedule_dependencies(id, predecessor_id, successor_id, kind),
  references:plan_references(id, citation, position)
`;

/**
 * Resumo do plano para as listas (início, "Meus planos", fila da coordenação): só o que elas
 * mostram. O conteúdo inteiro (objetivos, cronograma com responsáveis, referências) é pesado e
 * o banco confere a permissão de cada linha aninhada: para a coordenação com vários planos,
 * carregar tudo levava segundos (medido pelos robôs na homologação, 08/12/2026).
 */
const PLAN_SELECT_RESUMO = `
  id, project_id, researcher_id, status, updated_at, report_frequency, due_weekday, due_day_of_month, require_image,
  title, start_date, end_date,
  project:umbrella_projects(id, code, title, lab_id, lab:laboratories(id, name, timezone)),
  researcher:profiles!work_plans_researcher_id_fkey(full_name, academic_level),
  co_members:work_plan_members(user_id, user:profiles!work_plan_members_user_id_fkey(full_name, academic_level))
`;

// Fase 2A (Bloco B): os campos novos têm padrão (dados antigos e fixturas não os trazem).
type RawActivityRow = Omit<
  ActivityDraft,
  | 'assignee_ids'
  | 'parent_id'
  | 'level'
  | 'is_milestone'
  | 'start_date'
  | 'end_date'
  | 'responsible_id'
> &
  Partial<ActivityDraft> & {
    assignees?: { user_id: string }[];
  };

type PlanRow = PlanMeta &
  Record<keyof PlanFields, string | null> & {
    objectives: ObjectiveDraft[];
    steps: (Omit<StepDraft, 'description'> & { description: string | null })[];
    activities: RawActivityRow[];
    dependencies?: DependencyDraft[] | null;
    references: ReferenceDraft[];
  };

export interface LoadedPlan {
  meta: PlanMeta;
  draft: PlanDraft;
}

const porPosicao = <T extends { position: number; id: string }>(a: T, b: T) =>
  a.position - b.position || a.id.localeCompare(b.id);

export function rowToLoadedPlan(row: PlanRow): LoadedPlan {
  const fields = Object.fromEntries(
    PLAN_FIELD_KEYS.map((k) => [k, row[k] ?? '']),
  ) as unknown as PlanFields;
  return {
    meta: {
      id: row.id,
      project_id: row.project_id,
      researcher_id: row.researcher_id,
      created_by: row.created_by ?? null,
      status: row.status,
      updated_at: row.updated_at,
      report_frequency: row.report_frequency,
      due_weekday: row.due_weekday,
      due_day_of_month: row.due_day_of_month,
      require_image: row.require_image,
      editor_last_tab: row.editor_last_tab ?? null,
      project: row.project,
      researcher: row.researcher,
      pending_invite: row.pending_invite ?? null,
      co_members: row.co_members ?? [],
    },
    draft: {
      ...fields,
      objectives: [...(row.objectives ?? [])].sort(porPosicao),
      steps: [...(row.steps ?? [])]
        .sort(porPosicao)
        .map((s) => ({ ...s, description: s.description ?? '' })),
      activities: [...(row.activities ?? [])].sort(porPosicao).map((a) => {
        const ids = (a.assignees ?? []).map((x) => x.user_id);
        const base: ActivityDraft = {
          id: a.id,
          step_id: a.step_id,
          title: a.title,
          category: a.category,
          start_month: a.start_month,
          end_month: a.end_month,
          position: a.position,
          parent_id: a.parent_id ?? null,
          level: a.level ?? 'MACRO',
          start_date: a.start_date ?? null,
          end_date: a.end_date ?? null,
          is_milestone: a.is_milestone ?? false,
          responsible_id: a.responsible_id ?? null,
        };
        return ids.length > 0 ? { ...base, assignee_ids: ids } : base;
      }),
      dependencies: [...(row.dependencies ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
      references: [...(row.references ?? [])].sort(porPosicao),
    },
  };
}

/** Lista ordenada dos encarregados do plano (responsável principal + co-encarregados). */
export function equipeDoPlano(meta: PlanMeta): PlanTeamMember[] {
  const equipe: PlanTeamMember[] = [
    {
      user_id: meta.researcher_id ?? '',
      full_name: meta.researcher_id
        ? (meta.researcher?.full_name ?? 'Pesquisador(a)')
        : 'Aguardando o bolsista (convite)',
      academic_level: meta.researcher?.academic_level ?? null,
      is_primary: true,
    },
  ];
  const vistos = new Set<string>([meta.researcher_id ?? '']);
  for (const m of meta.co_members ?? []) {
    if (vistos.has(m.user_id)) continue;
    vistos.add(m.user_id);
    equipe.push({
      user_id: m.user_id,
      full_name: m.user?.full_name ?? 'Pesquisador(a)',
      academic_level: m.user?.academic_level ?? null,
      is_primary: false,
    });
  }
  return equipe;
}

/** Verdadeiro se o usuário é o responsável principal ou co-encarregado do plano. */
export function ehEncarregadoDoPlano(meta: PlanMeta, userId: string | undefined): boolean {
  if (!userId) return false;
  if (meta.researcher_id === userId) return true;
  return (meta.co_members ?? []).some((m) => m.user_id === userId);
}

/** Nomes curtos da equipe para exibir em listas e cabeçalhos. */
export function rotuloEquipe(meta: PlanMeta): string {
  const equipe = equipeDoPlano(meta);
  if (equipe.length <= 1) return equipe[0]?.full_name ?? '';
  if (equipe.length === 2) return `${equipe[0]?.full_name} e ${equipe[1]?.full_name}`;
  return `${equipe[0]?.full_name} + ${equipe.length - 1} encarregados`;
}

export async function fetchPlan(id: string): Promise<LoadedPlan> {
  const row = unwrap(
    await db().from('work_plans').select(PLAN_SELECT).eq('id', id).single(),
  ) as unknown as PlanRow;
  return rowToLoadedPlan(row);
}

export function usePlan(id: string | undefined) {
  return useQuery({
    queryKey: ['plano', id],
    enabled: Boolean(id),
    queryFn: () => fetchPlan(id as string),
  });
}

/** B1: grava a última aba aberta no editor de plano para medir desistência por aba. */
export async function savePlanEditorLastTab(planId: string, tab: number): Promise<void> {
  if (tab < 1 || tab > 6) return;
  await db().from('work_plans').update({ editor_last_tab: tab }).eq('id', planId);
}

/**
 * Planos visíveis ao usuário (os próprios e os dos projetos que coordena ou revisa), em
 * RESUMO: meta, título e vigência; as listas do conteúdo vêm vazias. Quem precisa do plano
 * inteiro usa usePlan(id).
 */
export function useVisiblePlans() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['planos-visiveis', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const rows = unwrap(
        await db()
          .from('work_plans')
          .select(PLAN_SELECT_RESUMO)
          .order('updated_at', { ascending: false }),
      ) as unknown as PlanRow[];
      return rows.map(rowToLoadedPlan);
    },
  });
}

const vazioParaNulo = (valor: string) => (valor.trim() === '' ? null : valor);

function patchDosCampos(fields: Partial<PlanFields>): Record<string, string | null> {
  const patch: Record<string, string | null> = {};
  for (const [key, valor] of Object.entries(fields) as [keyof PlanFields, string][]) {
    patch[key] = key === 'title' ? valor : vazioParaNulo(valor);
  }
  return patch;
}

const TABELA: Record<(typeof CHILD_KEYS)[number], string> = {
  objectives: 'plan_objectives',
  steps: 'methodology_steps',
  activities: 'schedule_activities',
  dependencies: 'schedule_dependencies',
  references: 'plan_references',
};

/** Grava o diff: campos, depois filhos em ordem de dependência (objetivos → etapas → atividades). */
export async function savePlanDiff(planId: string, diff: PlanDiff): Promise<void> {
  if (isEmptyDiff(diff)) return;
  const client = db();
  if (Object.keys(diff.fields).length > 0) {
    unwrap(await client.from('work_plans').update(patchDosCampos(diff.fields)).eq('id', planId));
  }
  for (const key of CHILD_KEYS) {
    const linhas = diff.upserts[key];
    if (linhas.length > 0) {
      const comPlano = (linhas as { id: string }[]).map((l) => {
        const linha: Record<string, unknown> = { ...l, plan_id: planId };
        if (key === 'steps') linha.description = vazioParaNulo(String(linha.description ?? ''));
        if (key === 'activities') delete linha.assignee_ids;
        return linha;
      });
      unwrap(await client.from(TABELA[key]).upsert(comPlano));
      if (key === 'activities') {
        for (const a of linhas as ActivityDraft[]) {
          if (a.assignee_ids !== undefined) {
            unwrap(
              await client.rpc('set_activity_assignees', {
                p_activity: a.id,
                p_user_ids: a.assignee_ids,
              }),
            );
          }
        }
      }
    }
  }
  for (const key of [...CHILD_KEYS].reverse()) {
    const ids = diff.deletes[key];
    if (ids.length > 0) {
      unwrap(await client.from(TABELA[key]).delete().in('id', ids));
    }
  }
}

export interface SubmitResult {
  ok: boolean;
  erros: ValidationItem[];
}

export async function submitPlan(planId: string): Promise<SubmitResult> {
  return unwrap(await db().rpc('submit_plan', { p_plan: planId })) as SubmitResult;
}

export function useComments(planId: string | undefined) {
  return useQuery({
    queryKey: ['comentarios', planId],
    enabled: Boolean(planId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('field_comments')
          .select(
            'id, plan_id, tab, field, author_id, body, resolved, resolved_at, created_at, author:profiles!field_comments_author_id_fkey(full_name)',
          )
          .eq('plan_id', planId as string)
          .order('created_at'),
      ) as unknown as FieldComment[],
  });
}

export function useAddComment(planId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { tab: number; field: string | null; body: string }) =>
      unwrap(
        await db().from('field_comments').insert({
          plan_id: planId,
          tab: input.tab,
          field: input.field,
          body: input.body.trim(),
          author_id: user?.id,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comentarios', planId] }),
  });
}

export function useResolveComment(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; resolved: boolean }) =>
      unwrap(
        await db().from('field_comments').update({ resolved: input.resolved }).eq('id', input.id),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comentarios', planId] }),
  });
}

export function useRequestRevision(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (comment: string) =>
      unwrap(await db().rpc('request_plan_revision', { p_plan: planId, p_comment: comment })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plano', planId] });
      void qc.invalidateQueries({ queryKey: ['comentarios', planId] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    },
  });
}

export interface ApproveInput {
  frequency: ReportFrequency;
  dueWeekday: number | null;
  dueDay: number | null;
  requireImage: boolean;
  /** Plano já em andamento: acompanhar a partir desta data (dispensa os prazos anteriores). */
  acompanharDesde?: { desde: string; justificativa: string } | null;
}

export async function previewPlanSlots(
  planId: string,
  frequency: ReportFrequency,
  cut: number,
): Promise<EngineSlotItem[]> {
  return unwrap(
    await db().rpc('preview_plan_slots', {
      p_plan: planId,
      p_frequency: frequency,
      p_cut: cut,
    }),
  ) as EngineSlotItem[];
}

export function useApprovePlan(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ApproveInput) => {
      const res = unwrap(
        await db().rpc('approve_plan', {
          p_plan: planId,
          p_frequency: input.frequency,
          p_due_weekday: input.dueWeekday,
          p_due_day: input.dueDay,
          p_require_image: input.requireImage,
        }),
      ) as { version_number: number; slots: number };
      if (input.acompanharDesde) {
        unwrap(
          await db().rpc('set_plan_follow_from', {
            p_plan: planId,
            p_desde: input.acompanharDesde.desde,
            p_justificativa: input.acompanharDesde.justificativa,
          }),
        );
      }
      return res;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['adesao', planId] });
      void qc.invalidateQueries({ queryKey: ['report-slots', planId] });
      void qc.invalidateQueries({ queryKey: ['plano', planId] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
      void qc.invalidateQueries({ queryKey: ['prazos', planId] });
    },
  });
}

export function useUpcomingSlots(planId: string, status: PlanStatus | undefined) {
  return useQuery({
    queryKey: ['prazos', planId],
    enabled: status === 'APPROVED' || status === 'SUSPENDED' || status === 'COMPLETED',
    queryFn: async () => {
      const hoje = hojeIsoLocal();
      const [proximos, total] = await Promise.all([
        db()
          .from('report_slots')
          .select('id, period_start, period_end, due_date')
          .eq('plan_id', planId)
          .gte('due_date', hoje)
          .order('due_date')
          .limit(3),
        db()
          .from('report_slots')
          .select('id', { count: 'exact', head: true })
          .eq('plan_id', planId),
      ]);
      return {
        proximos: unwrap(proximos) as EngineSlotItem[],
        total: total.count ?? 0,
      };
    },
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { projectId: string; title: string; copyFrom: string | null }) => {
      if (input.copyFrom) {
        return unwrap(
          await db().rpc('duplicate_plan', {
            p_source: input.copyFrom,
            p_target_project: input.projectId,
          }),
        ) as string;
      }
      const id = crypto.randomUUID();
      unwrap(
        await db().from('work_plans').insert({
          id,
          project_id: input.projectId,
          researcher_id: user?.id,
          title: input.title.trim(),
        }),
      );
      return id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planos-visiveis'] }),
  });
}

export function useSetPlanStatus(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { status: PlanStatus; reason: string }) =>
      unwrap(
        await db().rpc('set_plan_status', {
          p_plan: planId,
          p_status: input.status,
          p_reason: input.reason,
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plano', planId] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    },
  });
}

/** Ids dos planos que o usuário supervisiona (coordenação, vice, supervisor do projeto ou orientação). */
export function useSupervisedPlanIds() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['planos-supervisionados', user?.id],
    enabled: Boolean(user),
    queryFn: async () => unwrap(await db().rpc('supervised_plan_ids')) as string[],
  });
}

export interface ProjectResearcherOption {
  user_id: string;
  full_name: string;
  academic_level: AcademicLevel | null;
}

export function useProjectResearchers(projectId: string | undefined) {
  return useQuery({
    queryKey: ['projeto-pesquisadores', projectId],
    enabled: Boolean(projectId),
    queryFn: async () =>
      (unwrap(
        await db().rpc('list_project_researchers', { p_project: projectId }),
      ) as unknown as ProjectResearcherOption[]) ?? [],
  });
}

export function useAddPlanMember(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      unwrap(await db().rpc('add_plan_member', { p_plan: planId, p_user: userId }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plano', planId] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    },
  });
}

export function useRemovePlanMember(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      unwrap(await db().rpc('remove_plan_member', { p_plan: planId, p_user: userId }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plano', planId] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    },
  });
}

export function useSetActivityAssignees(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ activityId, userIds }: { activityId: string; userIds: string[] }) => {
      unwrap(
        await db().rpc('set_activity_assignees', {
          p_activity: activityId,
          p_user_ids: userIds,
        }),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plano', planId] });
    },
  });
}
