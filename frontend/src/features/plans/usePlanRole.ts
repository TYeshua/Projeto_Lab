import { useQuery } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type { PlanPermissions } from '../../types/domain';
import type { PlanMeta } from './planTypes';

const SEM_PERMISSAO: PlanPermissions = {
  can_view: false,
  can_edit: false,
  can_supervise: false,
  is_owner: false,
  is_lab_admin: false,
};

/**
 * Permissões do usuário sobre um plano, calculadas no banco (my_plan_permissions):
 * dono, quem supervisiona (coordenação, vice, supervisor do projeto ou orientador designado)
 * e se administra o laboratório.
 */
export function usePlanRole(meta: PlanMeta | undefined) {
  const consulta = useQuery({
    queryKey: ['permissoes-plano', meta?.id, meta?.status],
    enabled: Boolean(meta),
    queryFn: async () =>
      unwrap(await db().rpc('my_plan_permissions', { p_plan: meta?.id })) as PlanPermissions,
  });
  const p = consulta.data ?? SEM_PERMISSAO;
  return {
    dono: p.is_owner,
    supervisiona: p.can_supervise,
    administra: p.is_lab_admin,
    comoCoordenacao: p.edit_as_coordination === true,
    alteracoesPendentes: p.changes_pending === true,
    carregando: consulta.isLoading,
  };
}
