// Fase 2B (H2): uma pessoa em três laboratórios, com um papel diferente em cada um.
import { describe, expect, it } from 'vitest';
import { agruparContextosPorLab } from '../features/home/homeGrouping';
import type { Laboratory, MyMembership } from '../types/domain';
import { escolherEscopo, laboratoriosDaPessoa, TODOS } from './escopoDeLab';

const vinculo = (lab: string, nome: string, role: MyMembership['role'], projeto: string) =>
  ({
    membership_id: `m-${projeto}`,
    project_id: projeto,
    project_code: projeto.toUpperCase(),
    project_title: `Projeto ${projeto}`,
    lab_id: lab,
    lab_name: nome,
    lab_timezone: 'America/Belem',
    role,
    status: 'ACTIVE',
    mentor_names: [],
  }) as MyMembership;

const labC = {
  id: 'c',
  name: 'Lab C',
  coordinator_id: 'eu',
  vice_coordinator_id: null,
  timezone: 'America/Belem',
} as unknown as Laboratory;

const vinculos = [
  vinculo('a', 'Lab A', 'RESEARCHER', 'pa'),
  vinculo('b', 'Lab B', 'COLLABORATOR', 'pb'),
  vinculo('b', 'Lab B', 'REVIEWER', 'pb2'),
];

describe('Fase 2B — H2 vários laboratórios', () => {
  it('T-FE-2B-H2a: o papel da pessoa aparece claro em cada laboratório', () => {
    expect(laboratoriosDaPessoa('eu', [labC], vinculos)).toEqual([
      { id: 'a', nome: 'Lab A', papeis: ['Bolsista'] },
      { id: 'b', nome: 'Lab B', papeis: ['Colaborador', 'Supervisor'] },
      { id: 'c', nome: 'Lab C', papeis: ['Coordenação'] },
    ]);
  });

  it('T-FE-2B-H2b: no Início, o colaborador tem os projetos dele e nenhum plano', () => {
    const grupos = agruparContextosPorLab({
      userId: 'eu',
      labs: [labC],
      memberships: vinculos,
      planos: [],
      supervisedPlanIds: new Set(),
      mentees: [],
    });
    const b = grupos.find((g) => g.labId === 'b');
    expect(b?.projetosColaborador).toEqual([{ id: 'pb', label: 'PB · Projeto pb' }]);
    expect(b?.projetosPesquisador).toEqual([]);
    expect(b?.projetosRevisor).toEqual([{ id: 'pb2', label: 'PB2 · Projeto pb2' }]);
    expect(grupos.find((g) => g.labId === 'c')?.isLabAdmin).toBe(true);
  });

  it('T-FE-2B-H2c: o escopo escolhido fica no aparelho', () => {
    escolherEscopo('b');
    expect(window.localStorage.getItem('lab-manager:escopo-de-laboratorio')).toBe('b');
    escolherEscopo(TODOS);
    expect(window.localStorage.getItem('lab-manager:escopo-de-laboratorio')).toBe(TODOS);
  });
});
