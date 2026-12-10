// Fase 2B (H1): ações da coordenação sobre planos, relatórios e perfis de membros. A regra mora
// no banco (coordinates_plan, coordinates_report, coordinates_person); aqui só chamamos as RPCs.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type { ReportFrequency } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

export interface PlanoCriado {
  plan_id: string;
  invite_code: string | null;
  invite_expires_at: string | null;
}

/** Link do convite pessoal (o mesmo formato dos convites do projeto). */
export function linkDoConvite(codigo: string, origem = window.location.origin): string {
  return `${origem}/convite/${encodeURIComponent(codigo)}`;
}

export function useCriarPlanoPelaCoordenacao(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      titulo: string;
      pesquisador: string | null;
      email: string | null;
      dias?: number;
    }) =>
      unwrap(
        await db().rpc('coordinator_create_plan', {
          p_project: projectId,
          p_title: input.titulo,
          p_researcher: input.pesquisador,
          p_invited_email: input.email,
          p_days_valid: input.dias ?? 30,
        }),
      ) as PlanoCriado,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
      void qc.invalidateQueries({ queryKey: ['projeto', projectId] });
    },
  });
}

function invalidarPlano(qc: ReturnType<typeof useQueryClient>, planId: string) {
  void qc.invalidateQueries({ queryKey: ['plano', planId] });
  void qc.invalidateQueries({ queryKey: ['permissoes-plano', planId] });
  void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
  void qc.invalidateQueries({ queryKey: ['prazos-do-plano', planId] });
}

export function useRegistrarAlteracao(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (motivo: string) =>
      unwrap(
        await db().rpc('coordinator_publish_plan_changes', { p_plan: planId, p_reason: motivo }),
      ) as { version_number: number },
    onSuccess: () => invalidarPlano(qc, planId),
  });
}

export function useRegrasDeRelatorio(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      frequencia: ReportFrequency;
      diaDaSemana: number | null;
      diaDoMes: number | null;
      exigeImagem: boolean;
      motivo: string;
    }) =>
      unwrap(
        await db().rpc('coordinator_set_report_rules', {
          p_plan: planId,
          p_frequency: input.frequencia,
          p_due_weekday: input.diaDaSemana,
          p_due_day: input.diaDoMes,
          p_require_image: input.exigeImagem,
          p_reason: input.motivo,
        }),
      ),
    onSuccess: () => invalidarPlano(qc, planId),
  });
}

export function useTransferirPlano(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { pessoa: string; motivo: string }) =>
      unwrap(
        await db().rpc('transfer_plan', {
          p_plan: planId,
          p_new_researcher: input.pessoa,
          p_reason: input.motivo,
        }),
      ),
    onSuccess: () => invalidarPlano(qc, planId),
  });
}

export function useRenovarConvite(planId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (email: string | null) =>
      unwrap(await db().rpc('renew_plan_invite', { p_plan: planId, p_invited_email: email })) as {
        invite_code: string;
        invite_expires_at: string;
      },
    onSuccess: () => invalidarPlano(qc, planId),
  });
}

/** Pesquisadores ativos do projeto (para criar ou transferir um plano). */
export function usePesquisadoresDoProjeto(projectId: string | undefined) {
  return useQuery({
    queryKey: ['pesquisadores-do-projeto', projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const linhas = unwrap(
        await db()
          .from('memberships')
          .select('user_id, user:profiles!memberships_user_id_fkey(full_name)')
          .eq('project_id', projectId ?? '')
          .eq('status', 'ACTIVE')
          .eq('role', 'RESEARCHER'),
      ) as unknown as { user_id: string; user: { full_name: string } | null }[];
      return linhas
        .map((l) => ({ id: l.user_id, nome: l.user?.full_name ?? 'Pesquisador(a)' }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    },
  });
}

// ------------------------------------------------------------------ ciência do bolsista

export interface CienciaPendente {
  plan_id: string;
  plan_title: string;
  version_number: number;
  reason: string;
  created_at: string;
}

export function useCienciasPendentes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['ciencias-pendentes', user?.id ?? ''],
    enabled: Boolean(user),
    queryFn: async () =>
      (unwrap(await db().rpc('my_pending_plan_acknowledgements')) as CienciaPendente[] | null) ??
      [],
  });
}

export function useDarCiencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { planId: string; versao: number }) =>
      unwrap(
        await db().rpc('acknowledge_plan_change', {
          p_plan: input.planId,
          p_version: input.versao,
        }),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ciencias-pendentes'] }),
  });
}

// ------------------------------------------------------------------ relatórios e evidências

export function useCorrigirRelatorio(reportId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      patch: {
        did_text?: string;
        blocked_text?: string;
        next_text?: string;
        activities?: { id: string; reported_progress: number }[];
      };
      motivo: string;
    }) =>
      unwrap(
        await db().rpc('coordinator_edit_report', {
          p_report: reportId,
          p_patch: input.patch,
          p_reason: input.motivo,
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['report-by-slot'] });
      void qc.invalidateQueries({ queryKey: ['versoes-do-relatorio', reportId] });
    },
  });
}

export function useRetirarEvidencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { evidenciaId: string; caminho: string | null; motivo: string }) => {
      unwrap(
        await db().rpc('coordinator_remove_evidence', {
          p_evidence: input.evidenciaId,
          p_reason: input.motivo,
        }),
      );
      // Sem citação, o arquivo pode sair do bucket (can_delete_evidence_object).
      if (input.caminho) await db().storage.from('evidencias').remove([input.caminho]);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['report-by-slot'] }),
  });
}

/** Inclui uma imagem já enviada ao bucket (uploadCompressedEvidence) no relatório. */
export function useIncluirEvidencia(reportId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { caminho: string; legenda: string; motivo: string }) =>
      unwrap(
        await db().rpc('coordinator_add_evidence', {
          p_report: reportId,
          p_storage_path: input.caminho,
          p_mime_type: 'image/webp',
          p_caption: input.legenda,
          p_reason: input.motivo,
        }),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['report-by-slot'] }),
  });
}

export interface VersaoDoRelatorio {
  version_number: number;
  reason: string;
  created_at: string;
  snapshot: { did_text: string; blocked_text: string | null; next_text: string | null };
}

export function useVersoesDoRelatorio(reportId: string | undefined) {
  return useQuery({
    queryKey: ['versoes-do-relatorio', reportId],
    enabled: Boolean(reportId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('report_versions')
          .select('version_number, reason, created_at, snapshot')
          .eq('report_id', reportId ?? '')
          .order('version_number', { ascending: false }),
      ) as unknown as VersaoDoRelatorio[],
  });
}

// ------------------------------------------------------------------ perfil de membros

export interface PerfilPelaCoordenacao {
  full_name?: string;
  academic_level?: string;
  matricula?: string;
  matricula_orgao?: string;
  remove_avatar?: boolean;
}

export function useEditarPerfilComoCoordenacao(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { patch: PerfilPelaCoordenacao; motivo: string }) => {
      unwrap(
        await db().rpc('coordinator_update_member_profile', {
          p_user: userId,
          p_patch: input.patch,
          p_reason: input.motivo,
        }),
      );
      if (input.patch.remove_avatar) {
        await db()
          .storage.from('avatares')
          .remove([`${userId}/avatar.webp`]);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pessoa', userId] });
      void qc.invalidateQueries({ queryKey: ['perfil'] });
    },
  });
}
