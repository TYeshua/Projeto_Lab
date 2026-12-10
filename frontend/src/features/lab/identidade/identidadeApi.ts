// Fase 2B (H6): logo e banner do laboratório. Leitura pela tabela laboratories (a RLS já limita
// às pessoas do laboratório) e pelo Storage com URL assinada de 10 minutos; troca pela RPC
// set_lab_image, só da coordenação e da vice.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, erroDoBanco, erroParaUsuario, unwrap } from '../../../lib/db';
import { modoDemonstracao } from '../../../lib/supabase';
import {
  LIMITE_BYTES,
  PROPORCAO,
  SAIDA,
  areaDeRecorte,
  caminhoDaImagem,
  type Enquadramento,
  type TipoDeImagem,
} from './recorte';

export const BUCKET_LABORATORIOS = 'laboratorios';

export interface IdentidadeDoLab {
  id: string;
  name: string;
  logo_path: string | null;
  banner_path: string | null;
}

const chaves = {
  um: (labId: string) => ['identidade-lab', labId] as const,
  imagem: (caminho: string) => ['identidade-lab-imagem', caminho] as const,
  convite: (codigo: string) => ['identidade-lab-convite', codigo] as const,
};

export function useIdentidadeDoLab(labId: string | null | undefined) {
  return useQuery({
    queryKey: chaves.um(labId ?? ''),
    enabled: Boolean(labId),
    staleTime: 5 * 60_000,
    queryFn: async () =>
      unwrap(
        await db()
          .from('laboratories')
          .select('id,name,logo_path,banner_path')
          .eq('id', labId as string)
          .maybeSingle(),
      ) as IdentidadeDoLab | null,
  });
}

/** Laboratório do convite que a pessoa acabou de usar (página do convite). */
export function useIdentidadeDoConvite(codigo: string, ligado: boolean) {
  return useQuery({
    queryKey: chaves.convite(codigo),
    enabled: Boolean(codigo) && ligado,
    queryFn: async () => {
      const r = unwrap(await db().rpc('invite_lab_identity', { p_code: codigo })) as {
        lab_id: string;
        lab_nome: string;
        logo_path: string | null;
        banner_path: string | null;
      } | null;
      return r && typeof r.lab_id === 'string' && typeof r.lab_nome === 'string'
        ? ({
            id: r.lab_id,
            name: r.lab_nome,
            logo_path: r.logo_path,
            banner_path: r.banner_path,
          } satisfies IdentidadeDoLab)
        : null;
    },
  });
}

/** URL assinada curta da imagem. O nome muda a cada troca, então a chave muda junto. */
export function useImagemDoLab(caminho: string | null | undefined) {
  return useQuery({
    queryKey: chaves.imagem(caminho ?? ''),
    enabled: Boolean(caminho) && !modoDemonstracao,
    staleTime: 8 * 60_000,
    gcTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await db()
        .storage.from(BUCKET_LABORATORIOS)
        .createSignedUrl(caminho as string, 600);
      return error ? null : data.signedUrl;
    },
  });
}

/** Recorta no canvas e gera WebP; baixa a qualidade até caber no limite do tipo. */
export async function gerarWebp(
  imagem: HTMLImageElement,
  tipo: TipoDeImagem,
  e: Enquadramento,
): Promise<Blob> {
  const saida = SAIDA[tipo];
  const canvas = document.createElement('canvas');
  canvas.width = saida.largura;
  canvas.height = saida.altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw erroParaUsuario('O navegador não conseguiu preparar a imagem.');
  const r = areaDeRecorte(imagem.naturalWidth, imagem.naturalHeight, PROPORCAO[tipo], e);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagem, r.sx, r.sy, r.sw, r.sh, 0, 0, saida.largura, saida.altura);
  for (const qualidade of [0.86, 0.72, 0.58, 0.45]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', qualidade));
    if (!blob) break;
    if (blob.type !== 'image/webp') {
      throw erroParaUsuario('Este navegador não gera WebP. Tente pelo Chrome, Edge ou Firefox.');
    }
    if (blob.size <= LIMITE_BYTES[tipo]) return blob;
  }
  throw erroParaUsuario(
    tipo === 'logo' ? 'O logo passou de 1 MB. Tente outra imagem.' : 'O banner passou de 2 MB.',
  );
}

export function useTrocarImagemDoLab(labId: string, tipo: TipoDeImagem) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (webp: Blob) => {
      const caminho = caminhoDaImagem(labId, tipo, crypto.randomUUID());
      const { error } = await db()
        .storage.from(BUCKET_LABORATORIOS)
        .upload(caminho, webp, { contentType: 'image/webp', upsert: false, cacheControl: '3600' });
      if (error) throw erroDoBanco(error);
      const resposta = await db().rpc('set_lab_image', {
        p_lab: labId,
        p_tipo: tipo,
        p_path: caminho,
      });
      if (resposta.error) {
        await db().storage.from(BUCKET_LABORATORIOS).remove([caminho]);
        throw erroDoBanco(resposta.error);
      }
      const antigo = resposta.data as string | null;
      if (antigo) await db().storage.from(BUCKET_LABORATORIOS).remove([antigo]);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: chaves.um(labId) }),
  });
}

export function useRemoverImagemDoLab(labId: string, tipo: TipoDeImagem) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const antigo = unwrap(
        await db().rpc('set_lab_image', { p_lab: labId, p_tipo: tipo, p_path: null }),
      ) as string | null;
      if (antigo) await db().storage.from(BUCKET_LABORATORIOS).remove([antigo]);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: chaves.um(labId) }),
  });
}
