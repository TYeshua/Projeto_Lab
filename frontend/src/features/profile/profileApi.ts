import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, erroParaUsuario, unwrap } from '../../lib/db';
import type { AcademicLevel, ProfileRow } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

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
          .select('id, full_name, academic_level, lattes_url, terms_version, terms_accepted_at')
          .eq('id', uid)
          .single(),
      ) as ProfileRow,
  });
}

export function useUpdateMyProfile() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      full_name?: string;
      academic_level?: AcademicLevel;
      lattes_url?: string | null;
    }) => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para atualizar o perfil.');
      const patch: Record<string, unknown> = {};
      if (input.full_name !== undefined) patch.full_name = input.full_name.trim();
      if (input.academic_level !== undefined) patch.academic_level = input.academic_level;
      if (input.lattes_url !== undefined) {
        const trimmed = (input.lattes_url ?? '').trim();
        patch.lattes_url = trimmed || null;
      }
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
