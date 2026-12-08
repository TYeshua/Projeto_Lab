// Plano já em andamento: dispensar prazos anteriores ("acompanhar a partir de") e registrar o
// avanço já feito por atividade. Só quem supervisiona o plano, nunca o próprio bolsista.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type { ActivityDraft } from './planTypes';

export interface AdesaoDoPlano {
  plan_id: string;
  follow_from: string;
  waived_slots: number;
  note: string;
  set_at: string;
}

export function useAdesaoDoPlano(planId: string, enabled = true) {
  return useQuery({
    queryKey: ['adesao', planId],
    enabled: Boolean(planId) && enabled,
    queryFn: async () =>
      unwrap(
        await db()
          .from('plan_adoptions')
          .select('plan_id, follow_from, waived_slots, note, set_at')
          .eq('plan_id', planId)
          .maybeSingle(),
      ) as AdesaoDoPlano | null,
  });
}

export function usePodeAjustarPlanoEmAndamento(planId: string, enabled = true) {
  return useQuery({
    queryKey: ['pode-ajustar-em-andamento', planId],
    enabled: Boolean(planId) && enabled,
    queryFn: async () =>
      Boolean(unwrap(await db().rpc('can_adjust_ongoing_plan', { p_plan: planId }))),
  });
}

function atualizar(qc: QueryClient, planId: string) {
  for (const chave of ['adesao', 'report-slots', 'prazos', 'activity-progress']) {
    void qc.invalidateQueries({ queryKey: [chave, planId] });
  }
}

export function useAcompanharAPartirDe(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { desde: string; justificativa: string }) =>
      unwrap(
        await db().rpc('set_plan_follow_from', {
          p_plan: planId,
          p_desde: input.desde,
          p_justificativa: input.justificativa,
        }),
      ) as { retirados: number; recriados: number },
    onSuccess: () => atualizar(qc, planId),
  });
}

export function useRegistrarAvancoAnterior(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      avancos: { atividade: string; avanco: number }[];
      justificativa: string;
    }) =>
      unwrap(
        await db().rpc('set_activity_baselines', {
          p_plan: planId,
          p_avancos: input.avancos,
          p_justificativa: input.justificativa,
        }),
      ) as number,
    onSuccess: () => atualizar(qc, planId),
  });
}

/** Atividades sem subatividades (as etapas somam as filhas). */
export function atividadesFolha(atividades: ActivityDraft[]): ActivityDraft[] {
  const pais = new Set(atividades.map((a) => a.parent_id).filter(Boolean));
  return atividades.filter((a) => !pais.has(a.id));
}

// ---------------------------------------------------------------- pedido do próprio bolsista

export interface PedidoDeAvanco {
  id: string;
  items: { atividade: string; avanco: number }[];
  note: string;
  status: 'PENDENTE' | 'APROVADO' | 'RECUSADO' | 'SUBSTITUIDO';
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  requester: { full_name: string } | null;
}

/** O pedido mais recente (pendente ou já decidido) do plano. */
export function useUltimoPedidoDeAvanco(planId: string, enabled = true) {
  return useQuery({
    queryKey: ['pedido-avanco', planId],
    enabled: Boolean(planId) && enabled,
    queryFn: async () =>
      unwrap(
        await db()
          .from('baseline_requests')
          .select(
            'id, items, note, status, created_at, decided_at, decision_note, requester:profiles!baseline_requests_requested_by_fkey(full_name)',
          )
          .eq('plan_id', planId)
          .neq('status', 'SUBSTITUIDO')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ) as PedidoDeAvanco | null,
  });
}

export function usePodePedirAvanco(planId: string, enabled = true) {
  return useQuery({
    queryKey: ['pode-pedir-avanco', planId],
    enabled: Boolean(planId) && enabled,
    queryFn: async () =>
      Boolean(unwrap(await db().rpc('can_request_baseline', { p_plan: planId }))),
  });
}

export function usePedirAvanco(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      avancos: { atividade: string; avanco: number }[];
      justificativa: string;
    }) =>
      unwrap(
        await db().rpc('request_activity_baselines', {
          p_plan: planId,
          p_avancos: input.avancos,
          p_justificativa: input.justificativa,
        }),
      ) as string,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['pedido-avanco', planId] }),
  });
}

export function useDecidirPedidoDeAvanco(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { pedido: string; aprovar: boolean; nota: string | null }) => {
      unwrap(
        await db().rpc('decide_baseline_request', {
          p_request: input.pedido,
          p_aprovar: input.aprovar,
          p_nota: input.nota,
        }),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pedido-avanco', planId] });
      atualizar(qc, planId);
    },
  });
}
