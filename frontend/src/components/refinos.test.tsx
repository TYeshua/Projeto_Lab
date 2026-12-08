// Refinos visuais: o comportamento por trás dos efeitos (o desenho em si fica para as telas).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CampoDeCodigo } from './CampoDeCodigo';
import { useToast } from './contextos';
import { dica } from './dica';
import { MarcaDeConclusao } from './MarcaDeConclusao';
import { StatusTag } from './StatusTag';
import { Sumario } from './Sumario';
import { DURACAO_TOAST_MS, ToastProvider } from './Toast';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Campo de código (2FA)', () => {
  it('fica só com os números e avisa quando a última casa é preenchida', async () => {
    const completo = vi.fn();
    render(
      <CampoDeCodigo id="c" name="codigo" label="Código do aplicativo" onCompleto={completo} />,
    );
    const campo = screen.getByLabelText<HTMLInputElement>('Código do aplicativo');
    fireEvent.change(campo, { target: { value: '12a 3' } });
    expect(campo.value).toBe('123');
    expect(completo).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: '123 456' } });
    expect(campo.value).toBe('123456');
    await vi.waitFor(() => expect(completo).toHaveBeenCalledWith('123456'));
    expect(campo).toHaveAttribute('autocomplete', 'one-time-code');
    expect(campo).toHaveAttribute('inputmode', 'numeric');
  });

  it('esvazia depois de um código recusado, pronto para a nova tentativa', () => {
    vi.useFakeTimers();
    const { rerender } = render(<CampoDeCodigo id="c" name="codigo" label="Código" recusas={0} />);
    const campo = screen.getByLabelText<HTMLInputElement>('Código');
    fireEvent.change(campo, { target: { value: '654321' } });
    rerender(<CampoDeCodigo id="c" name="codigo" label="Código" recusas={1} />);
    expect(campo.value).toBe('654321');
    act(() => vi.advanceTimersByTime(1000));
    expect(campo.value).toBe('');
  });
});

describe('Aviso flutuante', () => {
  function Botao() {
    const toast = useToast();
    return (
      <button type="button" onClick={() => toast.mostrar('Link copiado.')}>
        avisar
      </button>
    );
  }

  it('aparece, para o tempo com o mouse em cima e sai sozinho depois', async () => {
    // Relógio falso desde o começo (o tempo restante é medido com performance.now()).
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <ToastProvider>
        <Botao />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'avisar' }));
    const aviso = await screen.findByText('Link copiado.');
    const cartao = aviso.closest('[role="status"]')!;
    fireEvent.pointerEnter(cartao, { pointerType: 'mouse' });
    act(() => vi.advanceTimersByTime(DURACAO_TOAST_MS + 500));
    expect(screen.getByText('Link copiado.')).toBeInTheDocument();
    fireEvent.pointerLeave(cartao, { pointerType: 'mouse' });
    act(() => vi.advanceTimersByTime(DURACAO_TOAST_MS + 500));
    expect(screen.queryByText('Link copiado.')).toBeNull();
  });

  it('fecha pelo botão e pelo Esc', async () => {
    render(
      <ToastProvider>
        <Botao />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'avisar' }));
    await screen.findByText('Link copiado.');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Fechar aviso' }), { key: 'Escape' });
    expect(screen.queryByText('Link copiado.')).toBeNull();
  });
});

describe('Marca de conclusão', () => {
  it('muda de estado no mesmo elemento (para a transição acontecer)', () => {
    const { container, rerender } = render(<MarcaDeConclusao situacao="pendente" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    rerender(<MarcaDeConclusao situacao="feito" />);
    expect(container.querySelector('svg')).toBe(svg);
    expect(svg).toHaveAttribute('data-situacao', 'feito');
  });

  it('entra no selo de status no lugar do ícone', () => {
    const { container } = render(
      <StatusTag situacao="aguardando" rotulo="Enviando ao Google Agenda…" marca="andamento" />,
    );
    expect(screen.getByText('Enviando ao Google Agenda…')).toBeInTheDocument();
    expect(container.querySelector('[data-situacao="andamento"]')).not.toBeNull();
  });
});

describe('Dica dos ícones', () => {
  it('a primeira espera; com o grupo quente a próxima abre na hora', () => {
    vi.useFakeTimers();
    render(
      <>
        <button type="button" aria-label="Agenda" {...dica('Agenda')} />
        <button type="button" aria-label="Tarefas" {...dica('Tarefas')} />
      </>,
    );
    const [agenda, tarefas] = screen.getAllByRole('button');
    fireEvent.pointerEnter(agenda!, { pointerType: 'mouse' });
    const camada = () => document.querySelector('.dica-camada');
    expect(camada()?.hasAttribute('data-aberta') ?? false).toBe(false);
    act(() => vi.advanceTimersByTime(450));
    expect(camada()).toHaveAttribute('data-aberta');
    expect(camada()).toHaveTextContent('Agenda');
    expect(camada()).toHaveAttribute('aria-hidden', 'true');
    fireEvent.pointerLeave(agenda!, { pointerType: 'mouse' });
    fireEvent.pointerEnter(tarefas!, { pointerType: 'mouse' });
    expect(camada()).toHaveTextContent('Tarefas');
    expect(camada()).toHaveAttribute('data-instantanea');
    fireEvent.keyDown(tarefas!, { key: 'Escape' });
    expect(camada()).not.toHaveAttribute('data-aberta');
  });

  it('não abre no toque', () => {
    vi.useFakeTimers();
    render(<button type="button" aria-label="Perfil" {...dica('Perfil')} />);
    document.querySelector('.dica-camada')?.removeAttribute('data-aberta');
    fireEvent.pointerEnter(screen.getByRole('button'), { pointerType: 'touch' });
    act(() => vi.advanceTimersByTime(1000));
    expect(document.querySelector('.dica-camada')?.textContent ?? '').not.toBe('Perfil');
  });
});

describe('Sumário em galhos', () => {
  it('só lista as seções que existem na página e rola até elas', () => {
    // O jsdom não tem layout: a "altura" diz quais seções existem.
    const altura = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get');
    altura.mockImplementation(function (this: HTMLElement) {
      return this.id === 'bolsas' ? 0 : 100;
    });
    const rolar = vi.fn();
    HTMLElement.prototype.scrollIntoView = rolar;
    render(
      <>
        <h2 id="relatorios">Relatórios</h2>
        <div id="bolsas" />
        <Sumario
          grupos={[
            {
              rotulo: 'Acompanhamento',
              itens: [
                { id: 'relatorios', rotulo: 'Relatórios' },
                { id: 'bolsas', rotulo: 'Bolsas' },
                { id: 'equipe', rotulo: 'Equipe' },
              ],
            },
          ]}
        />
      </>,
    );
    const nav = screen.getByRole('navigation', { name: 'Nesta página' });
    expect(nav).toHaveTextContent('Relatórios');
    expect(nav).not.toHaveTextContent('Bolsas');
    expect(nav).not.toHaveTextContent('Equipe');
    fireEvent.click(screen.getByRole('link', { name: 'Relatórios' }));
    expect(rolar).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Relatórios' }));
    expect(screen.getByRole('link', { name: 'Relatórios' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    altura.mockRestore();
  });
});
