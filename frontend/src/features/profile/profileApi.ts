import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ehPdf, MAX_PDF_BYTES, type CurriculumKind } from '../../lib/curriculos';
import { db, erroDoBanco, erroParaUsuario, unwrap } from '../../lib/db';
import type {
  AcademicLevel,
  ProfileCurriculum,
  ProfilePrivate,
  ProfileRow,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { compressAvatarImage } from '../reports/imageCompression';

export function useMyProfile() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: ['my-profile', uid],
    enabled: Boolean(uid),
    queryFn: async () =>
      unwrap(
        await db()
          .from('profiles')
          .select(
            'id, full_name, academic_level, lattes_url, avatar_updated_at, terms_version, terms_accepted_at',
          )
          .eq('id', uid)
          .single(),
      ) as ProfileRow,
  });
}

export function useUpdateMyProfile() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { full_name?: string; academic_level?: AcademicLevel }) => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para atualizar o perfil.');
      const patch: Record<string, unknown> = {};
      if (input.full_name !== undefined) patch.full_name = input.full_name.trim();
      if (input.academic_level !== undefined) patch.academic_level = input.academic_level;
      unwrap(await db().from('profiles').update(patch).eq('id', uid));
      if (input.full_name !== undefined) {
        await db().auth.updateUser({ data: { full_name: input.full_name.trim() } });
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
      void qc.invalidateQueries({ queryKey: ['membros'] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    },
  });
}

export function useLeaveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (projectId: string) =>
      unwrap(await db().rpc('leave_project', { p_project: projectId })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['memberships'] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
      void qc.invalidateQueries({ queryKey: ['my-mentees'] });
    },
  });
}

// ---------------------------------------------------------------- A1. Matrícula

export function useMyPrivateData() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: ['perfil-privado', uid],
    enabled: Boolean(uid),
    queryFn: async () =>
      unwrap(
        await db()
          .from('profile_private')
          .select('profile_id, matricula, matricula_orgao, alumni_contact_consent')
          .eq('profile_id', uid)
          .maybeSingle(),
      ) as ProfilePrivate | null,
  });
}

export function useSaveMyPrivateData() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      matricula: string;
      matricula_orgao: string;
      alumni_contact_consent: boolean;
    }) => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para atualizar o perfil.');
      unwrap(
        await db()
          .from('profile_private')
          .upsert(
            {
              profile_id: uid,
              matricula: input.matricula.trim() || null,
              matricula_orgao: input.matricula_orgao.trim() || null,
              alumni_contact_consent: input.alumni_contact_consent,
            },
            { onConflict: 'profile_id' },
          ),
      );
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['perfil-privado'] }),
  });
}

/** Coordenação/vice: matrícula dos membros (o banco só devolve o que ela pode ver). */
export function useMatriculasDosMembros(userIds: string[], habilitado: boolean) {
  const ids = [...userIds].sort();
  return useQuery({
    queryKey: ['matriculas', ids.join(',')],
    enabled: habilitado && ids.length > 0,
    queryFn: async () => {
      const linhas = unwrap(
        await db()
          .from('profile_private')
          .select('profile_id, matricula, matricula_orgao')
          .in('profile_id', ids),
      ) as ProfilePrivate[];
      return new Map(linhas.map((l) => [l.profile_id, l]));
    },
  });
}

// ---------------------------------------------------------------- A2. Foto

const caminhoDaFoto = (userId: string) => `${userId}/avatar.webp`;

/**
 * URL assinada e curta (10 min) da foto. A chave inclui a data da foto: trocar a foto troca a
 * URL. Sem foto (ou sem permissão), devolve null e o Avatar mostra as iniciais.
 */
export function useFotoDoPerfil(
  userId: string | null | undefined,
  versao: string | null | undefined,
) {
  return useQuery({
    queryKey: ['foto-perfil', userId ?? '', versao ?? ''],
    enabled: Boolean(userId && versao),
    staleTime: 8 * 60_000,
    gcTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await db()
        .storage.from('avatares')
        .createSignedUrl(caminhoDaFoto(userId!), 600);
      if (error) return null;
      return data.signedUrl;
    },
  });
}

export function useTrocarFoto() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (arquivo: File) => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para trocar a foto.');
      const webp = await compressAvatarImage(arquivo);
      const { error } = await db().storage.from('avatares').upload(caminhoDaFoto(uid), webp, {
        upsert: true,
        contentType: 'image/webp',
        cacheControl: '60',
      });
      if (error) throw erroDoBanco(error);
      unwrap(await db().rpc('set_my_avatar', { p_present: true }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
      void qc.invalidateQueries({ queryKey: ['foto-perfil'] });
    },
  });
}

export function useRemoverFoto() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para remover a foto.');
      unwrap(await db().rpc('set_my_avatar', { p_present: false }));
      const { error } = await db()
        .storage.from('avatares')
        .remove([caminhoDaFoto(uid)]);
      if (error) throw erroDoBanco(error);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
      void qc.invalidateQueries({ queryKey: ['foto-perfil'] });
    },
  });
}

// ---------------------------------------------------------------- A3. Currículos

export function useCurriculos(profileId: string | null | undefined) {
  return useQuery({
    queryKey: ['curriculos', profileId ?? ''],
    enabled: Boolean(profileId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('profile_curricula')
          .select('id, profile_id, kind, url, file_path, label, created_at')
          .eq('profile_id', profileId!)
          .order('created_at'),
      ) as ProfileCurriculum[],
  });
}

export function useAdicionarCurriculo() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      kind: CurriculumKind;
      label: string;
      url?: string;
      arquivo?: File;
    }) => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para adicionar currículos.');
      const id = crypto.randomUUID();
      let filePath: string | null = null;
      if (input.arquivo) {
        if (!ehPdf(input.arquivo)) throw erroParaUsuario('Envie o currículo em PDF.');
        if (input.arquivo.size > MAX_PDF_BYTES) {
          throw erroParaUsuario('O PDF pode ter no máximo 5 MB.');
        }
        filePath = `${uid}/${id}.pdf`;
        const { error } = await db()
          .storage.from('curriculos')
          .upload(filePath, input.arquivo, { contentType: 'application/pdf' });
        if (error) throw erroDoBanco(error);
      }
      const { error } = await db()
        .from('profile_curricula')
        .insert({
          id,
          profile_id: uid,
          kind: input.kind,
          url: input.url?.trim() || null,
          file_path: filePath,
          label: input.label.trim() || null,
        });
      if (error) {
        // Não deixa o PDF órfão no bucket quando o registro é recusado.
        if (filePath) await db().storage.from('curriculos').remove([filePath]);
        throw erroDoBanco(error);
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['curriculos'] }),
  });
}

export function useRemoverCurriculo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (c: ProfileCurriculum) => {
      unwrap(await db().from('profile_curricula').delete().eq('id', c.id));
      if (c.file_path) await db().storage.from('curriculos').remove([c.file_path]);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['curriculos'] }),
  });
}

/** Abre o PDF numa aba nova, com URL assinada de 1 minuto. */
export async function abrirPdfDoCurriculo(filePath: string): Promise<void> {
  // A aba é aberta antes da espera (senão o navegador bloqueia) e perde o vínculo com esta.
  const aba = window.open('', '_blank');
  if (aba) aba.opener = null;
  const { data, error } = await db().storage.from('curriculos').createSignedUrl(filePath, 60);
  if (error || !data) {
    aba?.close();
    throw erroDoBanco(error ?? { message: 'Arquivo indisponível.' });
  }
  if (aba) aba.location.href = data.signedUrl;
  else window.location.assign(data.signedUrl);
}
