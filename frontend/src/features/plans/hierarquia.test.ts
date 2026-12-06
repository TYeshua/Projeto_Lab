import { describe, expect, it } from 'vitest';
import {
  ajustarPais,
  arvore,
  avancoAgregado,
  criariaCiclo,
  datasDosMeses,
  desindentar,
  excluirComFilhas,
  folhas,
  indentar,
  mesDaData,
  moverEntreIrmas,
  normalizarAtividade,
  podeIndentar,
} from './hierarquia';
import type { ActivityDraft, DependencyDraft } from './planTypes';

const a = (id: string, extra: Partial<ActivityDraft> = {}): ActivityDraft => ({
  id,
  step_id: null,
  title: id.toUpperCase(),
  category: 'METHODOLOGY',
  start_month: 1,
  end_month: 1,
  position: 1,
  parent_id: null,
  level: 'MACRO',
  start_date: null,
  end_date: null,
  is_milestone: false,
  responsible_id: null,
  ...extra,
});

describe('Fase 2A — cronograma com hierarquia (Bloco B)', () => {
  it('T-FE-2A-B1: meses e datas com a mesma conta do banco', () => {
    expect(mesDaData('2026-09-01', '2026-10-15')).toBe(2);
    expect(mesDaData('2026-09-01', '2027-01-10')).toBe(5);
    expect(mesDaData('2026-09-01', '2026-08-20')).toBe(1);
    expect(datasDosMeses('2026-09-01', 3, 4)).toEqual({
      start_date: '2026-11-01',
      end_date: '2026-12-31',
    });
    expect(datasDosMeses('2026-09-15', 12, 12)).toEqual({
      start_date: '2027-08-01',
      end_date: '2027-08-31',
    });
    // Vigência no meio do mês: as datas ficam presas a ela; mês além da vigência fica como está.
    expect(datasDosMeses('2026-09-15', 1, 1, '2027-09-14')).toEqual({
      start_date: '2026-09-15',
      end_date: '2026-09-30',
    });
    expect(datasDosMeses('2026-09-15', 13, 13, '2027-09-14')).toEqual({
      start_date: '2027-09-01',
      end_date: '2027-09-14',
    });
    expect(datasDosMeses('2026-09-15', 14, 14, '2027-09-14').end_date).toBe('2027-10-31');
    expect(
      normalizarAtividade(
        a('x', { start_date: '2026-10-15', end_date: '2027-01-10' }),
        '2026-09-01',
      ),
    ).toMatchObject({ start_month: 2, end_month: 5 });
    expect(
      normalizarAtividade(
        a('m', { start_date: '2027-03-20', end_date: '2027-04-30', is_milestone: true }),
        '2026-09-01',
      ),
    ).toMatchObject({ end_date: '2027-03-20', start_month: 7, end_month: 7 });
    expect(
      normalizarAtividade(a('s', { start_month: 3, end_month: 4 }), '2026-09-01'),
    ).toMatchObject({ start_date: '2026-11-01', end_date: '2026-12-31' });
  });

  it('T-FE-2A-B2: indentar e desindentar mudam o nível pela profundidade', () => {
    const base = [a('p', { position: 1 }), a('q', { position: 2 }), a('r', { position: 3 })];
    expect(podeIndentar(base, 'p')).toBe(false);
    const dentro = indentar(base, 'q');
    expect(dentro.find((x) => x.id === 'q')).toMatchObject({ parent_id: 'p', level: 'ETAPA' });
    const neta = indentar(indentar(dentro, 'r'), 'r');
    expect(neta.find((x) => x.id === 'r')).toMatchObject({ parent_id: 'q', level: 'SUBETAPA' });
    const fora = desindentar(neta, 'r');
    expect(fora.find((x) => x.id === 'r')).toMatchObject({ parent_id: 'p', level: 'ETAPA' });
    expect(arvore(fora).map((n) => [n.atividade.id, n.profundidade])).toEqual([
      ['p', 0],
      ['q', 1],
      ['r', 1],
    ]);
  });

  it('T-FE-2A-B3: não passa de 4 níveis e reordena entre irmãs', () => {
    let lista = [
      a('n1', { position: 1 }),
      a('n2', { position: 2 }),
      a('n3', { position: 3 }),
      a('n4', { position: 4 }),
      a('n5', { position: 5 }),
    ];
    lista = indentar(lista, 'n2');
    lista = indentar(indentar(lista, 'n3'), 'n3');
    lista = indentar(indentar(indentar(lista, 'n4'), 'n4'), 'n4');
    expect(lista.find((x) => x.id === 'n4')?.level).toBe('MICRO');
    lista = indentar(indentar(indentar(lista, 'n5'), 'n5'), 'n5');
    expect(podeIndentar(lista, 'n5')).toBe(false);

    const irmas = [a('x', { position: 1 }), a('y', { position: 2 })];
    expect(arvore(moverEntreIrmas(irmas, 'y', -1)).map((n) => n.atividade.id)).toEqual(['y', 'x']);
  });

  it('T-FE-2A-B4: o pai cresce para cobrir a filha e exclusão leva filhas e dependências', () => {
    const lista = [
      a('p', { start_date: '2026-09-01', end_date: '2026-10-31' }),
      a('f', { parent_id: 'p', level: 'ETAPA', start_date: '2026-10-01', end_date: '2026-11-15' }),
      a('o', { position: 2 }),
    ];
    expect(ajustarPais(lista, 'f').find((x) => x.id === 'p')).toMatchObject({
      start_date: '2026-09-01',
      end_date: '2026-11-15',
    });
    const deps: DependencyDraft[] = [
      { id: 'd1', predecessor_id: 'f', successor_id: 'o', kind: 'FS' },
    ];
    const r = excluirComFilhas(lista, deps, 'p');
    expect(r.atividades.map((x) => x.id)).toEqual(['o']);
    expect(r.dependencias).toEqual([]);
    expect(folhas(lista).map((x) => x.id)).toEqual(['f', 'o']);
  });

  it('T-FE-2A-B5: dependência que fecha ciclo é detectada', () => {
    const deps: DependencyDraft[] = [
      { id: 'd1', predecessor_id: 'a', successor_id: 'b', kind: 'FS' },
      { id: 'd2', predecessor_id: 'b', successor_id: 'c', kind: 'FS' },
    ];
    expect(criariaCiclo(deps, 'c', 'a')).toBe(true);
    expect(criariaCiclo(deps, 'a', 'c')).toBe(false);
    expect(criariaCiclo(deps, 'a', 'a')).toBe(true);
  });

  it('T-FE-2A-B6: avanço do pai é a média das filhas ponderada pela duração (igual ao banco)', () => {
    const lista = [
      a('p', { start_date: '2026-10-15', end_date: '2027-01-10' }),
      a('c1', { parent_id: 'p', level: 'ETAPA', start_date: '2026-10-15', end_date: '2026-10-24' }),
      a('c2', {
        parent_id: 'p',
        level: 'ETAPA',
        position: 2,
        start_date: '2026-11-01',
        end_date: '2026-11-30',
      }),
    ];
    const avanco = avancoAgregado(lista, new Map([['c1', 100]]));
    expect(avanco.get('c1')).toBe(100);
    expect(avanco.get('c2')).toBe(0);
    expect(avanco.get('p')).toBe(25);
  });

  it('T-FE-2A-B7: ciclo nos dados não trava a árvore', () => {
    const lista = [
      a('c1', { parent_id: 'c2', level: 'ETAPA' }),
      a('c2', { parent_id: 'c1', level: 'ETAPA', position: 2 }),
    ];
    expect(arvore(lista).map((n) => n.atividade.id)).toEqual(['c1', 'c2']);
  });
});
