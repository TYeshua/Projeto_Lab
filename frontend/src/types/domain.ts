// Tipos das linhas do banco usados pelo frontend (espelham as migrações em supabase/migrations).
// Quando houver Docker, prefira regenerar com: supabase gen types typescript --local

export type AcademicLevel = 'IC' | 'MESTRADO' | 'DOUTORADO' | 'POSDOC' | 'OUTRO';
export type MemberRole = 'REVIEWER' | 'RESEARCHER';
export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'REMOVED';
export type PlanStatus =
  'DRAFT' | 'SUBMITTED' | 'NEEDS_REVISION' | 'APPROVED' | 'COMPLETED' | 'SUSPENDED' | 'CANCELLED';
export type ReportFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
export type ObjectiveType = 'SPECIFIC_OBJECTIVE' | 'EXPECTED_RESULT';
export type ActivityCategory = 'METHODOLOGY' | 'PUBLICATION' | 'IP_SOFTWARE' | 'INSTITUTIONAL';

export interface Laboratory {
  id: string;
  name: string;
  institution: string | null;
  coordinator_id: string;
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
  role: MemberRole;
  status: MembershipStatus;
}

export interface MemberRow {
  id: string;
  role: MemberRole;
  status: MembershipStatus;
  created_at: string;
  user_id: string;
  user: { full_name: string } | null;
}

export interface InviteRow {
  id: string;
  code: string;
  role: MemberRole;
  expires_at: string;
  max_uses: number;
  uses: number;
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
