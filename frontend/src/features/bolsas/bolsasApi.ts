// Bolsas (Fase 2A, Bloco E). O banco decide quem vê: a bolsa aparece para a coordenação, o
// orientador designado e o próprio bolsista; o valor mensal, só para a coordenação.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ScholarshipAgency, ScholarshipModality, ScholarshipStatus } from '../../lib/bolsas';
import { db, unwrap } from '../../lib/db';

export interface Bolsa {
  id: string;
  plan_id: string;
  profile_id: string;
  agency: ScholarshipAgency;
  agency_detail: string | null;
  modality: ScholarshipModality;
  start_date: string;
  end_date: string;
  status: ScholarshipStatus;
  notes: string | null;
}

export interface BolsaDoLaboratorio {
  scholarship_id: string;
  plan_id: string;
  plan_title: string;
  project_code: string;
  profile_id: string;
  full_name: string;
  agency: ScholarshipAgency;
  agency_detail: string | null;
  modality: ScholarshipModality;
  start_date: string;
  end_date: string;
  status: ScholarshipStatus;
  days_left: number;
  months_left: number;
  alert_band: 30 | 60 | 90 | null;
  monthly_amount_cents: number | null;
  total_amount_cents: number | null;
}

const chaves = {
  doPlano: (planId: string) => ['bolsas', 'plano', planId] as const,
  valores: (ids: string) => ['bolsas', 'valores', ids] as const,
  doLab: (labId: string) => ['bolsas', 'lab', labId] as const,
  acumulo: (labId: string) => ['bolsas', 'acumulo', labId] as const,
};

export function useBolsasDoPlano(planId: string) {
  return useQuery({
    queryKey: chaves.doPlano(planId),
    enabled: Boolean(planId),
    queryFn: async () =>
      unwrap(
        await db()
          .from('scholarships')
          .select(
            'id, plan_id, profile_id, agency, agency_detail, modality, start_date, end_date, status, notes',
          )
          .eq('plan_id', planId)
          .order('start_date', { ascending: false }),
      ) as Bolsa[],
  });
}

/** Valores mensais (só voltam para a coordenação). */
export function useValoresDasBolsas(ids: string[], habilitado: boolean) {
  const chave = [...ids].sort().join(',');
  return useQuery({
    queryKey: chaves.valores(chave),
    enabled: habilitado && ids.length > 0,
    queryFn: async () => {
      const linhas = unwrap(
        await db()
          .from('scholarship_values')
          .select('scholarship_id, monthly_amount_cents')
          .in('scholarship_id', ids),
      ) as { scholarship_id: string; monthly_amount_cents: number }[];
      return new Map(linhas.map((l) => [l.scholarship_id, l.monthly_amount_cents]));
    },
  });
}

export interface DadosDaBolsa {
  id?: string;
  plan_id: string;
  profile_id: string;
  agency: ScholarshipAgency;
  agency_detail: string;
  modality: ScholarshipModality;
  start_date: string;
  end_date: string;
  status: ScholarshipStatus;
  notes: string;
  /** Centavos; null apaga o valor. */
  monthly_amount_cents: number | null;
}

export function useSalvarBolsa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dados: DadosDaBolsa) => {
      const id = dados.id ?? crypto.randomUUID();
      const linha = {
        plan_id: dados.plan_id,
        profile_id: dados.profile_id,
        agency: dados.agency,
        agency_detail: dados.agency_detail.trim() || null,
        modality: dados.modality,
        start_date: dados.start_date,
        end_date: dados.end_date,
        status: dados.status,
        notes: dados.notes.trim() || null,
      };
      if (dados.id) {
        unwrap(await db().from('scholarships').update(linha).eq('id', id));
      } else {
        unwrap(
          await db()
            .from('scholarships')
            .insert({ id, ...linha }),
        );
      }
      if (dados.monthly_amount_cents === null) {
        unwrap(await db().from('scholarship_values').delete().eq('scholarship_id', id));
      } else {
        unwrap(
          await db()
            .from('scholarship_values')
            .upsert(
              { scholarship_id: id, monthly_amount_cents: dados.monthly_amount_cents },
              { onConflict: 'scholarship_id' },
            ),
        );
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['bolsas'] }),
  });
}

export function useBolsasDoLaboratorio(labId: string) {
  return useQuery({
    queryKey: chaves.doLab(labId),
    enabled: Boolean(labId),
    queryFn: async () =>
      unwrap(await db().rpc('lab_scholarships', { p_lab: labId })) as BolsaDoLaboratorio[],
  });
}

/** Opção do laboratório: permitir que a mesma pessoa tenha duas bolsas ativas ao mesmo tempo. */
export function useAcumuloDeBolsas(labId: string) {
  return useQuery({
    queryKey: chaves.acumulo(labId),
    enabled: Boolean(labId),
    queryFn: async () => {
      const linha = unwrap(
        await db()
          .from('laboratories')
          .select('allow_scholarship_stacking')
          .eq('id', labId)
          .maybeSingle(),
      ) as { allow_scholarship_stacking: boolean } | null;
      return linha?.allow_scholarship_stacking ?? false;
    },
  });
}

export function useDefinirAcumulo(labId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (permitir: boolean) =>
      unwrap(
        await db()
          .from('laboratories')
          .update({ allow_scholarship_stacking: permitir })
          .eq('id', labId),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: chaves.acumulo(labId) }),
  });
}
