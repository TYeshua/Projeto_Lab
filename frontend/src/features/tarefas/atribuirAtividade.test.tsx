// Fase 2B (H3): "Atribuir atividade" escolhe entre tarefa e demanda e respeita quem pode atribuir.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components';

const rpc = vi.fn();
const inserir = vi.fn();

vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return {
    ...original,
    db: () => ({
      rpc,
      from: () => ({
        insert: (v: unknown) => {
          inserir(v);
          return {
            select: () => ({ single: async () => ({ data: { id: 't1' }, error: null }) }),
            then: (ok: (r: unknown) => unknown) => Promise.resolve({ error: null }).then(ok),
          };
        },
      }),
    }),
  };
});

vi.mock('../../shell/navegacao', () => ({
  usePapeis: () => ({ meusLabs: [{ id: 'lab1', nome: 'Lab Um', papeis: ['Coordenação'] }] }),
}));

const { AtribuirAtividade } = await import('./AtribuirAtividade');

function montar(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
  inserir.mockReset();
  rpc.mockImplementation(async (nome: string) => {
    if (nome === 'lab_assignable_people')
      return {
        data: [{ user_id: 'p1', full_name: 'Ana', role_label: 'Colaborador(a)' }],
        error: null,
      };
    if (nome === 'ensure_lab_task_board') return { data: [{ id: 'col1' }], error: null };
    return { data: 'd1', error: null };
  });
});
afterEach(cleanup);

describe('Fase 2B — H3 Atribuir atividade', () => {
  it('T-FE-2B-H3a: tarefa vai para o quadro do laboratório, sem projeto, com a responsável', async () => {
    montar(<AtribuirAtividade labId="lab1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Atribuir atividade' }));
    await screen.findByRole('option', { name: 'Ana · Colaborador(a)' });
    fireEvent.change(screen.getByLabelText('Para quem'), { target: { value: 'p1' } });
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Organizar a estante' } });
    fireEvent.click(screen.getByRole('button', { name: 'Atribuir' }));
    await waitFor(() =>
      expect(inserir).toHaveBeenCalledWith(
        expect.objectContaining({
          lab_id: 'lab1',
          project_id: null,
          plan_id: null,
          bucket_id: 'col1',
        }),
      ),
    );
    await waitFor(() => expect(inserir).toHaveBeenCalledWith({ task_id: 't1', profile_id: 'p1' }));
  });

  it('T-FE-2B-H3b: demanda usa create_lab_demand, separada da tarefa', async () => {
    montar(<AtribuirAtividade labId="lab1" pessoa={{ id: 'p1', nome: 'Ana' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Atribuir atividade' }));
    fireEvent.click(screen.getByRole('radio', { name: /Demanda/ }));
    fireEvent.change(screen.getByLabelText('Título'), {
      target: { value: 'Enviar a lista de presença' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Atribuir' }));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith(
        'create_lab_demand',
        expect.objectContaining({ p_lab: 'lab1', p_assignee_ids: ['p1'] }),
      ),
    );
    expect(inserir).not.toHaveBeenCalled();
  });

  it('T-FE-2B-H3c: quem não pode receber de você aparece com o aviso e sem o botão', async () => {
    montar(<AtribuirAtividade labId="lab1" pessoa={{ id: 'p9', nome: 'Bruno' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Atribuir atividade' }));
    expect(await screen.findByText(/não atribui atividades a Bruno/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Atribuir' })).toBeDisabled();
  });
});
