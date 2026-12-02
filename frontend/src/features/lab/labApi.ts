import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import type {
  InviteRow,
  MentorshipRow,
  Laboratory,
  MemberRole,
  MemberRow,
  MembershipStatus,
  MyMembership,
  UmbrellaProject,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

export const chaves = {
  labs: (uid: string) => ['labs', uid] as const,
  memberships: (uid: string) => ['memberships', uid] as const,
  projetos: (labId: string) => ['projetos', labId] as const,
  projeto: (id: string) => ['projeto', id] as const,
  membros: (projectId: string) => ['membros', projectId] as const,
  convites: (projectId: string) => ['convites', projectId] as const,
  orientacoes: (projectId: string) => ['orientacoes', projectId] as const,
  membrosLab: (labId: string) => ['membros-lab', labId] as const,
};

export function useMyLabs() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: chaves.labs(uid),
    enabled: Boolean(uid),
    queryFn: async () =>
      unwrap(
        await db()
          .from('laboratories')
          .select('id,name,institution,coordinator_id,vice_coordinator_id')
          .or(`coordinator_id.eq.${uid},vice_coordinator_id.eq.${uid}`)
          .order('name'),
      ) as Laboratory[],
  });
}

export function useMyMemberships() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: chaves.memberships(uid),
    enabled: Boolean(uid),
    queryFn: async () => unwrap(await db().rpc('my_memberships')) as MyMembership[],
  });
}

export function useLabProjects(labId: string | undefined) {
  return useQuery({
    queryKey: chaves.projetos(labId ?? ''),
    enabled: Boolean(labId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('umbrella_projects')
          .select('id,lab_id,code,title,active')
          .eq('lab_id', labId)
          .order('code'),
      ) as UmbrellaProject[],
  });
}

export function useProject(projectId: string | undefined) {
  return useQuery({
    queryKey: chaves.projeto(projectId ?? ''),
    enabled: Boolean(projectId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('umbrella_projects')
          .select('id,lab_id,code,title,active,lab:laboratories(id,name,coordinator_id)')
          .eq('id', projectId)
          .single(),
      ) as UmbrellaProject & { lab: { id: string; name: string; coordinator_id: string } | null },
  });
}

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: chaves.membros(projectId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('memberships')
          .select('id,role,status,created_at,user_id,user:profiles(full_name)')
          .eq('project_id', projectId)
          .neq('status', 'REMOVED')
          .order('created_at'),
      ) as unknown as MemberRow[],
  });
}

export function useProjectInvites(projectId: string) {
  return useQuery({
    queryKey: chaves.convites(projectId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('invites')
          .select('id,code,role,expires_at,max_uses,uses,created_at')
          .eq('project_id', projectId)
          .order('created_at', { ascending: false }),
      ) as InviteRow[],
  });
}

export function useCreateLab() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      institution: string;
      projectCode: string;
      projectTitle: string;
    }) => {
      const uid = user?.id;
      if (!uid) throw new Error('Entre na sua conta para criar o laboratório.');
      const labId = crypto.randomUUID();
      unwrap(
        await db()
          .from('laboratories')
          .insert({
            id: labId,
            name: input.name.trim(),
            institution: input.institution.trim() || null,
            coordinator_id: uid,
          }),
      );
      if (input.projectCode.trim() && input.projectTitle.trim()) {
        unwrap(
          await db().from('umbrella_projects').insert({
            lab_id: labId,
            code: input.projectCode.trim(),
            title: input.projectTitle.trim(),
          }),
        );
      }
      return labId;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['labs'] }),
  });
}

export function useUpdateLab() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; name: string; institution: string }) =>
      unwrap(
        await db()
          .from('laboratories')
          .update({ name: input.name.trim(), institution: input.institution.trim() || null })
          .eq('id', input.id),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['labs'] }),
  });
}

export function useSaveProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      labId: string;
      code: string;
      title: string;
      active: boolean;
    }) => {
      const row = { code: input.code.trim(), title: input.title.trim(), active: input.active };
      if (input.id) {
        unwrap(await db().from('umbrella_projects').update(row).eq('id', input.id));
      } else {
        unwrap(
          await db()
            .from('umbrella_projects')
            .insert({ ...row, lab_id: input.labId }),
        );
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['projetos'] });
      void qc.invalidateQueries({ queryKey: ['projeto'] });
    },
  });
}

export function useUpdateMember(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; status?: MembershipStatus; role?: MemberRole }) => {
      const patch: { status?: MembershipStatus; role?: MemberRole } = {};
      if (input.status) patch.status = input.status;
      if (input.role) patch.role = input.role;
      unwrap(await db().from('memberships').update(patch).eq('id', input.id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.membros(projectId) }),
  });
}

export function useCreateInvite(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { role: MemberRole; days: number; maxUses: number }) =>
      unwrap(
        await db().rpc('create_invite', {
          p_project: projectId,
          p_role: input.role,
          p_days_valid: input.days,
          p_max_uses: input.maxUses,
        }),
      ) as InviteRow,
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.convites(projectId) }),
  });
}

export function inviteLink(code: string, origin: string = window.location.origin): string {
  return `${origin}/convite/${encodeURIComponent(code)}`;
}

export function useMentorships(projectId: string) {
  return useQuery({
    queryKey: chaves.orientacoes(projectId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('mentorships')
          .select(
            'id, mentor_id, mentee_id, mentor:profiles!mentorships_mentor_id_fkey(full_name), mentee:profiles!mentorships_mentee_id_fkey(full_name)',
          )
          .eq('project_id', projectId)
          .order('created_at'),
      ) as unknown as MentorshipRow[],
  });
}

export function useAddMentorship(projectId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { mentorId: string; menteeId: string }) =>
      unwrap(
        await db().from('mentorships').insert({
          project_id: projectId,
          mentor_id: input.mentorId,
          mentee_id: input.menteeId,
          created_by: user?.id,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.orientacoes(projectId) }),
  });
}

export function useRemoveMentorship(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await db().from('mentorships').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.orientacoes(projectId) }),
  });
}

/** Pessoas ativas em algum projeto do laboratório (candidatas a vice-coordenação). */
export function useLabPeople(labId: string, projectIds: string[]) {
  return useQuery({
    queryKey: [...chaves.membrosLab(labId), projectIds],
    enabled: projectIds.length > 0,
    queryFn: async () => {
      const linhas = unwrap(
        await db()
          .from('memberships')
          .select('user_id, user:profiles(full_name)')
          .in('project_id', projectIds)
          .eq('status', 'ACTIVE'),
      ) as unknown as { user_id: string; user: { full_name: string } | null }[];
      const porId = new Map<string, string>();
      for (const l of linhas) porId.set(l.user_id, l.user?.full_name ?? 'Usuário');
      return [...porId.entries()]
        .map(([id, nome]) => ({ id, nome }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
    },
  });
}

export function useSetViceCoordinator() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { labId: string; viceId: string | null }) =>
      unwrap(
        await db()
          .from('laboratories')
          .update({ vice_coordinator_id: input.viceId })
          .eq('id', input.labId),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['labs'] }),
  });
}
