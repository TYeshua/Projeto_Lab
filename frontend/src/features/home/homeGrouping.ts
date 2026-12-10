import type { Laboratory, MenteeSummary, MyMembership } from '../../types/domain';
import { ehEncarregadoDoPlano, type LoadedPlan } from '../plans/planApi';

export interface LabHomeContext {
  labId: string;
  labName: string;
  labTimezone: string;
  isLabAdmin: boolean;
  isTitular: boolean;
  projetosPesquisador: { id: string; label: string }[];
  /** Fase 2B (H2): projetos em que a pessoa colabora (sem plano). */
  projetosColaborador: { id: string; label: string }[];
  /** Fase 2B (H2): projetos em que a pessoa revisa. */
  projetosRevisor: { id: string; label: string }[];
  pendentes: MyMembership[];
  meusPlanos: LoadedPlan[];
  planosCoordenacao: LoadedPlan[];
  planosAcompanhados: LoadedPlan[];
  orientandos: MenteeSummary[];
}

export interface AgruparHomeInput {
  userId: string;
  labs: readonly Laboratory[];
  memberships: readonly MyMembership[];
  planos: readonly LoadedPlan[];
  supervisedPlanIds: ReadonlySet<string>;
  mentees: readonly MenteeSummary[];
}

const emRevisao = (p: LoadedPlan) =>
  p.meta.status === 'SUBMITTED' || p.meta.status === 'NEEDS_REVISION';

/**
 * A2: agrupa o contexto da Home por laboratório para pessoas com múltiplos papéis/laboratórios.
 * Cada laboratório exibe apenas os blocos correspondentes aos papéis da pessoa naquele laboratório.
 */
export function agruparContextosPorLab({
  userId,
  labs,
  memberships,
  planos,
  supervisedPlanIds,
  mentees,
}: AgruparHomeInput): LabHomeContext[] {
  const mapa = new Map<string, LabHomeContext>();

  const garantir = (labId: string, labName: string, labTimezone = 'America/Belem') => {
    let ctx = mapa.get(labId);
    if (!ctx) {
      ctx = {
        labId,
        labName,
        labTimezone,
        isLabAdmin: false,
        isTitular: false,
        projetosPesquisador: [],
        projetosColaborador: [],
        projetosRevisor: [],
        pendentes: [],
        meusPlanos: [],
        planosCoordenacao: [],
        planosAcompanhados: [],
        orientandos: [],
      };
      mapa.set(labId, ctx);
    }
    return ctx;
  };

  for (const lab of labs) {
    const ctx = garantir(lab.id, lab.name, lab.timezone);
    ctx.isLabAdmin = true;
    ctx.isTitular = lab.coordinator_id === userId;
  }

  for (const v of memberships) {
    const ctx = garantir(v.lab_id, v.lab_name, v.lab_timezone);
    if (v.status === 'PENDING') {
      ctx.pendentes.push(v);
    } else if (v.status === 'ACTIVE') {
      const projeto = { id: v.project_id, label: `${v.project_code} · ${v.project_title}` };
      if (v.role === 'RESEARCHER') ctx.projetosPesquisador.push(projeto);
      else if (v.role === 'COLLABORATOR') ctx.projetosColaborador.push(projeto);
      else ctx.projetosRevisor.push(projeto);
    }
  }

  for (const m of mentees) {
    const ctx = garantir(m.lab_id, m.lab_name, m.lab_timezone);
    ctx.orientandos.push(m);
  }

  const labAdminIds = new Set(labs.map((l) => l.id));

  for (const p of planos) {
    const labId = p.meta.project?.lab_id;
    if (!labId) continue;
    const labName = p.meta.project?.lab?.name ?? 'Laboratório';
    const labTz = p.meta.project?.lab?.timezone ?? 'America/Belem';
    const ctx = garantir(labId, labName, labTz);

    if (ehEncarregadoDoPlano(p.meta, userId)) {
      ctx.meusPlanos.push(p);
    } else if (labAdminIds.has(labId)) {
      ctx.planosCoordenacao.push(p);
    } else if (supervisedPlanIds.has(p.meta.id)) {
      ctx.planosAcompanhados.push(p);
    }
  }

  return [...mapa.values()]
    .map((ctx) => ({
      ...ctx,
      planosAcompanhados: [...ctx.planosAcompanhados].sort(
        (a, b) => Number(emRevisao(b)) - Number(emRevisao(a)),
      ),
    }))
    .sort((a, b) => a.labName.localeCompare(b.labName));
}
