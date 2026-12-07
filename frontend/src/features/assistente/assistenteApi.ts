// Fase 2A (IA-2): dados do conector de assistentes de IA (OAuth 2.1 do Supabase Auth + RPCs).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OAuthGrant } from '@supabase/supabase-js';
import { retornoSeguro } from '../../lib/assistente';
import { db, erroParaUsuario, unwrap } from '../../lib/db';

export interface LabDoAssistente {
  id: string;
  nome: string;
  permitido: boolean;
  coordena: boolean;
}

/** Laboratórios da pessoa e se o assistente está ligado em cada um (my_labs_external_ai). */
export function useLabsDoAssistente() {
  return useQuery({
    queryKey: ['labs-assistente'],
    queryFn: async () => unwrap(await db().rpc('my_labs_external_ai')) as LabDoAssistente[],
  });
}

/** Coordenação liga ou desliga o assistente no laboratório (exige aal2; fica no audit_log). */
export function useDefinirAssistenteDoLab(labId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (permitir: boolean) => {
      unwrap(await db().rpc('set_lab_external_ai', { p_lab: labId, p_allow: permitir }));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['labs-assistente'] }),
  });
}

function falhaOAuth(err: { message: string } | null): never {
  throw erroParaUsuario(
    /not found|expired|invalid/i.test(err?.message ?? '')
      ? 'Este pedido de autorização expirou ou não existe. Volte ao assistente e conecte de novo.'
      : 'Não foi possível falar com o servidor de autorização. Tente de novo.',
  );
}

export type DetalhesDaAutorizacao =
  | {
      tipo: 'pedir';
      id: string;
      clienteId: string;
      app: string;
      site: string | null;
      retorno: string;
      escopos: string[];
    }
  | { tipo: 'redirecionar'; url: string };

export function useAutorizacao(id: string | null) {
  return useQuery({
    queryKey: ['oauth-autorizacao', id],
    enabled: Boolean(id),
    retry: false,
    staleTime: Infinity,
    queryFn: async (): Promise<DetalhesDaAutorizacao> => {
      const { data, error } = await db().auth.oauth.getAuthorizationDetails(id!);
      if (error || !data) falhaOAuth(error);
      const retorno = 'authorization_id' in data ? data.redirect_uri : data.redirect_url;
      if (!retornoSeguro(retorno)) {
        throw erroParaUsuario(
          'Este assistente pediu para voltar a um endereço sem https. Por segurança, o lab-manager não autoriza esse pedido.',
        );
      }
      // Já autorizado antes: o Auth devolve direto o endereço de volta ao assistente.
      if (!('authorization_id' in data)) return { tipo: 'redirecionar', url: data.redirect_url };
      return {
        tipo: 'pedir',
        id: data.authorization_id,
        clienteId: data.client.id,
        app: data.client.name || 'Assistente sem nome',
        site: data.client.uri || null,
        retorno: data.redirect_uri,
        escopos: data.scope ? data.scope.split(' ') : [],
      };
    },
  });
}

export function useDecidirAutorizacao(id: string, clienteId: string | null) {
  return useMutation({
    mutationFn: async (permitir: boolean) => {
      const oauth = db().auth.oauth;
      // IA-3b: o servidor OAuth entrega ao assistente um token aal1. Registrar o consentimento
      // dado nesta sessão (aal2) faz a sessão do assistente valer como verificada por 30 dias.
      // Se falhar, a autorização segue; só a gestão pelo assistente fica limitada.
      if (permitir && clienteId) {
        await db()
          .rpc('ai_register_consent', { p_client_id: clienteId })
          .then(
            () => undefined,
            () => undefined,
          );
      }
      const { data, error } = permitir
        ? await oauth.approveAuthorization(id, { skipBrowserRedirect: true })
        : await oauth.denyAuthorization(id, { skipBrowserRedirect: true });
      if (error || !data) falhaOAuth(error);
      return data.redirect_url;
    },
  });
}

/** Assistentes que a pessoa autorizou (grants OAuth). */
export function useAppsAutorizados() {
  return useQuery({
    queryKey: ['oauth-grants'],
    retry: false,
    queryFn: async (): Promise<OAuthGrant[]> => {
      const { data, error } = await db().auth.oauth.listGrants();
      if (error) falhaOAuth(error);
      return Array.isArray(data) ? data : [];
    },
  });
}

export function useRevogarApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (clientId: string) => {
      const { error } = await db().auth.oauth.revokeGrant({ clientId });
      if (error) falhaOAuth(error);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['oauth-grants'] }),
  });
}
