import { describe, expect, it } from 'vitest';
import { isValidLattesUrl, precisaAvisoNivelOrientacao } from '../../lib/academicLevel';
import type { Laboratory, MyMembership } from '../../types/domain';
import type { LoadedPlan } from '../plans/planApi';
import { enviadoComAtraso, hojeIsoLocal } from '../reports/reportUtils';
import { agruparContextosPorLab } from './homeGrouping';

function planoFake(overrides: Partial<LoadedPlan['meta']> & { title?: string }): LoadedPlan {
  const { title = 'Plano teste', ...metaRest } = overrides;
  return {
    meta: {
      id: 'p1',
      project_id: 'proj1',
      researcher_id: 'u1',
      status: 'APPROVED',
      updated_at: '2026-10-01T12:00:00Z',
      report_frequency: 'WEEKLY',
      due_weekday: 4,
      due_day_of_month: null,
      require_image: false,
      project: {
        id: 'proj1',
        code: 'PRO-1',
        title: 'Projeto 1',
        lab_id: 'lab1',
        lab: { id: 'lab1', name: 'Lab A', timezone: 'America/Belem' },
      },
      researcher: { full_name: 'Pesquisadora', academic_level: 'DOUTORADO' },
      ...metaRest,
    },
    draft: {
      title,
      call_notice: '',
      grant_modality: '',
      grant_type: '',
      knowledge_area: '',
      start_date: '2026-09-01',
      end_date: '2027-08-31',
      summary: '',
      introduction: '',
      justification: '',
      general_objective: '',
      objectives: [],
      steps: [],
      activities: [],
      dependencies: [],
      references: [],
    },
  };
}

describe('Fase 1C Bloco A — Testes de unidade (T-FE-1C-A1 e T-FE-1C-A2)', () => {
  it('T-FE-1C-A1: aviso de nível na orientação aparece só quando orientador <= orientando (OUTRO não compara)', () => {
    // Orientador de nível maior: sem aviso
    expect(precisaAvisoNivelOrientacao('POSDOC', 'IC')).toBe(false);
    expect(precisaAvisoNivelOrientacao('POSDOC', 'DOUTORADO')).toBe(false);
    expect(precisaAvisoNivelOrientacao('DOUTORADO', 'MESTRADO')).toBe(false);
    expect(precisaAvisoNivelOrientacao('MESTRADO', 'IC')).toBe(false);

    // Orientador de nível igual ou menor: com aviso
    expect(precisaAvisoNivelOrientacao('IC', 'IC')).toBe(true);
    expect(precisaAvisoNivelOrientacao('IC', 'MESTRADO')).toBe(true);
    expect(precisaAvisoNivelOrientacao('MESTRADO', 'MESTRADO')).toBe(true);
    expect(precisaAvisoNivelOrientacao('MESTRADO', 'DOUTORADO')).toBe(true);
    expect(precisaAvisoNivelOrientacao('DOUTORADO', 'DOUTORADO')).toBe(true);
    expect(precisaAvisoNivelOrientacao('DOUTORADO', 'POSDOC')).toBe(true);
    expect(precisaAvisoNivelOrientacao('POSDOC', 'POSDOC')).toBe(true);

    // OUTRO ou ausente: não compara
    expect(precisaAvisoNivelOrientacao('OUTRO', 'DOUTORADO')).toBe(false);
    expect(precisaAvisoNivelOrientacao('IC', 'OUTRO')).toBe(false);
    expect(precisaAvisoNivelOrientacao('OUTRO', 'OUTRO')).toBe(false);
    expect(precisaAvisoNivelOrientacao(null, 'IC')).toBe(false);
    expect(precisaAvisoNivelOrientacao('IC', null)).toBe(false);
  });

  it('T-FE-1C-A2: home agrupa por laboratório sem misturar coordenação do Lab B com doutorado no Lab A', () => {
    const userId = 'u-multi';
    const labB: Laboratory = {
      id: 'lab-b',
      name: 'Laboratório B',
      institution: 'UFPA',
      coordinator_id: userId,
      vice_coordinator_id: null,
      timezone: 'America/Sao_Paulo',
    };
    const memberships: MyMembership[] = [
      {
        membership_id: 'm-a',
        project_id: 'proj-a',
        project_code: 'PRO-A',
        project_title: 'Projeto Alfa',
        lab_id: 'lab-a',
        lab_name: 'Laboratório A',
        lab_timezone: 'America/Belem',
        role: 'RESEARCHER',
        status: 'ACTIVE',
        mentor_names: ['Pós-Doc Mentor'],
      },
    ];
    const meuPlanoLabA = planoFake({
      id: 'plano-meu-a',
      project_id: 'proj-a',
      researcher_id: userId,
      title: 'Meu Doutorado no Lab A',
      project: {
        id: 'proj-a',
        code: 'PRO-A',
        title: 'Projeto Alfa',
        lab_id: 'lab-a',
        lab: { id: 'lab-a', name: 'Laboratório A', timezone: 'America/Belem' },
      },
    });
    const planoBolsistaLabB = planoFake({
      id: 'plano-ic-b',
      project_id: 'proj-b',
      researcher_id: 'u-ic-b',
      status: 'SUBMITTED',
      title: 'Plano IC no Lab B',
      project: {
        id: 'proj-b',
        code: 'PRO-B',
        title: 'Projeto Beta',
        lab_id: 'lab-b',
        lab: { id: 'lab-b', name: 'Laboratório B', timezone: 'America/Sao_Paulo' },
      },
      researcher: { full_name: 'Bolsista IC B', academic_level: 'IC' },
    });

    const grupos = agruparContextosPorLab({
      userId,
      labs: [labB],
      memberships,
      planos: [meuPlanoLabA, planoBolsistaLabB],
      supervisedPlanIds: new Set(['plano-ic-b']),
      mentees: [],
    });

    expect(grupos).toHaveLength(2);
    const ctxA = grupos.find((g) => g.labId === 'lab-a')!;
    const ctxB = grupos.find((g) => g.labId === 'lab-b')!;

    expect(ctxA.isLabAdmin).toBe(false);
    expect(ctxA.meusPlanos.map((p) => p.meta.id)).toEqual(['plano-meu-a']);
    expect(ctxA.planosCoordenacao).toEqual([]);
    expect(ctxA.projetosPesquisador).toHaveLength(1);

    expect(ctxB.isLabAdmin).toBe(true);
    expect(ctxB.isTitular).toBe(true);
    expect(ctxB.planosCoordenacao.map((p) => p.meta.id)).toEqual(['plano-ic-b']);
    expect(ctxB.meusPlanos).toEqual([]);
    expect(ctxB.projetosPesquisador).toEqual([]);
  });

  it('A5 & A9: validação de URL do Lattes e cálculo de data/atraso no fuso do laboratório', () => {
    expect(isValidLattesUrl('')).toBe(true);
    expect(isValidLattesUrl('http://lattes.cnpq.br/1234567890123456')).toBe(true);
    expect(isValidLattesUrl('https://lattes.cnpq.br/1234567890123456')).toBe(true);
    expect(isValidLattesUrl('https://github.com/alguem')).toBe(false);

    // 2026-10-11T01:00:00Z = 2026-10-10 22:00 em Belém (no prazo) e 2026-10-11 01:00 em UTC (atrasado)
    expect(hojeIsoLocal(new Date('2026-10-11T01:00:00Z'), 'America/Belem')).toBe('2026-10-10');
    expect(enviadoComAtraso('2026-10-11T01:00:00Z', '2026-10-10', 'America/Belem')).toBe(false);
    expect(enviadoComAtraso('2026-10-11T01:00:00Z', '2026-10-10', 'UTC')).toBe(true);
  });
});
