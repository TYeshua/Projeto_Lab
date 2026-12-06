// Banco de egressos (Fase 2A, Bloco F): só a coordenação e a vice do laboratório (aal2).
import { useMutation, useQuery } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type { Egresso } from '../../lib/egressos';

export function useEgressos(labId: string) {
  return useQuery({
    queryKey: ['egressos', labId],
    enabled: Boolean(labId),
    queryFn: async () => unwrap(await db().rpc('lab_alumni', { p_lab: labId })) as Egresso[],
  });
}

/** Busca as linhas pela RPC que registra a exportação em audit_log. */
export function useExportarEgressos(labId: string) {
  return useMutation({
    mutationFn: async () =>
      unwrap(await db().rpc('export_lab_alumni', { p_lab: labId })) as Egresso[],
  });
}
