import { useQuery } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';

export interface PlatformLabSummary {
  id: string;
  nome: string;
  fuso: string;
  membros_por_nivel: Record<string, number>;
  membros_por_papel: Record<string, number>;
  planos_por_status: Record<string, number>;
  prazos_4s_vencidos: number;
  prazos_4s_no_prazo: number;
  pendentes_revisao_72h: number;
  bucket_mb: number;
}

export interface PlatformOverview {
  limites: {
    banco_bytes: number;
    bucket_bytes: number;
  };
  totais: {
    usuarios: number;
    laboratorios: number;
    banco_bytes: number;
    banco_mb: number;
    banco_pct: number;
    bucket_bytes: number;
    bucket_mb: number;
    bucket_pct: number;
  };
  ultimo_heartbeat: {
    origem: string;
    criado_em: string;
  } | null;
  laboratorios: PlatformLabSummary[];
}

export interface PlatformFeedbackItem {
  id: string;
  user_id: string;
  user_name: string | null;
  lab_id: string | null;
  lab_name: string | null;
  kind: 'OPINIAO' | 'PROBLEMA' | 'EXCLUSAO';
  page: string;
  message: string;
  created_at: string;
}

export interface PlatformErrorItem {
  id: string;
  user_id: string;
  page: string;
  message: string;
  app_version: string;
  user_agent: string;
  created_at: string;
}

export interface PaginatedResult<T> {
  total: number;
  limit: number;
  offset: number;
  items: T[];
}

export function useIsPlatformAdmin() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['is-platform-admin', user?.id],
    enabled: Boolean(user),
    queryFn: async () => Boolean(unwrap(await db().rpc('is_platform_admin'))),
  });
}

export function usePlatformOverview(enabled: boolean) {
  return useQuery({
    queryKey: ['platform-overview'],
    enabled,
    queryFn: async () => unwrap(await db().rpc('platform_overview')) as PlatformOverview,
  });
}

export function usePlatformFeedback(limit: number, offset: number, enabled: boolean) {
  return useQuery({
    queryKey: ['platform-feedback', limit, offset],
    enabled,
    queryFn: async () =>
      unwrap(
        await db().rpc('platform_feedback', { p_limit: limit, p_offset: offset }),
      ) as PaginatedResult<PlatformFeedbackItem>,
  });
}

export function usePlatformErrors(limit: number, offset: number, enabled: boolean) {
  return useQuery({
    queryKey: ['platform-errors', limit, offset],
    enabled,
    queryFn: async () =>
      unwrap(
        await db().rpc('platform_errors', { p_limit: limit, p_offset: offset }),
      ) as PaginatedResult<PlatformErrorItem>,
  });
}
