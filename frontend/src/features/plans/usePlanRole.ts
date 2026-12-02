import { useMyLabs, useMyMemberships } from '../lab/labApi';
import { useAuth } from '../auth/AuthContext';
import type { PlanMeta } from './planTypes';

/** Papel do usuário em relação a um plano: dono, coordenador do projeto e/ou revisor ativo. */
export function usePlanRole(meta: PlanMeta | undefined) {
  const { user } = useAuth();
  const labs = useMyLabs();
  const memberships = useMyMemberships();
  const dono = Boolean(meta && user && meta.researcher_id === user.id);
  const coordenador = Boolean(
    meta?.project && (labs.data ?? []).some((l) => l.id === meta.project?.lab_id),
  );
  const revisor = Boolean(
    meta &&
    (memberships.data ?? []).some(
      (m) => m.project_id === meta.project_id && m.role === 'REVIEWER' && m.status === 'ACTIVE',
    ),
  );
  return { dono, coordenador, revisor, carregando: labs.isLoading || memberships.isLoading };
}
