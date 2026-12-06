import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DadosDoRelatorioGeral } from '../../lib/relatorioGeral';

const rpc = vi.fn();
vi.mock('../../lib/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/db')>();
  return { ...original, db: () => ({ rpc }) };
});
const call = vi.fn();
vi.mock('../../lib/engineClient', () => ({ engineClient: { call } }));

const { RelatorioGeralPage } = await import('./RelatorioGeralPage');

function dados(valor: number | null): DadosDoRelatorioGeral {
  return {
    gerado_em: '2026-10-05T12:00:00Z',
    ate: '2026-10-05',
    fuso: 'America/Belem',
    plano: {
      id: 'p1',
      title: 'Modelo hidráulico de perfuração',
      status: 'APPROVED',
      start_date: '2026-09-01',
      end_date: '2027-08-31',
      general_objective: 'Calibrar o modelo com dados de campo.',
      grant_modality: 'IC_PIBIC',
      report_frequency: 'WEEKLY',
      versao_atual: 2,
      projeto: { code: 'PERF', title: 'Perfuração', lab: 'LASP' },
      pesquisador: { full_name: 'Ana Souza', academic_level: 'IC' },
    },
    orientadores: ['Marina Lopes'],
    contagem: { prazos_vencidos: 4, validados: 1, pendentes: 1, em_ajuste: 1, sem_envio: 1 },
    atividades: [
      {
        id: 'a1',
        parent_id: null,
        title: 'Revisão da literatura',
        level: 'MACRO',
        start_month: 1,
        end_month: 1,
        start_date: '2026-09-01',
        end_date: '2026-09-30',
        is_milestone: false,
        position: 0,
        progresso_validado: 40,
      },
    ],
    bolsa: {
      agency: 'CNPQ',
      agency_detail: null,
      modality: 'IC_PIBIC',
      start_date: '2026-09-01',
      end_date: '2027-08-31',
      status: 'ATIVA',
      monthly_amount_cents: valor,
    },
    silencio_dias: 7,
    pct_fora: 0,
    relatorios: [
      {
        id: 'r1',
        period_start: '2026-09-07',
        period_end: '2026-09-13',
        submitted_at: '2026-09-12T21:00:00Z',
        did_text: 'Li os artigos centrais.',
        blocked_text: null,
        next_text: 'Montar a tabela de casos.',
        versao: 1,
        atividades: [{ title: 'Revisão da literatura', fora_do_plano: false, progresso: 40 }],
        evidencias: [
          {
            type: 'EXTERNAL_LINK',
            storage_path: null,
            url: 'https://exemplo.example/a',
            caption: 'Artigo',
          },
        ],
        revisoes: [
          {
            action: 'VALIDATE',
            comment: 'Boa leitura.',
            created_at: '2026-09-14T13:00:00Z',
            reviewer: 'Marina Lopes',
          },
        ],
      },
    ],
  };
}

function abrir(entrada = '/planos/p1/relatorio-geral') {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[entrada]}>
        <Routes>
          <Route path="/planos/:id/relatorio-geral" element={<RelatorioGeralPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('T-UI-2A-D · página do relatório geral', () => {
  afterEach(cleanup);
  beforeEach(() => {
    rpc.mockReset();
    call.mockReset();
  });

  it('monta folha de resumo e linha do tempo, com o planejado × realizado do motor', async () => {
    rpc.mockResolvedValue({ data: dados(null), error: null });
    call.mockResolvedValue({ mes: 2, planejado: 50, realizado: 40, gap: -10, semaforo: 'ATENCAO' });
    abrir('/planos/p1/relatorio-geral?ate=2026-10-05');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Modelo hidráulico de perfuração' }),
    ).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('plan_general_report', { p_plan: 'p1', p_ate: '2026-10-05' });
    expect(await screen.findByText('−10,0 p.p.')).toBeInTheDocument();
    expect(screen.getByText('Atenção')).toBeInTheDocument();
    // O motor recebe a hierarquia (id e parent_id) e o silêncio do banco.
    expect(call).toHaveBeenCalledWith(
      'status_pesquisador',
      expect.objectContaining({
        inicio: '2026-09-01',
        hoje: '2026-10-05',
        silencio: 7,
        atividades: [expect.objectContaining({ id: 'a1', parent_id: null })],
      }),
    );

    const linha = screen.getByRole('article', { name: /07\/09\/2026 a 13\/09\/2026/ });
    expect(within(linha).getByText(/plano na versão/)).toHaveTextContent('plano na versão 1');
    expect(within(linha).getByText(/Boa leitura/)).toBeInTheDocument();
    expect(
      within(linha).getByRole('link', { name: 'https://exemplo.example/a' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Imprimir ou salvar PDF/ })).toBeEnabled();
  });

  it('sem valor da bolsa (quem não é coordenação), a folha não mostra valor', async () => {
    rpc.mockResolvedValue({ data: dados(null), error: null });
    call.mockResolvedValue({ mes: 2, planejado: 50, realizado: 40, gap: -10, semaforo: 'ATENCAO' });
    abrir();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/por mês/)).not.toBeInTheDocument();
  });

  it('a coordenação vê o valor mensal da bolsa', async () => {
    rpc.mockResolvedValue({ data: dados(70000), error: null });
    call.mockResolvedValue({ mes: 2, planejado: 50, realizado: 40, gap: -10, semaforo: 'ATENCAO' });
    abrir();
    expect(await screen.findByText(/por mês/)).toBeInTheDocument();
  });

  it('se o motor falha, o relatório sai assim mesmo e diz o que faltou', async () => {
    rpc.mockResolvedValue({ data: dados(null), error: null });
    call.mockResolvedValue({ erro: { tipo: 'ValueError', mensagem: 'falhou' } });
    abrir();
    expect(
      await screen.findByText(/Não foi possível calcular planejado e realizado agora/),
    ).toBeInTheDocument();
    expect(screen.getByText('Li os artigos centrais.')).toBeInTheDocument();
  });

  it('erro do banco (sem acesso) vira mensagem, sem relatório', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Você não pode ver este plano.' },
    });
    abrir();
    expect(
      await screen.findByText('Não foi possível montar o relatório geral.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Imprimir ou salvar PDF/ })).toBeDisabled();
  });
});
