import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ErroDoApp } from '../lib/db';
import type { PlanStatus, ReportStatus } from '../types/domain';
import type { SituacaoPrazo } from '../features/reports/reportUtils';
import { PodeVerDetalhesTecnicos } from './contextos';
import { Dialog, Sheet } from './Dialog';
import { ErrorState } from './ErrorState';
import { ErrorSummary } from './ErrorSummary';
import { GradeDePrazos } from './GradeDePrazos';
import { montarGrade, resumoDaGrade, type PrazoGrade } from './logicaDaGrade';
import { Menu } from './Menu';
import { ESTILO, STATUS_PLANO, STATUS_PRAZO, STATUS_RELATORIO } from './status';
import { StatusTag } from './StatusTag';
import { TextField } from './TextField';

afterEach(cleanup);

// ---------------------------------------------------------------------------- T-UI-03

describe('T-UI-03 · StatusTag', () => {
  const planos: PlanStatus[] = [
    'DRAFT',
    'SUBMITTED',
    'NEEDS_REVISION',
    'APPROVED',
    'COMPLETED',
    'SUSPENDED',
    'CANCELLED',
  ];
  const prazos: SituacaoPrazo[] = [
    'futuro',
    'aberto',
    'atrasado',
    'enviado',
    'ajuste',
    'desvio',
    'validado',
  ];
  const relatorios: ReportStatus[] = ['SUBMITTED', 'VALIDATED', 'NEEDS_ADJUSTMENT', 'SCOPE_ALERT'];

  it('cobre todos os status de plano, prazo e relatório com ícone e texto', () => {
    expect(Object.keys(STATUS_PLANO).sort()).toEqual([...planos].sort());
    expect(Object.keys(STATUS_PRAZO).sort()).toEqual([...prazos].sort());
    expect(Object.keys(STATUS_RELATORIO).sort()).toEqual([...relatorios].sort());

    const casos = [
      ...planos.map((p) => <StatusTag key={`p${p}`} plano={p} />),
      ...prazos.map((p) => <StatusTag key={`s${p}`} prazo={p} />),
      ...relatorios.map((r) => <StatusTag key={`r${r}`} relatorio={r} />),
    ];
    for (const caso of casos) {
      const { container, unmount } = render(caso);
      const selo = container.firstElementChild as HTMLElement;
      expect(selo.textContent?.trim().length).toBeGreaterThan(2);
      const svg = selo.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      unmount();
    }
  });

  it('nenhum status usa o pêssego sólido (só o fundo claro da vez)', () => {
    for (const estilo of Object.values(ESTILO)) {
      expect(estilo.selo).not.toMatch(/\bbg-pessego\b(?!-)/);
      expect(estilo.selo).not.toMatch(/text-pessego/);
    }
  });
});

// ---------------------------------------------------------------------------- T-UI-04

const HOJE = '2026-12-02';
function prazo(i: number, inicio: string, status: ReportStatus | null): PrazoGrade {
  const d = new Date(`${inicio}T12:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const fim = new Date(d.getTime() + 6 * 86_400_000);
  const venc = new Date(d.getTime() + 4 * 86_400_000);
  return {
    slot_id: `s${i}`,
    period_start: iso(d),
    period_end: iso(fim),
    due_date: iso(venc),
    report_status: status,
  };
}
// 2 validados, 1 aguardando, 1 atrasado, a vez (semana de 30/11) e 2 futuros.
const PRAZOS: PrazoGrade[] = [
  prazo(1, '2026-10-26', 'VALIDATED'),
  prazo(2, '2026-11-02', 'VALIDATED'),
  prazo(3, '2026-11-09', 'SUBMITTED'),
  prazo(4, '2026-11-16', null),
  prazo(5, '2026-11-30', null),
  prazo(6, '2026-12-07', null),
  prazo(7, '2026-12-14', null),
];

function renderGrade() {
  return render(
    <MemoryRouter>
      <GradeDePrazos prazos={PRAZOS} hoje={HOJE} linkPara={(p) => `/relatorios/${p.slot_id}`} />
    </MemoryRouter>,
  );
}

describe('T-UI-04 · GradeDePrazos', () => {
  it('o resumo bate com os dados', () => {
    expect(resumoDaGrade(montarGrade(PRAZOS, HOJE))).toBe(
      '2 validados · 1 aguardando · 1 atrasado · 1 em aberto · 2 futuros',
    );
    renderGrade();
    expect(
      screen.getByText('2 validados · 1 aguardando · 1 atrasado · 1 em aberto · 2 futuros'),
    ).toBeInTheDocument();
  });

  it('cada quadrado é um link com nome acessível do prazo e da situação', () => {
    renderGrade();
    const grupo = screen.getByRole('group', { name: /Grade de prazos/ });
    const links = within(grupo).getAllByRole('link');
    expect(links).toHaveLength(PRAZOS.length);
    expect(
      within(grupo).getByRole('link', { name: 'Prazo 26 de out. a 1 de nov.: validado' }),
    ).toHaveAttribute('href', '/relatorios/s1');
    expect(
      within(grupo).getByRole('link', { name: 'Prazo 16 a 22 de nov.: atrasado' }),
    ).toBeInTheDocument();
  });

  it('o quadrado da vez é único e é o único na ordem do Tab', () => {
    renderGrade();
    const vez = document.querySelectorAll('[data-situacao="vez"]');
    expect(vez).toHaveLength(1);
    const tabulaveis = screen
      .getAllByRole('link')
      .filter((l) => l.getAttribute('tabindex') === '0');
    expect(tabulaveis).toHaveLength(1);
    expect(tabulaveis[0]).toBe(vez[0]);
  });

  it('as setas movem o foco (roving tabindex)', () => {
    renderGrade();
    const vez = document.querySelector<HTMLElement>('[data-situacao="vez"]') as HTMLElement;
    vez.focus();
    fireEvent.keyDown(vez, { key: 'ArrowDown' });
    expect(document.activeElement).toHaveAccessibleName(/Prazo 7 a 13 de dez/);
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' });
    expect(document.activeElement).toHaveAccessibleName(/Prazo 26 de out/);
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });
    expect(document.activeElement).toHaveAccessibleName(/Prazo 2 a 8 de nov/);
    expect(document.activeElement).toHaveAttribute('tabindex', '0');
  });

  it('a versão decorativa fica fora da árvore de acessibilidade', () => {
    const { container } = render(
      <GradeDePrazos prazos={PRAZOS} hoje={HOJE} variante="decorativa" />,
    );
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------- T-UI-05

function DialogoDeTeste({ folha = false }: { folha?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const Comp = folha ? Sheet : Dialog;
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        Abrir
      </button>
      <Comp
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Adicionar projeto"
        rodape={<button type="button">Salvar projeto</button>}
      >
        <label htmlFor="codigo">Código</label>
        <input id="codigo" />
      </Comp>
    </>
  );
}

describe('T-UI-05 · Dialog, Sheet, Menu e ErrorSummary', () => {
  for (const folha of [false, true]) {
    it(`${folha ? 'Sheet' : 'Dialog'}: título ligado, foco preso, Esc fecha e devolve o foco`, async () => {
      const user = userEvent.setup();
      render(<DialogoDeTeste folha={folha} />);
      const abrir = screen.getByRole('button', { name: 'Abrir' });
      await user.click(abrir);
      const dialogo = screen.getByRole('dialog', { name: 'Adicionar projeto' });
      expect(dialogo).toBeInTheDocument();
      // Primeiro focável que não é o "Fechar".
      expect(document.activeElement).toBe(screen.getByLabelText('Código'));
      await user.tab();
      expect(document.activeElement).toHaveAccessibleName('Salvar projeto');
      await user.tab();
      expect(document.activeElement).toHaveAccessibleName('Fechar');
      await user.tab();
      expect(dialogo.contains(document.activeElement)).toBe(true);
      await user.keyboard('{Escape}');
      expect(screen.queryByLabelText('Código')).toBeNull();
      expect(document.activeElement).toBe(abrir);
    });
  }

  it('Menu: setas percorrem, Esc fecha e devolve o foco ao botão', async () => {
    const user = userEvent.setup();
    const escolhidos: string[] = [];
    render(
      <MemoryRouter>
        <Menu
          rotulo="Menu da conta"
          conteudoDoBotao="Conta"
          itens={[
            { rotulo: 'Meu perfil', aoEscolher: () => escolhidos.push('perfil') },
            {
              tipo: 'radio',
              rotulo: 'Escuro',
              marcado: false,
              aoEscolher: () => escolhidos.push('escuro'),
            },
            { rotulo: 'Sair', aoEscolher: () => escolhidos.push('sair') },
          ]}
        />
      </MemoryRouter>,
    );
    const botao = screen.getByRole('button', { name: 'Menu da conta' });
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    botao.focus();
    await user.keyboard('{Enter}');
    await act(() => new Promise((r) => requestAnimationFrame(() => r(null))));
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toHaveAccessibleName('Meu perfil');
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveAttribute('role', 'menuitemradio');
    await user.keyboard('{End}');
    expect(document.activeElement).toHaveAccessibleName('Sair');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(botao);
    expect(escolhidos).toEqual([]);
  });

  it('ErrorSummary recebe o foco e leva ao campo', async () => {
    const user = userEvent.setup();
    render(
      <form>
        <ErrorSummary
          erros={[{ campoId: 'o-que-fiz', mensagem: 'Conte o que você fez no período.' }]}
        />
        <TextField id="o-que-fiz" label="O que fiz" error="Conte o que você fez no período." />
      </form>,
    );
    const resumo = screen.getAllByRole('alert')[0] as HTMLElement;
    expect(document.activeElement).toBe(resumo);
    await user.click(screen.getByRole('link', { name: 'Conte o que você fez no período.' }));
    expect(document.activeElement).toBe(screen.getByLabelText('O que fiz'));
    expect(screen.getByLabelText('O que fiz')).toHaveAttribute('aria-invalid', 'true');
  });
});

// ---------------------------------------------------------------------------- T-UI-07

describe('T-UI-07 · ErrorState', () => {
  const tecnico = new TypeError('Failed to fetch dynamically imported module: /assets/x.js');

  it('não mostra a mensagem técnica para quem não é administrador', () => {
    render(<ErrorState titulo="Não foi possível carregar a fila." erro={tecnico} />);
    expect(screen.getByText('Não foi possível carregar a fila.')).toBeInTheDocument();
    expect(screen.getByText('Verifique a conexão e tente de novo.')).toBeInTheDocument();
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
    expect(screen.queryByText('Detalhes técnicos')).toBeNull();
  });

  it('mostra a mensagem em português que vem do banco', () => {
    const doBanco = new ErroDoApp('Só a coordenação pode gerar convites.', { paraUsuario: true });
    render(<ErrorState titulo="Não foi possível gerar o convite." erro={doBanco} />);
    expect(screen.getByText('Só a coordenação pode gerar convites.')).toBeInTheDocument();
  });

  it('administrador vê "Detalhes técnicos" recolhido', () => {
    render(
      <PodeVerDetalhesTecnicos.Provider value>
        <ErrorState titulo="Não foi possível carregar a fila." erro={tecnico} />
      </PodeVerDetalhesTecnicos.Provider>,
    );
    expect(screen.getByText('Detalhes técnicos')).toBeInTheDocument();
    expect(screen.getByText(/TypeError: Failed to fetch dynamically/)).toBeInTheDocument();
  });

  it('mostra "Tentar de novo" quando há onRetry', async () => {
    const user = userEvent.setup();
    let tentativas = 0;
    const { rerender } = render(<ErrorState titulo="Falhou." erro={tecnico} />);
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    rerender(<ErrorState titulo="Falhou." erro={tecnico} onRetry={() => (tentativas += 1)} />);
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(tentativas).toBe(1);
  });
});
