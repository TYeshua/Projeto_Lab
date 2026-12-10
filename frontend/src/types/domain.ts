import type { LeftReason } from '../lib/egressos';

// Tipos das linhas do banco usados pelo frontend (espelham as migrações em supabase/migrations).
// Quando houver Docker, prefira regenerar com: supabase gen types typescript --local

export type AcademicLevel = 'IC' | 'MESTRADO' | 'DOUTORADO' | 'POSDOC' | 'OUTRO';
/** Fase 2B (H2): COLLABORATOR participa de tarefas, demandas e agenda, sem plano. */
export type MemberRole = 'REVIEWER' | 'RESEARCHER' | 'COLLABORATOR';
export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'REMOVED';
export type PlanStatus =
  'DRAFT' | 'SUBMITTED' | 'NEEDS_REVISION' | 'APPROVED' | 'COMPLETED' | 'SUSPENDED' | 'CANCELLED';
export type ReportFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type ObjectiveType = 'SPECIFIC_OBJECTIVE' | 'EXPECTED_RESULT';
export type ActivityCategory = 'METHODOLOGY' | 'PUBLICATION' | 'IP_SOFTWARE' | 'INSTITUTIONAL';
export type ReportStatus = 'SUBMITTED' | 'VALIDATED' | 'NEEDS_ADJUSTMENT' | 'SCOPE_ALERT';
export type ReviewAction = 'VALIDATE' | 'REQUEST_ADJUSTMENT' | 'FLAG_SCOPE';
export type EvidenceType = 'IMAGE' | 'EXTERNAL_LINK' | 'COMMIT';

export interface ProfileRow {
  id: string;
  full_name: string;
  academic_level: AcademicLevel | null;
  /** Obsoleta desde a Fase 2A: os currículos ficam em profile_curricula. */
  lattes_url: string | null;
  /** Data da foto de perfil (null sem foto). */
  avatar_updated_at?: string | null;
  terms_version: string | null;
  terms_accepted_at: string | null;
}

/** Fase 2A (A1): dados visíveis só ao dono e à coordenação do laboratório. */
export interface ProfilePrivate {
  profile_id: string;
  matricula: string | null;
  matricula_orgao: string | null;
  /** Fase 2A (Bloco F): manter o e-mail visível no banco de egressos. */
  alumni_contact_consent?: boolean;
}

export type CurriculumKind =
  'LATTES' | 'ORCID' | 'VITAE' | 'GOOGLE_SCHOLAR' | 'RESEARCHGATE' | 'OTHER';

/** Fase 2A (A3): currículo por link ou PDF. */
export interface ProfileCurriculum {
  id: string;
  profile_id: string;
  kind: CurriculumKind;
  url: string | null;
  file_path: string | null;
  label: string | null;
  created_at: string;
}

export interface Laboratory {
  id: string;
  name: string;
  institution: string | null;
  coordinator_id: string;
  vice_coordinator_id: string | null;
  timezone: string;
}

export interface UmbrellaProject {
  id: string;
  lab_id: string;
  code: string;
  title: string;
  active: boolean;
}

export interface MyMembership {
  membership_id: string;
  project_id: string;
  project_code: string;
  project_title: string;
  lab_id: string;
  lab_name: string;
  lab_timezone: string;
  role: MemberRole;
  status: MembershipStatus;
  mentor_names: string[];
}

export interface MemberRow {
  id: string;
  role: MemberRole;
  status: MembershipStatus;
  created_at: string;
  /** Fase 2A (Bloco F): saída registrada (só em REMOVED). */
  left_at?: string | null;
  left_reason?: LeftReason | null;
  user_id: string;
  user: {
    full_name: string;
    academic_level: AcademicLevel | null;
    avatar_updated_at?: string | null;
  } | null;
}

export interface RemoveMemberResult {
  ok: boolean;
  planos_ativos: { id: string; title: string; status: PlanStatus }[];
}

export interface InviteRow {
  id: string;
  code: string;
  role: MemberRole;
  expires_at: string;
  max_uses: number;
  uses: number;
  auto_approve: boolean;
  created_at: string;
}

export interface FieldComment {
  id: string;
  plan_id: string;
  tab: number;
  field: string | null;
  author_id: string;
  body: string;
  resolved: boolean;
  resolved_at: string | null;
  created_at: string;
  author?: { full_name: string } | null;
}

export interface MentorshipRow {
  id: string;
  mentor_id: string;
  mentee_id: string;
  mentor: { full_name: string; academic_level: AcademicLevel | null } | null;
  mentee: { full_name: string; academic_level: AcademicLevel | null } | null;
}

export interface MenteeSummary {
  mentorship_id: string;
  project_id: string;
  project_code: string;
  project_title: string;
  lab_id: string;
  lab_name: string;
  lab_timezone: string;
  mentee_id: string;
  mentee_name: string;
  mentee_level: AcademicLevel | null;
  plan: {
    id: string;
    title: string;
    status: PlanStatus;
  } | null;
}

export interface PlanPermissions {
  can_view: boolean;
  can_edit: boolean;
  can_supervise: boolean;
  is_owner: boolean;
  is_primary_owner?: boolean;
  is_lab_admin: boolean;
  /** Fase 2B (H1): coordenação ou vice do laboratório, sem ser do plano. */
  edit_as_coordination?: boolean;
  /** Fase 2B (H1): alteração da coordenação em plano homologado ainda não registrada. */
  changes_pending?: boolean;
}

export interface PlanTeamMember {
  user_id: string;
  full_name: string;
  academic_level: AcademicLevel | null;
  is_primary?: boolean;
}

export type DemandStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
export type DemandPriority = 'NORMAL' | 'HIGH' | 'URGENT';
export type AnnouncementSeverity = 'INFO' | 'IMPORTANT' | 'URGENT';
export type AgendaEventKind = 'MEETING' | 'PRESENTATION' | 'DEADLINE' | 'SEMINAR' | 'OTHER';
export type AgendaItemType = 'EVENT' | 'DEMAND' | 'ANNOUNCEMENT' | 'REPORT_SLOT' | 'TASK';

export interface PersonRef {
  user_id: string;
  full_name: string;
  academic_level?: AcademicLevel | null;
  role_label?: string;
}

export interface LabDemandRow {
  id: string;
  lab_id: string;
  lab_name: string;
  lab_timezone: string;
  project_id: string | null;
  project_code: string | null;
  project_title: string | null;
  plan_id: string | null;
  created_by: string;
  creator_name: string;
  title: string;
  description: string | null;
  priority: DemandPriority;
  status: DemandStatus;
  due_date: string;
  due_time: string | null;
  completed_at: string | null;
  completed_by_name: string | null;
  completion_note: string | null;
  created_at: string;
  can_manage: boolean;
  assignees: PersonRef[];
}

export interface LabAnnouncementRow {
  id: string;
  lab_id: string;
  lab_name: string;
  lab_timezone: string;
  project_id: string | null;
  project_code: string | null;
  project_title: string | null;
  created_by: string;
  creator_name: string;
  title: string;
  body: string;
  severity: AnnouncementSeverity;
  reference_date: string | null;
  created_at: string;
  is_read: boolean;
  read_count: number;
  can_manage: boolean;
  targets: PersonRef[];
}

export interface AgendaItemRow {
  item_id: string;
  item_type: AgendaItemType;
  subtype: string;
  agenda_date: string;
  starts_at: string | null;
  ends_at: string | null;
  title: string;
  description: string | null;
  lab_id: string;
  lab_name: string;
  lab_timezone: string;
  project_id: string | null;
  project_code: string | null;
  project_title: string | null;
  plan_id: string | null;
  status: string | null;
  priority: string | null;
  location: string | null;
  meeting_url: string | null;
  creator_name: string;
  can_manage: boolean;
  people: PersonRef[];
  link_to: string | null;
  /** Fase 2A (IA-1): última mudança (SEQUENCE do ICS) e compromisso cancelado (só no feed). */
  updated_at?: string | null;
  cancelled?: boolean;
}

export interface CreatableScopes {
  labs: { id: string; name: string; timezone: string; can_lab_wide: boolean }[];
  projects: { id: string; lab_id: string; code: string; title: string }[];
}

export interface ReportSlotRow {
  slot_id: string;
  period_start: string;
  period_end: string;
  due_date: string;
  report_id: string | null;
  report_status: ReportStatus | null;
  submitted_at: string | null;
}

export interface ActivityProgressRow {
  activity_id: string;
  plan_id: string;
  validated_progress: number;
  last_validated_at: string | null;
  /** Avanço declarado na adesão de um plano já em andamento (0 se não houver). */
  baseline_progress?: number;
}

export interface ReportActivityRow {
  id: string;
  report_id: string;
  activity_id: string | null;
  is_out_of_scope: boolean;
  out_of_scope_title: string | null;
  reported_progress: number | null;
  activity?: { title: string } | null;
}

export interface ReportEvidenceRow {
  id: string;
  report_id: string;
  type: EvidenceType;
  storage_path: string | null;
  url: string | null;
  caption: string | null;
  mime_type: string | null;
  created_at: string;
}

export interface ReportReviewRow {
  id: string;
  report_id: string;
  reviewer_id: string;
  action: ReviewAction;
  comment: string | null;
  created_at: string;
  reviewer?: { full_name: string } | null;
}

export interface PeriodicReportDetail {
  id: string;
  slot_id: string;
  plan_id: string;
  researcher_id: string;
  did_text: string;
  blocked_text: string | null;
  next_text: string | null;
  status: ReportStatus;
  submitted_at: string;
  resubmitted_at: string | null;
  updated_at: string;
  slot: { id: string; period_start: string; period_end: string; due_date: string } | null;
  plan: {
    id: string;
    title: string;
    start_date: string | null;
    end_date: string | null;
    require_image: boolean;
    project_id: string;
    project: {
      code: string;
      title: string;
      lab?: { id: string; name: string; timezone: string } | null;
    } | null;
  } | null;
  researcher: { full_name: string; academic_level: AcademicLevel | null } | null;
  activities: ReportActivityRow[];
  evidences: ReportEvidenceRow[];
  reviews: ReportReviewRow[];
}

export interface ReviewQueueItem {
  id: string;
  slot_id: string;
  plan_id: string;
  researcher_id: string;
  status: ReportStatus;
  submitted_at: string;
  resubmitted_at: string | null;
  is_late?: boolean;
  slot: { period_start: string; period_end: string; due_date: string } | null;
  plan: {
    id?: string;
    title: string;
    project_id?: string;
    project_code?: string;
    project_title?: string;
    lab_id?: string;
    lab_name?: string;
    lab_timezone?: string;
  } | null;
  researcher: { full_name: string; academic_level: AcademicLevel | null } | null;
}

export interface ReviewQueuePageResult {
  total: number;
  items: ReviewQueueItem[];
}
