import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { modoDemonstracao } from '../../lib/supabase';
import { db, erroDoBanco, erroParaUsuario, unwrap } from '../../lib/db';
import type {
  AcademicLevel,
  ActivityProgressRow,
  PeriodicReportDetail,
  ReportSlotRow,
  ReviewAction,
  ReviewQueueItem,
  ReviewQueuePageResult,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { compressReportImage } from './imageCompression';

export const REPORT_BUCKET = 'evidencias';
const SIGNED_URL_TTL_SECONDS = 3600;

const REPORT_DETAIL_SELECT = `
  id, slot_id, plan_id, researcher_id, did_text, blocked_text, next_text, status, submitted_at, resubmitted_at, updated_at,
  slot:report_slots(id, period_start, period_end, due_date),
  plan:work_plans(id, title, start_date, end_date, require_image, project_id, project:umbrella_projects(code, title, lab:laboratories(id, name, timezone))),
  researcher:profiles!periodic_reports_researcher_id_fkey(full_name, academic_level),
  activities:report_activities(id, report_id, activity_id, is_out_of_scope, out_of_scope_title, reported_progress, activity:schedule_activities(title)),
  evidences:report_evidences(id, report_id, type, storage_path, url, caption, mime_type, created_at),
  reviews:report_reviews(id, report_id, reviewer_id, action, comment, created_at, reviewer:profiles!report_reviews_reviewer_id_fkey(full_name))
`;

export function useReportSlots(planId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['report-slots', planId],
    enabled: Boolean(planId) && enabled,
    queryFn: async () =>
      unwrap(await db().rpc('my_report_slots', { p_plan: planId })) as ReportSlotRow[],
  });
}

export function useActivityProgress(planId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['activity-progress', planId],
    enabled: Boolean(planId) && enabled,
    queryFn: async () => {
      const rows = unwrap(
        await db()
          .from('activity_progress')
          .select('activity_id, plan_id, validated_progress, last_validated_at, baseline_progress')
          .eq('plan_id', planId as string),
      ) as ActivityProgressRow[];
      const map: Record<string, number> = {};
      /** Avanço declarado na adesão (plano já em andamento), quando houver. */
      const declarado: Record<string, number> = {};
      for (const row of rows) {
        map[row.activity_id] = Number(row.validated_progress ?? 0);
        if (Number(row.baseline_progress ?? 0) > 0) {
          declarado[row.activity_id] = Number(row.baseline_progress);
        }
      }
      return { rows, map, declarado };
    },
  });
}

export function useReportBySlot(slotId: string | undefined) {
  return useQuery({
    queryKey: ['report-by-slot', slotId],
    enabled: Boolean(slotId),
    queryFn: async () => {
      const { data, error } = await db()
        .from('periodic_reports')
        .select(REPORT_DETAIL_SELECT)
        .eq('slot_id', slotId as string)
        .maybeSingle();
      if (error) throw erroDoBanco(error);
      if (!data) return null;
      const detail = data as unknown as PeriodicReportDetail;
      detail.reviews = [...(detail.reviews ?? [])].sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      );
      return detail;
    },
  });
}

export function useReportDetail(reportId: string | undefined) {
  return useQuery({
    queryKey: ['report-detail', reportId],
    enabled: Boolean(reportId),
    queryFn: async () => {
      const detail = unwrap(
        await db()
          .from('periodic_reports')
          .select(REPORT_DETAIL_SELECT)
          .eq('id', reportId as string)
          .single(),
      ) as unknown as PeriodicReportDetail;
      detail.reviews = [...(detail.reviews ?? [])].sort((a, b) =>
        a.created_at.localeCompare(b.created_at),
      );
      return detail;
    },
  });
}

export interface ReviewQueueFilters {
  projectId?: string | null;
  level?: AcademicLevel | null;
  onlyLate?: boolean;
  onlyResubmitted?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
}

export function useReviewQueuePage(filters: ReviewQueueFilters = {}) {
  const { user } = useAuth();
  const limit = filters.limit ?? 50;
  const offset = filters.offset ?? 0;
  return useQuery({
    queryKey: [
      'review-queue-page',
      user?.id,
      filters.projectId ?? '',
      filters.level ?? '',
      Boolean(filters.onlyLate),
      Boolean(filters.onlyResubmitted),
      (filters.search ?? '').trim(),
      limit,
      offset,
    ],
    enabled: Boolean(user),
    queryFn: async () =>
      unwrap(
        await db().rpc('review_queue_page', {
          p_project: filters.projectId || null,
          p_level: filters.level || null,
          p_only_late: Boolean(filters.onlyLate),
          p_only_resubmitted: Boolean(filters.onlyResubmitted),
          p_search: (filters.search ?? '').trim() || null,
          p_limit: limit,
          p_offset: offset,
        }),
      ) as ReviewQueuePageResult,
  });
}

export function useReviewQueue() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['review-queue', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = unwrap(
        await db().rpc('review_queue_page', {
          p_limit: 50,
          p_offset: 0,
        }),
      ) as ReviewQueuePageResult;
      return res.items as ReviewQueueItem[];
    },
  });
}

export interface ActivitySubmissionInput {
  activity_id?: string;
  out_of_scope_title?: string;
  reported_progress: number | null;
}

export interface EvidenceSubmissionInput {
  type: 'IMAGE' | 'EXTERNAL_LINK';
  storage_path?: string;
  url?: string;
  caption?: string;
  mime_type?: string;
}

export interface SubmitReportPayload {
  slotId: string;
  reportId: string;
  didText: string;
  blockedText: string;
  nextText: string;
  activities: ActivitySubmissionInput[];
  evidences: EvidenceSubmissionInput[];
  composeSeconds?: number | null;
}

export function useSubmitReport(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SubmitReportPayload) =>
      unwrap(
        await db().rpc('submit_report', {
          p_slot: input.slotId,
          p_report_id: input.reportId,
          p_did: input.didText,
          p_blocked: input.blockedText.trim() || null,
          p_next: input.nextText.trim() || null,
          p_activities: input.activities,
          p_evidences: input.evidences,
          p_compose_seconds: input.composeSeconds ?? null,
        }),
      ) as string,
    onSuccess: (_id, vars) => {
      void qc.invalidateQueries({ queryKey: ['report-slots', planId] });
      void qc.invalidateQueries({ queryKey: ['report-by-slot', vars.slotId] });
      void qc.invalidateQueries({ queryKey: ['review-queue'] });
      void qc.invalidateQueries({ queryKey: ['review-queue-page'] });
      void qc.invalidateQueries({ queryKey: ['activity-progress', planId] });
    },
  });
}

export interface ResubmitReportPayload {
  reportId: string;
  slotId: string;
  didText: string;
  blockedText: string;
  nextText: string;
  activities: ActivitySubmissionInput[];
  evidences: EvidenceSubmissionInput[];
  removedStoragePaths: string[];
}

export function useResubmitReport(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ResubmitReportPayload) => {
      unwrap(
        await db().rpc('resubmit_report', {
          p_report: input.reportId,
          p_did: input.didText,
          p_blocked: input.blockedText.trim() || null,
          p_next: input.nextText.trim() || null,
          p_activities: input.activities,
          p_evidences: input.evidences,
        }),
      );
      if (input.removedStoragePaths.length > 0) {
        // Limpeza pós-sucesso via Storage API (o Supabase bloqueia DELETE SQL direto em storage.objects).
        await db()
          .storage.from(REPORT_BUCKET)
          .remove(input.removedStoragePaths)
          .catch(() => undefined);
      }
    },
    onSuccess: (_void, vars) => {
      void qc.invalidateQueries({ queryKey: ['report-slots', planId] });
      void qc.invalidateQueries({ queryKey: ['report-by-slot', vars.slotId] });
      void qc.invalidateQueries({ queryKey: ['report-detail', vars.reportId] });
      void qc.invalidateQueries({ queryKey: ['review-queue'] });
      void qc.invalidateQueries({ queryKey: ['review-queue-page'] });
      void qc.invalidateQueries({ queryKey: ['activity-progress', planId] });
    },
  });
}

export function useReviewReport() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      reportId: string;
      planId: string;
      slotId: string;
      action: ReviewAction;
      comment: string;
    }) => {
      if (!user) throw erroParaUsuario('Entre na sua conta para registrar a revisão.');
      const trimmed = input.comment.trim();
      unwrap(
        await db()
          .from('report_reviews')
          .insert({
            report_id: input.reportId,
            reviewer_id: user.id,
            action: input.action,
            comment: trimmed ? trimmed : null,
          }),
      );
    },
    onSuccess: (_void, vars) => {
      void qc.invalidateQueries({ queryKey: ['review-queue'] });
      void qc.invalidateQueries({ queryKey: ['review-queue-page'] });
      void qc.invalidateQueries({ queryKey: ['report-detail', vars.reportId] });
      void qc.invalidateQueries({ queryKey: ['report-by-slot', vars.slotId] });
      void qc.invalidateQueries({ queryKey: ['report-slots', vars.planId] });
      void qc.invalidateQueries({ queryKey: ['activity-progress', vars.planId] });
    },
  });
}

export async function createSignedEvidenceUrl(storagePath: string): Promise<string> {
  if (modoDemonstracao) {
    // Demonstração: uma imagem sintética, sem ir ao Storage.
    return (await import('../../demo/servidorDemo')).IMAGEM_EVIDENCIA_DEMO;
  }
  const { data, error } = await db()
    .storage.from(REPORT_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    throw error
      ? erroDoBanco(error)
      : erroParaUsuario('Não foi possível gerar o link temporário da imagem.');
  }
  return data.signedUrl;
}

export interface UploadedEvidenceImage {
  storage_path: string;
  sizeBytes: number;
  previewUrl: string;
}

export async function uploadCompressedEvidence(
  planId: string,
  slotId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadedEvidenceImage> {
  onProgress?.(15);
  const compressed = await compressReportImage(file);
  onProgress?.(55);

  const objectName = `${planId}/${slotId}/${crypto.randomUUID()}.webp`;
  const { error } = await db().storage.from(REPORT_BUCKET).upload(objectName, compressed, {
    contentType: 'image/webp',
    upsert: false,
  });
  if (error) {
    throw erroDoBanco(error);
  }
  onProgress?.(85);
  const signedUrl = await createSignedEvidenceUrl(objectName);
  onProgress?.(100);

  return {
    storage_path: objectName,
    sizeBytes: compressed.size,
    previewUrl: signedUrl,
  };
}

export async function removeEvidenceObject(storagePath: string): Promise<void> {
  await db()
    .storage.from(REPORT_BUCKET)
    .remove([storagePath])
    .catch(() => undefined);
}
