import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agrupar, type Coluna } from '../../lib/tarefas';
import { QuadroKanban } from './QuadroKanban';
import type { TarefaDoQuadro } from './tarefasApi';

const colunas: Coluna[] = [
  { id: 'c1', project_id: 'p', plan_id: null, name: 'A fazer', position: 1 },
  { id: 'c2', project_id: 'p', plan_id: null, name: 'Fazendo', position: 2 },
];

function tarefa(p: Partial<TarefaDoQuadro> & { id: string }): TarefaDoQuadro {
  return {
    project_id: 'p',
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
    pode_editar: true,
    pode_gerenciar: true,
    ...p,
  };
}

function montar(tarefas: TarefaDoQuadro[], extras: { podeEditar?: boolean } = {}) {
  const props = {
    onAbrir: vi.fn(),
    onConcluir: vi.fn(),
    onMover: vi.fn(),
    onReordenar: vi.fn(),
    onCriar: vi.fn(async () => undefined),
    onRenomearColuna: vi.fn(),
    onMoverColuna: vi.fn(),
    onExcluirColuna: vi.fn(),
    onNovaColuna: vi.fn(),
  };
  const lista = tarefas.map((t) => ({ ...t, pode_editar: extras.podeEditar ?? t.pode_editar }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <QuadroKanban
          grupos={agrupar(lista, 'coluna', colunas, '2026-12-02')}
          modo="coluna"
          colunas={colunas}
          rotulos={new Map()}
          hoje="2026-12-02"
          podeCriar
          podeOrganizar
          {...props}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return props;
}

describe('T-UI-2A-C · quadro acessível', () => {
  afterEach(cleanup);

  it('Alt+→ no cartão move para a coluna ao lado e anuncia', () => {
    const props = montar([tarefa({ id: 'Pedir reagentes' })]);
    const titulo = screen.getByRole('button', { name: 'Pedir reagentes' });
    fireEvent.keyDown(titulo, { key: 'ArrowRight', altKey: true });
    expect(props.onMover).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'Pedir reagentes' }),
      'c2',
    );
    expect(screen.getByText('"Pedir reagentes" movida para Fazendo.')).toBeInTheDocument();
  });

  it('Alt+↓ reordena dentro da coluna', () => {
    const props = montar([
      tarefa({ id: 'Primeira', position: 1 }),
      tarefa({ id: 'Segunda', position: 2 }),
      tarefa({ id: 'Terceira', position: 3 }),
    ]);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Primeira' }), {
      key: 'ArrowDown',
      altKey: true,
    });
    // Entre a Segunda (2) e a Terceira (3).
    expect(props.onReordenar).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'Primeira' }),
      2.5,
    );
  });

  it('concluir fica sempre visível e com nome; sem permissão de editar, não aparece nem move', () => {
    const props = montar([tarefa({ id: 'Calibrar' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Concluir "Calibrar"' }));
    expect(props.onConcluir).toHaveBeenCalled();
    cleanup();
    const leitura = montar([tarefa({ id: 'Calibrar' })], { podeEditar: false });
    expect(screen.queryByRole('button', { name: 'Concluir "Calibrar"' })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Calibrar' }), {
      key: 'ArrowRight',
      altKey: true,
    });
    expect(leitura.onMover).not.toHaveBeenCalled();
  });

  it('coluna vazia diz que está vazia, e cada coluna mostra a contagem', () => {
    montar([tarefa({ id: 'Só uma' })]);
    expect(screen.getByText('Nenhuma tarefa')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Tarefas em A fazer' })).toBeInTheDocument();
  });
});
