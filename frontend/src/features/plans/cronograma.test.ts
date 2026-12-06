import { describe, expect, it } from 'vitest';
import { aplicarArraste, mesesDaVigencia } from './cronograma';
import { moverItem, removerItem } from './listas';
import { computePlanDiff, isEmptyDiff } from './planDiff';
import { emptyDraft, type ActivityDraft } from './planTypes';

const atividade: ActivityDraft = {
  id: 'a1',
  step_id: null,
  title: 'Leitura',
  category: 'METHODOLOGY',
  start_month: 3,
  end_month: 4,
  position: 1,
  parent_id: null,
  level: 'MACRO',
  start_date: null,
  end_date: null,
  is_milestone: false,
  responsible_id: null,
};

describe('T-FE-1A-01: aplicarArraste', () => {
  it('ordena os meses quando o arraste vai da direita para a esquerda', () => {
    expect(aplicarArraste(atividade, 7, 2, 12)).toMatchObject({ start_month: 2, end_month: 7 });
  });

  it('limita o arraste à vigência', () => {
    expect(aplicarArraste(atividade, 0, 20, 12)).toMatchObject({ start_month: 1, end_month: 12 });
    expect(aplicarArraste(atividade, -3, -1, 6)).toMatchObject({ start_month: 1, end_month: 1 });
  });

  it('aceita o arraste de um mês só e não altera o resto da atividade', () => {
    const r = aplicarArraste(atividade, 5, 5, 12);
    expect(r).toEqual({ ...atividade, start_month: 5, end_month: 5 });
    expect(atividade.start_month).toBe(3);
  });
});

describe('mesesDaVigencia', () => {
  it('gera rótulos curtos atravessando o ano', () => {
    const meses = mesesDaVigencia('2026-11-15', '2027-02-10');
    expect(meses.map((m) => m.rotulo)).toEqual(['nov/26', 'dez/26', 'jan/27', 'fev/27']);
    expect(meses.map((m) => m.numero)).toEqual([1, 2, 3, 4]);
  });

  it('devolve lista vazia para datas ausentes ou invertidas', () => {
    expect(mesesDaVigencia('', '2027-01-01')).toEqual([]);
    expect(mesesDaVigencia('2027-01-01', '2026-01-01')).toEqual([]);
  });
});

describe('listas e diff do plano', () => {
  it('move e remove itens mantendo position sequencial', () => {
    const itens = [
      { id: 'x', position: 1 },
      { id: 'y', position: 2 },
      { id: 'z', position: 3 },
    ];
    expect(moverItem(itens, 'z', -1).map((i) => `${i.id}${i.position}`)).toEqual([
      'x1',
      'z2',
      'y3',
    ]);
    expect(moverItem(itens, 'x', -1)).toBe(itens);
    expect(removerItem(itens, 'y').map((i) => `${i.id}${i.position}`)).toEqual(['x1', 'z2']);
  });

  it('calcula só o que mudou (campos, upserts e remoções)', () => {
    const salvo = { ...emptyDraft(), title: 'A', activities: [atividade] };
    const atual = {
      ...salvo,
      title: 'B',
      activities: [],
      references: [{ id: 'r1', citation: 'X', position: 1 }],
    };
    const diff = computePlanDiff(salvo, atual);
    expect(diff.fields).toEqual({ title: 'B' });
    expect(diff.deletes.activities).toEqual(['a1']);
    expect(diff.upserts.references).toHaveLength(1);
    expect(isEmptyDiff(computePlanDiff(atual, atual))).toBe(true);
  });
});
