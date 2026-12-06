import { fireEvent, render, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { ActivityDraft, DependencyDraft } from '../planTypes';
import { GanttCronograma } from './GanttCronograma';

const atividade = (id: string, extra: Partial<ActivityDraft> = {}): ActivityDraft => ({
  id,
  step_id: null,
  title: `Atividade ${id}`,
  category: 'METHODOLOGY',
  start_month: 1,
  end_month: 2,
  position: 1,
  parent_id: null,
  level: 'MACRO',
  start_date: '2026-09-01',
  end_date: '2026-10-31',
  is_milestone: false,
  responsible_id: null,
  ...extra,
});

function Editavel({ inicial }: { inicial: ActivityDraft[] }) {
  const [lista, setLista] = useState(inicial);
  const [deps, setDeps] = useState<DependencyDraft[]>([]);
  return (
    <>
      <GanttCronograma
        atividades={lista}
        dependencias={deps}
        inicioVigencia="2026-09-01"
        fimVigencia="2027-08-31"
        hoje="2026-12-06"
        onChange={(a, d) => {
          setLista(a);
          setDeps(d);
        }}
      />
      <output data-testid="estado">
        {JSON.stringify(lista.map((a) => [a.id, a.start_date, a.end_date, a.parent_id]))}
      </output>
    </>
  );
}

describe('T-FE-2A-B8: Gantt', () => {
  it('move pelas setas e muda o fim com Shift+setas', () => {
    const { container } = render(<Editavel inicial={[atividade('a')]} />);
    const tela = within(container);
    const barra = tela.getByRole('button', { name: /Atividade a, Macro: 1 set\. a 31 out\./ });
    fireEvent.keyDown(barra, { key: 'ArrowRight' });
    expect(tela.getByTestId('estado').textContent).toContain('"a","2026-09-08","2026-11-07"');
    fireEvent.keyDown(tela.getByRole('button', { name: /Atividade a, Macro/ }), {
      key: 'ArrowLeft',
      shiftKey: true,
    });
    expect(tela.getByTestId('estado').textContent).toContain('"a","2026-09-08","2026-10-31"');
  });

  it('coloca a atividade dentro da de cima e o pai cobre a filha', () => {
    const { container } = render(
      <Editavel
        inicial={[
          atividade('p', { end_date: '2026-09-30' }),
          atividade('f', { position: 2, start_date: '2026-10-01', end_date: '2026-10-20' }),
        ]}
      />,
    );
    const tela = within(container);
    fireEvent.click(tela.getByRole('button', { name: 'Atividade f' }));
    fireEvent.click(
      tela.getByRole('button', { name: 'Colocar "Atividade f" dentro da atividade de cima' }),
    );
    const estado = tela.getByTestId('estado').textContent ?? '';
    expect(estado).toContain('"f","2026-10-01","2026-10-20","p"');
    expect(estado).toContain('"p","2026-09-01","2026-10-20",null');
    expect(tela.getByText('Etapa')).toBeTruthy();
  });

  it('só leitura: sem ferramentas de edição; marco aparece como losango', () => {
    const { container } = render(
      <GanttCronograma
        atividades={[atividade('m', { is_milestone: true, end_date: '2026-09-01' })]}
        dependencias={[]}
        inicioVigencia="2026-09-01"
        fimVigencia="2027-08-31"
        hoje="2026-12-06"
        avanco={new Map([['m', 40]])}
      />,
    );
    const tela = within(container);
    expect(tela.queryByRole('button', { name: 'Adicionar atividade' })).toBeNull();
    expect(tela.getByRole('button', { name: /marco em 1 set\., avanço 40%/ })).toBeTruthy();
  });
});
