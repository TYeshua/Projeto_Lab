import { useQuery } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type { AcademicLevel } from '../../types/domain';
import type { PilotFactsPayload } from '../../types/engine';

export interface PilotFactsFilters {
  labId: string;
  from: string;
  to: string;
  projectId?: string | null;
  level?: AcademicLevel | null;
}

export function usePilotFacts(filters: PilotFactsFilters, enabled = true) {
  return useQuery({
    queryKey: [
      'pilot-facts',
      filters.labId,
      filters.from,
      filters.to,
      filters.projectId ?? '',
      filters.level ?? '',
    ],
    enabled: Boolean(filters.labId && filters.from && filters.to) && enabled,
    retry: false,
    queryFn: async () =>
      unwrap(
        await db().rpc('pilot_facts', {
          p_lab: filters.labId,
          p_from: filters.from,
          p_to: filters.to,
          p_project: filters.projectId || null,
          p_level: filters.level || null,
        }),
      ) as PilotFactsPayload,
  });
}

export interface OpiniaoDoLab {
  id: string;
  kind: 'OPINIAO' | 'PROBLEMA' | 'EXCLUSAO';
  page: string;
  message: string;
  created_at: string;
  user: { full_name: string } | null;
}

/**
 * Opiniões e problemas enviados de dentro do laboratório. A política app_feedback_select
 * (Fase 1C) já permite que a coordenação leia as mensagens do próprio laboratório.
 */
export function useLabFeedback(labId: string, limite = 20) {
  return useQuery({
    queryKey: ['lab-feedback', labId, limite],
    enabled: Boolean(labId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('app_feedback')
          .select(
            'id,kind,page,message,created_at,user:profiles!app_feedback_user_id_fkey(full_name)',
          )
          .eq('lab_id', labId)
          .in('kind', ['OPINIAO', 'PROBLEMA'])
          .order('created_at', { ascending: false })
          .limit(limite),
      ) as unknown as OpiniaoDoLab[],
  });
}
