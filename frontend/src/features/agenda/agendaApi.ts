import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import { sincronizarAgenda } from '../conexoes/conexoesApi';
import type {
  AgendaEventKind,
  AgendaItemRow,
  AnnouncementSeverity,
  CreatableScopes,
  DemandPriority,
  DemandStatus,
  LabAnnouncementRow,
  LabDemandRow,
  PersonRef,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

export function useCreatableScopes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['agenda-escopos', user?.id],
    enabled: Boolean(user),
    queryFn: async () =>
      unwrap(await db().rpc('my_creatable_scopes')) as unknown as CreatableScopes,
  });
}

export function useLabPeople(labId: string | null, projectId: string | null) {
  return useQuery({
    queryKey: ['agenda-pessoas', labId, projectId],
    enabled: Boolean(labId),
    queryFn: async () =>
      unwrap(
        await db().rpc('list_lab_people', {
          p_lab: labId,
          p_project: projectId || null,
        }),
      ) as unknown as PersonRef[],
  });
}

export function useAgendaItems(from: string, to: string, labId: string | null = null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['agenda-itens', user?.id, from, to, labId],
    enabled: Boolean(user && from && to),
    queryFn: async () =>
      (unwrap(
        await db().rpc('my_agenda_items', {
          p_from: from,
          p_to: to,
          p_lab: labId || null,
        }),
      ) as unknown as AgendaItemRow[]) ?? [],
  });
}

export function useMyDemands(labId: string | null = null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['demandas', user?.id, labId],
    enabled: Boolean(user),
    queryFn: async () =>
      (unwrap(
        await db().rpc('list_my_demands', {
          p_lab: labId || null,
        }),
      ) as unknown as LabDemandRow[]) ?? [],
  });
}

export function useMyAnnouncements(labId: string | null = null) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['avisos', user?.id, labId],
    enabled: Boolean(user),
    queryFn: async () =>
      (unwrap(
        await db().rpc('list_my_announcements', {
          p_lab: labId || null,
        }),
      ) as unknown as LabAnnouncementRow[]) ?? [],
  });
}

function invalidarAgenda(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['agenda-itens'] });
  void qc.invalidateQueries({ queryKey: ['demandas'] });
  void qc.invalidateQueries({ queryKey: ['avisos'] });
}

export interface CreateDemandInput {
  labId: string;
  projectId: string | null;
  planId?: string | null;
  title: string;
  description: string | null;
  priority: DemandPriority;
  dueDate: string;
  dueTime: string | null;
  assigneeIds: string[];
}

export function useCreateDemand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateDemandInput) =>
      unwrap(
        await db().rpc('create_lab_demand', {
          p_lab: input.labId,
          p_project: input.projectId || null,
          p_plan: input.planId || null,
          p_title: input.title,
          p_description: input.description,
          p_priority: input.priority,
          p_due_date: input.dueDate,
          p_due_time: input.dueTime || null,
          p_assignee_ids: input.assigneeIds.length > 0 ? input.assigneeIds : null,
        }),
      ) as unknown as string,
    onSuccess: () => invalidarAgenda(qc),
  });
}

export function useUpdateDemandStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      demandId,
      status,
      completionNote,
    }: {
      demandId: string;
      status: DemandStatus;
      completionNote?: string | null;
    }) => {
      unwrap(
        await db().rpc('update_lab_demand_status', {
          p_demand: demandId,
          p_status: status,
          p_completion_note: completionNote ?? null,
        }),
      );
    },
    onSuccess: () => invalidarAgenda(qc),
  });
}

export function useDeleteDemand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (demandId: string) => {
      unwrap(await db().rpc('delete_lab_demand', { p_demand: demandId }));
    },
    onSuccess: () => invalidarAgenda(qc),
  });
}

export interface CreateAnnouncementInput {
  labId: string;
  projectId: string | null;
  title: string;
  body: string;
  severity: AnnouncementSeverity;
  referenceDate: string | null;
  targetUserIds: string[];
}

export function useCreateAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateAnnouncementInput) =>
      unwrap(
        await db().rpc('create_lab_announcement', {
          p_lab: input.labId,
          p_project: input.projectId || null,
          p_title: input.title,
          p_body: input.body,
          p_severity: input.severity,
          p_reference_date: input.referenceDate || null,
          p_target_user_ids: input.targetUserIds.length > 0 ? input.targetUserIds : null,
        }),
      ) as unknown as string,
    onSuccess: () => invalidarAgenda(qc),
  });
}

export function useMarkAnnouncementRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (announcementId: string) => {
      unwrap(await db().rpc('mark_announcement_read', { p_announcement: announcementId }));
    },
    onSuccess: () => invalidarAgenda(qc),
  });
}

export function useDeleteAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (announcementId: string) => {
      unwrap(await db().rpc('delete_lab_announcement', { p_announcement: announcementId }));
    },
    onSuccess: () => invalidarAgenda(qc),
  });
}

export interface CreateAgendaEventInput {
  labId: string;
  projectId: string | null;
  planId?: string | null;
  kind: AgendaEventKind;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  meetingUrl: string | null;
  participantIds: string[];
  /** IA-4: NONE, LINK ou GOOGLE_MEET (o link do Meet é criado pelo Google). */
  callProvider?: 'NONE' | 'LINK' | 'GOOGLE_MEET' | 'TEAMS';
  sendInvites?: boolean;
}

export function useCreateAgendaEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateAgendaEventInput) =>
      unwrap(
        await db().rpc('create_agenda_event', {
          p_lab: input.labId,
          p_project: input.projectId || null,
          p_plan: input.planId || null,
          p_kind: input.kind,
          p_title: input.title,
          p_description: input.description,
          p_starts_at: input.startsAt,
          p_ends_at: input.endsAt || null,
          p_location: input.location || null,
          p_meeting_url: input.meetingUrl || null,
          p_participant_ids: input.participantIds.length > 0 ? input.participantIds : null,
          p_call_provider: input.callProvider ?? null,
          p_send_invites: input.sendInvites ?? true,
        }),
      ) as unknown as string,
    onSuccess: () => {
      sincronizarAgenda();
      invalidarAgenda(qc);
    },
  });
}

export type SituacaoDoEnvio = 'ENVIANDO' | 'SINCRONIZADO' | 'CANCELADO' | 'ERRO';

/** IA-4b: situação do envio ao Google das reuniões que a pessoa marcou (selo na Agenda). */
export function useSituacaoDoEnvio(eventIds: string[]) {
  const { user } = useAuth();
  const ids = [...eventIds].sort();
  return useQuery({
    queryKey: ['envio-google', user?.id, ids.join(',')],
    enabled: Boolean(user) && ids.length > 0,
    queryFn: async () =>
      (unwrap(await db().rpc('my_events_sync_status', { p_events: ids })) as Record<
        string,
        SituacaoDoEnvio | null
      > | null) ?? {},
    // Enquanto alguma está sendo enviada, confere de novo a cada 5 segundos.
    refetchInterval: (q) =>
      Object.values(q.state.data ?? {}).some((s) => s === 'ENVIANDO') ? 5000 : false,
  });
}

export function useTentarEnviarDeNovo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (eventId: string) => {
      unwrap(await db().rpc('retry_agenda_sync', { p_event: eventId }));
    },
    onSuccess: () => {
      sincronizarAgenda();
      void qc.invalidateQueries({ queryKey: ['envio-google'] });
    },
  });
}

export function useCancelAgendaEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (eventId: string) => {
      unwrap(await db().rpc('cancel_agenda_event', { p_event: eventId }));
    },
    onSuccess: () => {
      sincronizarAgenda();
      invalidarAgenda(qc);
    },
  });
}
