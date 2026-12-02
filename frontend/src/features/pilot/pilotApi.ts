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
