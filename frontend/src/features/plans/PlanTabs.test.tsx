import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TabCronograma,
  TabDadosInstitucionais,
  TabEscopo,
  TabFundamentacao,
  TabMetodologia,
  TabReferencias,
  type TabProps,
} from './PlanTabs';
import { emptyDraft, type PlanDraft } from './planTypes';
import { PlanView } from './PlanView';

function Harness({ Tab, inicial }: { Tab: (p: TabProps) => React.ReactNode; inicial: PlanDraft }) {
  const [draft, setDraft] = useState(inicial);
  return (
    <>
      <Tab draft={draft} onChange={setDraft} projectLabel="PRO-1 · Projeto" />
      <output data-testid="json">{JSON.stringify(draft)}</output>
    </>
  );
}

const lido = () => JSON.parse(screen.getByTestId('json').textContent ?? '{}') as PlanDraft;

describe('abas do editor (fumaça)', () => {
  afterEach(cleanup);

  it('aba 1 grava datas e campos institucionais', () => {
    render(<Harness Tab={TabDadosInstitucionais} inicial={emptyDraft()} />);
    fireEvent.change(screen.getByLabelText('Início da vigência'), {
      target: { value: '2026-09-01' },
    });
    fireEvent.change(screen.getByLabelText('Edital'), { target: { value: 'Edital 15/2026' } });
    expect(lido()).toMatchObject({ start_date: '2026-09-01', call_notice: 'Edital 15/2026' });
  });

  it('aba 3 adiciona, move e remove objetivos sem misturar os tipos', () => {
    render(<Harness Tab={TabEscopo} inicial={emptyDraft()} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar objetivo' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar objetivo' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar resultado' }));
    fireEvent.change(screen.getByLabelText('Objetivo 1'), { target: { value: 'Primeiro' } });
    fireEvent.change(screen.getByLabelText('Objetivo 2'), { target: { value: 'Segundo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Descer objetivo 1' }));
    const especificos = lido().objectives.filter((o) => o.type === 'SPECIFIC_OBJECTIVE');
    expect(especificos.map((o) => o.description)).toEqual(['Segundo', 'Primeiro']);
    expect(lido().objectives.filter((o) => o.type === 'EXPECTED_RESULT')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remover resultado 1' }));
    expect(lido().objectives.map((o) => o.position)).toEqual([1, 2]);
  });

  it('aba 4 liga a etapa a um objetivo específico', () => {
    const inicial = {
      ...emptyDraft(),
      objectives: [
        { id: 'o1', type: 'SPECIFIC_OBJECTIVE' as const, description: 'Revisar', position: 1 },
      ],
    };
    render(<Harness Tab={TabMetodologia} inicial={inicial} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar etapa' }));
    fireEvent.change(screen.getByLabelText('Objetivo específico atendido'), {
      target: { value: 'o1' },
    });
    expect(lido().steps[0]?.objective_id).toBe('o1');
  });

  it('aba 5 mostra a grade de meses e ajusta início e fim pelos campos', () => {
    const inicial = { ...emptyDraft(), start_date: '2026-09-01', end_date: '2027-08-31' };
    render(<Harness Tab={TabCronograma} inicial={inicial} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar atividade' }));
    expect(screen.getByTestId('grade-cronograma').textContent).toContain('set/26');
    fireEvent.change(screen.getByLabelText('Mês de fim'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Mês de início'), { target: { value: '8' } });
    expect(lido().activities[0]).toMatchObject({ start_month: 8, end_month: 8 });
  });

  it('abas 2 e 6 e a visualização renderizam', () => {
    render(<Harness Tab={TabFundamentacao} inicial={emptyDraft()} />);
    fireEvent.change(screen.getByLabelText('Título do plano'), {
      target: { value: 'Título de teste' },
    });
    expect(lido().title).toBe('Título de teste');
    cleanup();
    render(<Harness Tab={TabReferencias} inicial={emptyDraft()} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar referência' }));
    expect(screen.getByLabelText('Referência 1')).toBeTruthy();
    cleanup();
    render(<PlanView draft={{ ...emptyDraft(), title: 'Plano visto' }} projectLabel="PRO-1" />);
    expect(screen.getByText('Plano visto')).toBeTruthy();
  });
});
