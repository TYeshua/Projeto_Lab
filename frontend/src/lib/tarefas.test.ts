import { describe, expect, it } from 'vitest';
import {
  agrupar,
  filtrar,
  grupoDePrazo,
  lerFiltros,
  mudancaAoMover,
  posicaoEntre,
  prazoDoGrupo,
  quantosFiltros,
  resumir,
  tarefasEmCsv,
  type Coluna,
  type Tarefa,
} from './tarefas';

// 02/12/2026 é uma quarta-feira: a semana fecha no domingo, 06/12.
const HOJE = '2026-12-02';

function tarefa(p: Partial<Tarefa> & { id: string }): Tarefa {
  return {
    project_id: 'proj',
    plan_id: null,
    bucket_id: 'c1',
    activity_id: null,
    title: p.id,
    notes: null,
    status: 'NAO_INICIADA',
    priority: 'MEDIA',
    start_date: null,
    due_date: null,
    position: 1,
    created_by: 'eu',
    created_at: '2026-11-01T12:00:00Z',
    completed_at: null,
    responsaveis: [],
    rotulos: [],
    itens: { total: 0, feitos: 0 },
    anexos: 0,
    imagem: null,
    comentarios: 0,
    ...p,
  };
}

const colunas: Coluna[] = [
  { id: 'c1', project_id: 'proj', plan_id: null, name: 'A fazer', position: 1 },
  { id: 'c2', project_id: 'proj', plan_id: null, name: 'Fazendo', position: 2 },
];

describe('T-UI-2A-C · tarefas', () => {
  it('agrupa pelo prazo com a semana de segunda a domingo; concluída não fica atrasada', () => {
    const g = (due: string | null, status: Tarefa['status'] = 'NAO_INICIADA') =>
      grupoDePrazo({ due_date: due, status }, HOJE);
    expect(g('2026-11-30')).toBe('ATRASADAS');
    expect(g('2026-11-30', 'CONCLUIDA')).toBe('FUTURO');
    expect(g('2026-12-02')).toBe('HOJE');
    expect(g('2026-12-03')).toBe('AMANHA');
    expect(g('2026-12-06')).toBe('ESTA_SEMANA');
    expect(g('2026-12-07')).toBe('PROXIMA_SEMANA');
    expect(g('2026-12-13')).toBe('PROXIMA_SEMANA');
    expect(g('2026-12-14')).toBe('FUTURO');
    expect(g(null)).toBe('SEM_DATA');
  });

  it('soltar numa coluna de prazo define o prazo; atrasadas e "mais adiante" não mudam a data', () => {
    expect(prazoDoGrupo('HOJE', HOJE)).toBe('2026-12-02');
    expect(prazoDoGrupo('AMANHA', HOJE)).toBe('2026-12-03');
    expect(prazoDoGrupo('ESTA_SEMANA', HOJE)).toBe('2026-12-06');
    expect(prazoDoGrupo('PROXIMA_SEMANA', HOJE)).toBe('2026-12-13');
    expect(prazoDoGrupo('SEM_DATA', HOJE)).toBeNull();
    expect(prazoDoGrupo('ATRASADAS', HOJE)).toBeUndefined();
    expect(prazoDoGrupo('FUTURO', HOJE)).toBeUndefined();
  });

  it('arrastar edita o campo do agrupamento', () => {
    const t = tarefa({ id: 't', start_date: '2026-12-10', due_date: '2026-12-20' });
    const porColuna = agrupar(
      [t, tarefa({ id: 'u', bucket_id: 'c2', position: 4 })],
      'coluna',
      colunas,
      HOJE,
    );
    expect(mudancaAoMover(t, 'coluna', 'c2', porColuna, HOJE)).toEqual({
      bucket_id: 'c2',
      position: 5,
    });
    expect(mudancaAoMover(t, 'coluna', 'c1', porColuna, HOJE)).toBeNull();
    expect(mudancaAoMover(t, 'situacao', 'CONCLUIDA', [], HOJE)).toEqual({ status: 'CONCLUIDA' });
    // O início acompanha quando o novo prazo fica antes dele.
    expect(mudancaAoMover(t, 'prazo', 'HOJE', [], HOJE)).toEqual({
      due_date: '2026-12-02',
      start_date: '2026-12-02',
    });
    expect(mudancaAoMover(t, 'prazo', 'FUTURO', [], HOJE)).toBeNull();
  });

  it('posição entre vizinhas sem renumerar as outras', () => {
    expect(posicaoEntre(null, null)).toBe(1);
    expect(posicaoEntre(null, 3)).toBe(2);
    expect(posicaoEntre(3, null)).toBe(4);
    expect(posicaoEntre(1, 2)).toBe(1.5);
  });

  it('filtros vêm da URL e combinam', () => {
    const f = lerFiltros(new URLSearchParams('q=planilha&pessoa=ana&atrasadas=1&prioridade=XYZ'));
    expect(f.prioridade).toBeNull();
    expect(quantosFiltros(f)).toBe(3);
    const lista = [
      tarefa({
        id: 'a',
        title: 'Pedir a planilha',
        due_date: '2026-11-01',
        responsaveis: [{ id: 'ana', full_name: 'Ana' }],
      }),
      tarefa({
        id: 'b',
        title: 'Pedir a planilha',
        due_date: '2026-12-20',
        responsaveis: [{ id: 'ana', full_name: 'Ana' }],
      }),
      tarefa({ id: 'c', title: 'Outra coisa', due_date: '2026-11-01' }),
    ];
    expect(filtrar(lista, f, HOJE).map((t) => t.id)).toEqual(['a']);
    expect(
      filtrar(lista, lerFiltros(new URLSearchParams('pessoa=ninguem')), HOJE).map((t) => t.id),
    ).toEqual(['c']);
  });

  it('resumo por situação e por responsável, com "sem responsável" no fim', () => {
    const r = resumir(
      [
        tarefa({
          id: 'a',
          due_date: '2026-11-01',
          responsaveis: [{ id: 'ana', full_name: 'Ana' }],
        }),
        tarefa({ id: 'b', status: 'CONCLUIDA', responsaveis: [{ id: 'ana', full_name: 'Ana' }] }),
        tarefa({
          id: 'c',
          status: 'EM_ANDAMENTO',
          responsaveis: [
            { id: 'ana', full_name: 'Ana' },
            { id: 'bia', full_name: 'Bia' },
          ],
        }),
        tarefa({ id: 'd' }),
      ],
      HOJE,
    );
    expect(r.porSituacao).toEqual({ NAO_INICIADA: 2, EM_ANDAMENTO: 1, CONCLUIDA: 1 });
    expect(r.atrasadas).toBe(1);
    expect(r.pessoas.map((p) => [p.nome, p.abertas, p.atrasadas, p.concluidas])).toEqual([
      ['Ana', 2, 1, 1],
      ['Bia', 1, 0, 0],
      ['Sem responsável', 1, 0, 0],
    ]);
    expect(r.maiorCarga).toBe(2);
  });

  it('planilha com ; e BOM, e fórmula vira texto', () => {
    const csv = tarefasEmCsv(
      [tarefa({ id: 'a', title: '=HYPERLINK("x")', itens: { total: 3, feitos: 1 } })],
      colunas,
      [],
    );
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const linha = csv.split('\r\n')[1] ?? '';
    expect(linha.startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
    expect(linha).toContain(';A fazer;Não iniciada;Média;');
    expect(linha).toContain(';1/3;');
  });
});
