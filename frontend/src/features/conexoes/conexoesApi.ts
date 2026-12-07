// Fase 2A (IA-4): agenda Google conectada. O app nunca vê os tokens: lê só o estado
// (my_connections) e fala com as Edge Functions conexoes-oauth e agenda-sync.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, erroParaUsuario, unwrap } from '../../lib/db';

export interface Conexao {
  provider: 'GOOGLE' | 'MICROSOFT';
  account_email: string | null;
  scopes: string[];
  status: 'ATIVA' | 'PRECISA_RECONECTAR' | 'REVOGADA';
  teams_available: boolean;
  created_at: string;
  updated_at: string;
}

export function useMinhasConexoes() {
  return useQuery({
    queryKey: ['conexoes'],
    queryFn: async () => (unwrap(await db().rpc('my_connections')) as Conexao[] | null) ?? [],
  });
}

/** Google conectado e ativo (para oferecer o Meet). */
export function useGoogleAtivo(): boolean {
  const conexoes = useMinhasConexoes();
  return (conexoes.data ?? []).some((c) => c.provider === 'GOOGLE' && c.status === 'ATIVA');
}

/** Abre o consentimento do Google (a função monta o endereço com PKCE e state cifrado). */
export function useConectarGoogle() {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await db().functions.invoke<{ url: string }>(
        'conexoes-oauth/iniciar',
        { method: 'POST', body: {} },
      );
      if (error || !data?.url) {
        throw erroParaUsuario('Não foi possível abrir o Google agora. Tente de novo.');
      }
      window.location.assign(data.url);
    },
  });
}

export function useDesconectarGoogle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await db().functions.invoke('conexoes-oauth/desconectar', {
        method: 'POST',
        body: {},
      });
      if (error) throw erroParaUsuario('Não foi possível desconectar agora. Tente de novo.');
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['conexoes'] }),
  });
}

/**
 * Chama o "carteiro" para a reunião ir para o Google Agenda na hora. Sem esperar a resposta:
 * se falhar, o item continua na fila e é enviado depois.
 */
export function sincronizarAgenda(): void {
  void db()
    .functions.invoke('agenda-sync', { method: 'POST', body: {} })
    .catch(() => undefined);
}
