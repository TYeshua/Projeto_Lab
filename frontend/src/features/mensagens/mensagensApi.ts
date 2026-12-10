// Fase 2B (H4): mensagens diretas. Tudo passa por RPC; a leitura direta de `messages` serve só
// para o Supabase Realtime avisar que a conversa mudou (a RLS deixa ver só as próprias conversas).
// Sem tempo real (canal fora do ar, demonstração), a conversa é consultada a cada 20 s com a aba
// visível.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { db, erroDoBanco, erroParaUsuario, unwrap } from '../../lib/db';
import { modoDemonstracao } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';

export const BUCKET_MENSAGENS = 'mensagens';
export const LIMITE_TEXTO = 4000;
const TAMANHO_MAXIMO = 5 * 1024 * 1024;
const TIPOS_ACEITOS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
/** Consulta da conversa quando o tempo real não está ligado. */
export const INTERVALO_SEM_TEMPO_REAL = 20_000;

export interface ResumoDaConversa {
  id: string;
  lab_id: string;
  lab_name: string;
  outra_id: string | null;
  outra_nome: string;
  quando: string;
  ultima_texto: string | null;
  ultima_anexo: string | null;
  ultima_apagada: boolean | null;
  ultima_minha: boolean | null;
  nao_lidas: number;
  pode_enviar: boolean;
}

export interface Anexo {
  caminho: string;
  nome: string;
  tipo: string;
  tamanho: number;
}

export interface Mensagem {
  id: string;
  minha: boolean;
  autor: string;
  texto: string;
  criada_em: string;
  editada_em: string | null;
  apagada: boolean;
  anexo: Anexo | null;
}

export interface Conversa {
  id: string;
  lab_id: string;
  lab_nome: string;
  outra_id: string | null;
  outra_nome: string;
  outra_papel: string | null;
  outra_leu_em: string | null;
  pode_enviar: boolean;
  mensagens: Mensagem[];
}

export interface Contato {
  user_id: string;
  full_name: string;
  lab_id: string;
  lab_name: string;
  papel: string;
}

const chaves = {
  lista: (u?: string) => ['mensagens', 'conversas', u] as const,
  conversa: (id: string) => ['mensagens', 'conversa', id] as const,
  naoLidas: (u?: string) => ['mensagens', 'nao-lidas', u] as const,
  contatos: (u?: string, lab?: string) => ['mensagens', 'contatos', u, lab ?? ''] as const,
};

/** Prévia da última mensagem na lista de conversas. */
export function previaDaConversa(c: ResumoDaConversa): string {
  if (c.ultima_apagada) return 'Mensagem apagada';
  const texto = (c.ultima_texto ?? '').trim();
  const base = texto || (c.ultima_anexo ? `Anexo: ${c.ultima_anexo}` : 'Conversa nova');
  return c.ultima_minha ? `Você: ${base}` : base;
}

export function useConversas() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chaves.lista(user?.id),
    enabled: Boolean(user),
    refetchInterval: 60_000,
    queryFn: async () =>
      (unwrap(await db().rpc('my_conversations')) as ResumoDaConversa[] | null) ?? [],
  });
}

/** Contador da navegação. */
export function useMensagensNaoLidas() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chaves.naoLidas(user?.id),
    enabled: Boolean(user),
    refetchInterval: 60_000,
    queryFn: async () => (unwrap(await db().rpc('my_unread_messages_count')) as number | null) ?? 0,
  });
}

export function useContatos(labId?: string, ligado = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: chaves.contatos(user?.id, labId),
    enabled: Boolean(user) && ligado,
    queryFn: async () =>
      (unwrap(await db().rpc('my_message_contacts', labId ? { p_lab: labId } : {})) as
        Contato[] | null) ?? [],
  });
}

/**
 * Tempo real da conversa: assina as mudanças em `messages` daquela conversa. Devolve se o canal
 * está ligado; enquanto não estiver, quem chama consulta a cada 20 s.
 */
export function useTempoRealDaConversa(conversaId: string) {
  const qc = useQueryClient();
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    if (!conversaId || modoDemonstracao) return;
    const cliente = db();
    const canal = cliente
      .channel(`mensagens:${conversaId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversaId}`,
        },
        () => {
          void qc.invalidateQueries({ queryKey: chaves.conversa(conversaId) });
          void qc.invalidateQueries({ queryKey: ['mensagens', 'conversas'] });
        },
      )
      .subscribe((status) => setLigado(status === 'SUBSCRIBED'));
    return () => {
      setLigado(false);
      void cliente.removeChannel(canal);
    };
  }, [conversaId, qc]);
  return ligado;
}

export function useConversa(conversaId: string) {
  const tempoReal = useTempoRealDaConversa(conversaId);
  const consulta = useQuery({
    queryKey: chaves.conversa(conversaId),
    enabled: Boolean(conversaId),
    // Sem tempo real, consulta a cada 20 s; com a aba escondida, o TanStack não consulta.
    refetchInterval: tempoReal ? false : INTERVALO_SEM_TEMPO_REAL,
    queryFn: async () =>
      unwrap(
        await db().rpc('conversation_messages', { p_conversation: conversaId, p_limit: 100 }),
      ) as Conversa,
  });
  return { ...consulta, tempoReal };
}

function invalidarTudo(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['mensagens'] });
}

/** Marca a conversa como lida (e o aviso dela) quando chegam mensagens novas na tela. */
export function useMarcarConversaLida() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (conversaId: string) => {
      unwrap(await db().rpc('mark_conversation_read', { p_conversation: conversaId }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mensagens', 'conversas'] });
      void qc.invalidateQueries({ queryKey: ['mensagens', 'nao-lidas'] });
      void qc.invalidateQueries({ queryKey: ['notificacoes'] });
      void qc.invalidateQueries({ queryKey: ['notificacoes-contagem'] });
    },
  });
}

export function useIniciarConversa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ labId, pessoaId }: { labId: string; pessoaId: string }) =>
      unwrap(await db().rpc('start_conversation', { p_lab: labId, p_other: pessoaId })) as string,
    onSuccess: () => invalidarTudo(qc),
  });
}

/** Valida o arquivo antes de enviar (o banco e o bucket conferem de novo). */
export function conferirAnexo(arquivo: File): string {
  const ext = TIPOS_ACEITOS[arquivo.type];
  if (!ext) throw erroParaUsuario('Envie um PDF ou uma imagem (JPG, PNG ou WebP).');
  if (arquivo.size > TAMANHO_MAXIMO) throw erroParaUsuario('O arquivo passa de 5 MB.');
  return ext;
}

export function useEnviarMensagem(conversaId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ texto, arquivo }: { texto: string; arquivo?: File | null }) => {
      let anexo: { caminho: string; arquivo: File } | null = null;
      if (arquivo) {
        const ext = conferirAnexo(arquivo);
        const caminho = `${conversaId}/${user?.id ?? ''}/${crypto.randomUUID()}.${ext}`;
        if (!modoDemonstracao) {
          const { error } = await db()
            .storage.from(BUCKET_MENSAGENS)
            .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
          if (error) throw erroDoBanco(error);
        }
        anexo = { caminho, arquivo };
      }
      const { error } = await db().rpc('send_message', {
        p_conversation: conversaId,
        p_body: texto,
        p_attachment_path: anexo?.caminho ?? null,
        p_attachment_name: anexo ? anexo.arquivo.name.slice(0, 120) : null,
        p_attachment_mime: anexo?.arquivo.type ?? null,
        p_attachment_size: anexo?.arquivo.size ?? null,
      });
      if (error) {
        // A mensagem não foi: o arquivo não fica órfão.
        if (anexo && !modoDemonstracao) {
          await db().storage.from(BUCKET_MENSAGENS).remove([anexo.caminho]);
        }
        throw erroDoBanco(error);
      }
    },
    onSuccess: () => invalidarTudo(qc),
  });
}

export function useEditarMensagem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, texto }: { id: string; texto: string }) => {
      unwrap(await db().rpc('edit_message', { p_message: id, p_body: texto }));
    },
    onSuccess: () => invalidarTudo(qc),
  });
}

export function useApagarMensagem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const caminho = unwrap(await db().rpc('delete_message', { p_message: id })) as string | null;
      if (caminho && !modoDemonstracao) {
        // A mensagem já está apagada; se o arquivo não sair agora, ninguém mais o vê pelo app.
        await db().storage.from(BUCKET_MENSAGENS).remove([caminho]);
      }
    },
    onSuccess: () => invalidarTudo(qc),
  });
}

export async function linkDoAnexoDaMensagem(caminho: string): Promise<string> {
  if (modoDemonstracao) {
    return (await import('../../demo/servidorDemo')).IMAGEM_EVIDENCIA_DEMO;
  }
  const { data, error } = await db().storage.from(BUCKET_MENSAGENS).createSignedUrl(caminho, 3600);
  if (error || !data?.signedUrl) {
    throw error ? erroDoBanco(error) : erroParaUsuario('Não foi possível abrir o anexo.');
  }
  return data.signedUrl;
}

/** Interruptor do laboratório: pesquisadores e colaboradores conversam entre si. */
export function useConversaEntrePesquisadores(labId: string) {
  return useQuery({
    queryKey: ['mensagens', 'entre-pesquisadores', labId],
    enabled: Boolean(labId),
    queryFn: async () => {
      const linha = unwrap(
        await db().from('laboratories').select('allow_peer_messages').eq('id', labId).maybeSingle(),
      ) as { allow_peer_messages: boolean } | null;
      return linha?.allow_peer_messages ?? false;
    },
  });
}

export function useDefinirConversaEntrePesquisadores(labId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (permitir: boolean) => {
      unwrap(await db().rpc('set_lab_peer_messages', { p_lab: labId, p_allow: permitir }));
    },
    onSuccess: () => invalidarTudo(qc),
  });
}
