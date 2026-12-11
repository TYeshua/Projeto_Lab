import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';

export type TipoNotificacao =
  | 'RELATORIO_VENCENDO'
  | 'RELATORIO_ATRASADO'
  | 'REVISAO_PENDENTE'
  | 'BOLSA_VENCENDO'
  | 'PLANO_DEVOLVIDO'
  | 'TAREFA_ATRIBUIDA'
  | 'MENCAO'
  | 'REUNIAO_PELO_ASSISTENTE'
  | 'REUNIAO_MARCADA'
  | 'REUNIAO_CANCELADA'
  | 'AVANCO_PEDIDO'
  | 'AVANCO_DECIDIDO'
  | 'PLANO_ALTERADO_PELA_COORDENACAO'
  | 'PLANO_ATRIBUIDO'
  | 'CONVITE_DE_PLANO_ACEITO'
  | 'RELATORIO_CORRIGIDO'
  | 'PERFIL_ALTERADO_PELA_COORDENACAO'
  | 'DEMANDA_ATRIBUIDA'
  | 'MENSAGEM'
  | 'MODO_TESTE';

export const ROTULO_TIPO: Record<TipoNotificacao, string> = {
  RELATORIO_VENCENDO: 'Relatório vencendo',
  RELATORIO_ATRASADO: 'Relatório atrasado',
  REVISAO_PENDENTE: 'Revisão pendente',
  BOLSA_VENCENDO: 'Bolsa terminando',
  PLANO_DEVOLVIDO: 'Plano devolvido',
  TAREFA_ATRIBUIDA: 'Tarefa atribuída',
  MENCAO: 'Menção',
  REUNIAO_PELO_ASSISTENTE: 'Reunião marcada pelo assistente',
  REUNIAO_MARCADA: 'Reunião marcada',
  REUNIAO_CANCELADA: 'Reunião cancelada',
  AVANCO_PEDIDO: 'Avanço para homologar',
  AVANCO_DECIDIDO: 'Decisão sobre o avanço',
  PLANO_ALTERADO_PELA_COORDENACAO: 'Plano alterado pela coordenação',
  PLANO_ATRIBUIDO: 'Plano para você',
  CONVITE_DE_PLANO_ACEITO: 'Convite do plano aceito',
  RELATORIO_CORRIGIDO: 'Relatório corrigido',
  PERFIL_ALTERADO_PELA_COORDENACAO: 'Perfil alterado pela coordenação',
  DEMANDA_ATRIBUIDA: 'Demanda atribuída',
  MENSAGEM: 'Mensagem recebida',
  MODO_TESTE: 'Modo teste',
};

export interface Notificacao {
  id: string;
  kind: TipoNotificacao;
  title: string;
  body: string | null;
  created_at: string;
  read_at: string | null;
  lab_id: string | null;
  link: string | null;
}

const chaves = {
  lista: (u?: string) => ['notificacoes', u] as const,
  contagem: (u?: string) => ['notificacoes-contagem', u] as const,
};

export function useNotificacoes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chaves.lista(user?.id),
    enabled: Boolean(user),
    queryFn: async () =>
      (unwrap(await db().rpc('my_notifications', { p_limit: 100 })) as unknown as Notificacao[]) ??
      [],
  });
}

/** Contador discreto da navegação: atualiza ao focar a janela e a cada 5 minutos. */
export function useContagemNaoLidas() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chaves.contagem(user?.id),
    enabled: Boolean(user),
    refetchInterval: 5 * 60 * 1000,
    queryFn: async () => unwrap(await db().rpc('my_unread_notifications_count')) as number,
  });
}

export function useMarcarLida() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      unwrap(await db().rpc('mark_notification_read', { p_notification: id }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notificacoes'] });
      void qc.invalidateQueries({ queryKey: ['notificacoes-contagem'] });
    },
  });
}

export function useMarcarTodasLidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      unwrap(await db().rpc('mark_all_notifications_read'));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notificacoes'] });
      void qc.invalidateQueries({ queryKey: ['notificacoes-contagem'] });
    },
  });
}
