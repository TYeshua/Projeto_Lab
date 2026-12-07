import type { LeftReason } from '../../lib/egressos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, erroParaUsuario, unwrap } from '../../lib/db';
import type {
  AcademicLevel,
  InviteRow,
  Laboratory,
  MemberRole,
  MemberRow,
  MenteeSummary,
  MentorshipRow,
  MyMembership,
  RemoveMemberResult,
  UmbrellaProject,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

export const chaves = {
  labs: (uid: string) => ['labs', uid] as const,
  lab: (labId: string) => ['lab', labId] as const,
  memberships: (uid: string) => ['memberships', uid] as const,
  mentees: (uid: string) => ['my-mentees', uid] as const,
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
          .select('id,name,institution,coordinator_id,vice_coordinator_id,timezone')
          .or(`coordinator_id.eq.${uid},vice_coordinator_id.eq.${uid}`)
          .order('name'),
      ) as Laboratory[],
  });
}

export function useLab(labId: string | undefined) {
  return useQuery({
    queryKey: chaves.lab(labId ?? ''),
    enabled: Boolean(labId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('laboratories')
          .select('id,name,institution,coordinator_id,vice_coordinator_id,timezone')
          .eq('id', labId as string)
          .single(),
      ) as Laboratory,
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

export function useMyMentees() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: chaves.mentees(uid),
    enabled: Boolean(uid),
    queryFn: async () => (unwrap(await db().rpc('my_mentees')) as MenteeSummary[]) ?? [],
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
          .select('id,lab_id,code,title,active,lab:laboratories(id,name,coordinator_id,timezone)')
          .eq('id', projectId)
          .single(),
      ) as UmbrellaProject & {
        lab: { id: string; name: string; coordinator_id: string; timezone: string } | null;
      },
  });
}

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: chaves.membros(projectId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('memberships')
          .select(
            'id,role,status,created_at,left_at,left_reason,user_id,user:profiles!memberships_user_id_fkey(full_name,academic_level,avatar_updated_at)',
          )
          .eq('project_id', projectId)
          .order('created_at')
          .range(0, 499),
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
          .select('id,code,role,expires_at,max_uses,uses,auto_approve,created_at')
          .eq('project_id', projectId)
          .order('created_at', { ascending: false })
          .range(0, 199),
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
      timezone?: string;
    }) => {
      const uid = user?.id;
      if (!uid) throw erroParaUsuario('Entre na sua conta para criar o laboratório.');
      const labId = crypto.randomUUID();
      unwrap(
        await db()
          .from('laboratories')
          .insert({
            id: labId,
            name: input.name.trim(),
            institution: input.institution.trim() || null,
            coordinator_id: uid,
            ...(input.timezone ? { timezone: input.timezone } : {}),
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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['labs'] });
      // Quem cria laboratório passa a ter a verificação em duas etapas obrigatória (Fase 2A).
      void qc.invalidateQueries({ queryKey: ['duas-etapas'] });
    },
  });
}

export function useUpdateLab() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      name: string;
      institution: string;
      timezone: string;
    }) =>
      unwrap(
        await db()
          .from('laboratories')
          .update({
            name: input.name.trim(),
            institution: input.institution.trim() || null,
            timezone: input.timezone,
          })
          .eq('id', input.id),
      ),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['labs'] });
      void qc.invalidateQueries({ queryKey: chaves.lab(vars.id) });
    },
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

export function useApproveMembership(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (membershipId: string) =>
      unwrap(await db().rpc('approve_membership', { p_membership: membershipId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.membros(projectId) }),
  });
}

export function useRejectMembership(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (membershipId: string) =>
      unwrap(await db().rpc('reject_membership', { p_membership: membershipId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.membros(projectId) }),
  });
}

export function useApprovePendingMembers(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      unwrap(await db().rpc('approve_pending_members', { p_project: projectId })) as number,
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.membros(projectId) }),
  });
}

export function useSetMemberRole(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { membershipId: string; role: MemberRole }) =>
      unwrap(
        await db().rpc('set_member_role', {
          p_membership: input.membershipId,
          p_role: input.role,
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.membros(projectId) }),
  });
}

/** Fase 2A (Bloco F): data, motivo e observação da saída, exigidos por remove_member. */
export interface SaidaDoMembro {
  leftAt: string;
  reason: LeftReason;
  notes: string;
}

export function useRemoveMember(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaidaDoMembro & { membershipId: string }) =>
      unwrap(
        await db().rpc('remove_member', {
          p_membership: input.membershipId,
          p_left_at: input.leftAt,
          p_reason: input.reason,
          p_notes: input.notes.trim() || null,
        }),
      ) as RemoveMemberResult,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: chaves.membros(projectId) });
      void qc.invalidateQueries({ queryKey: chaves.orientacoes(projectId) });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    },
  });
}

export function useReactivateMember(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (membershipId: string) =>
      unwrap(await db().rpc('reactivate_member', { p_membership: membershipId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.membros(projectId) }),
  });
}

export function useCreateInvite(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      role: MemberRole;
      days: number;
      maxUses: number;
      autoApprove: boolean;
    }) =>
      unwrap(
        await db().rpc('create_invite', {
          p_project: projectId,
          p_role: input.role,
          p_days_valid: input.days,
          p_max_uses: input.maxUses,
          p_auto_approve: input.autoApprove,
        }),
      ) as InviteRow,
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.convites(projectId) }),
  });
}

export function useRevokeInvite(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (inviteId: string) =>
      unwrap(await db().rpc('revoke_invite', { p_invite: inviteId })),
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
            'id, mentor_id, mentee_id, mentor:profiles!mentorships_mentor_id_fkey(full_name,academic_level), mentee:profiles!mentorships_mentee_id_fkey(full_name,academic_level)',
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
          .select('user_id, user:profiles!memberships_user_id_fkey(full_name,academic_level)')
          .in('project_id', projectIds)
          .eq('status', 'ACTIVE')
          .range(0, 499),
      ) as unknown as {
        user_id: string;
        user: { full_name: string; academic_level: AcademicLevel | null } | null;
      }[];
      const porId = new Map<string, { nome: string; level: AcademicLevel | null }>();
      for (const l of linhas) {
        porId.set(l.user_id, {
          nome: l.user?.full_name ?? 'Usuário',
          level: l.user?.academic_level ?? null,
        });
      }
      return [...porId.entries()]
        .map(([id, info]) => ({ id, nome: info.nome, level: info.level }))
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
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['labs'] });
      void qc.invalidateQueries({ queryKey: chaves.lab(vars.labId) });
    },
  });
}
