import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  logClientError,
  sanitizeErrorMessage,
  sanitizePagePath,
  shouldLogRpcError,
} from '../feedback/clientErrorLogger';
import { ErrorBoundary } from '../feedback/ErrorBoundary';
import { FeedbackDialog } from '../feedback/FeedbackDialog';
import { MAX_COMPOSE_SECONDS, useComposeTimer } from '../reports/useComposeTimer';
import { LEVEL_TABLE_HEADERS, UTF8_BOM, buildPilotCsv, levelRowsForExport } from './pilotCsv';

describe('T-FE-1C-B1: cronômetro ativo de preenchimento de relatório', () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
  });

  it('pausa com aba escondida, retoma, soma rascunho e respeita teto de 7200 s', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });

    const { result } = renderHook(() => useComposeTimer(0));

    // 45s ativo
    act(() => {
      vi.advanceTimersByTime(45_000);
    });
    expect(result.current.getElapsedSeconds()).toBe(45);

    // Esconde aba -> 120s ocultos não contam
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(120_000);
    });
    expect(result.current.getElapsedSeconds()).toBe(45);

    // Volta a ficar visível -> 30s ativos somam para 75s
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.getElapsedSeconds()).toBe(75);

    // Soma rascunho restaurado (100s -> 175s)
    act(() => {
      result.current.addDraftSeconds(100);
    });
    expect(result.current.getElapsedSeconds()).toBe(175);

    // Tempo excessivo respeita teto de 7200 s
    act(() => {
      vi.advanceTimersByTime(9_000_000);
    });
    expect(result.current.getElapsedSeconds()).toBe(MAX_COMPOSE_SECONDS);
  });
});

describe('T-FE-1C-B2: FeedbackDialog, ErrorBoundary e sanitização de log_client_error', () => {
  it('diálogo de opinião envia mensagem, exibe agradecimento e fecha no Escape', async () => {
    const sendFn = vi.fn().mockResolvedValue('fb-1');
    const onClose = vi.fn();

    render(
      <FeedbackDialog
        open
        onClose={onClose}
        page="/lab/123?token=segredo"
        labId="lab-1"
        sendFeedbackFn={sendFn}
      />,
    );

    fireEvent.click(screen.getByLabelText('Algo não funcionou'));
    fireEvent.change(screen.getByLabelText('Sua mensagem'), {
      target: { value: 'Botão de exportar não abriu no celular.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    await waitFor(() => {
      expect(screen.getByText('Obrigado! Sua mensagem foi enviada.')).toBeInTheDocument();
    });
    expect(sendFn).toHaveBeenCalledWith({
      kind: 'PROBLEMA',
      page: '/lab/123?token=segredo',
      message: 'Botão de exportar não abriu no celular.',
      labId: 'lab-1',
    });

    // Fase 1D: o diálogo nativo prende o foco, então o Esc chega pelo próprio diálogo.
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('ErrorBoundary captura erro, registra sanitizado e abre diálogo pré-preenchido', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const logFn = vi.fn().mockResolvedValue(true);
    const sendFn = vi.fn().mockResolvedValue('fb-2');

    function Bomba(): never {
      throw new Error('Falha inesperada ao renderizar gráfico');
    }

    render(
      <ErrorBoundary logErrorFn={logFn} sendFeedbackFn={sendFn}>
        <Bomba />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Algo deu errado nesta tela.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
    expect(logFn).toHaveBeenCalledWith(
      'Falha inesperada ao renderizar gráfico',
      expect.objectContaining({ page: expect.any(String) }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Contar o que aconteceu' }));
    const radioProblema = screen.getByLabelText('Algo não funcionou') as HTMLInputElement;
    expect(radioProblema.checked).toBe(true);
    const textarea = screen.getByLabelText('Sua mensagem') as HTMLTextAreaElement;
    // Fase 1D: o texto técnico do erro não vai para o campo; ele já foi registrado no log.
    expect(textarea.value).not.toContain('Falha inesperada ao renderizar gráfico');
    expect(textarea.value).toContain('Algo deu errado na tela');

    consoleSpy.mockRestore();
  });

  it('logClientError nunca envia query string nem conteúdo de formulário e ignora validações em português', async () => {
    const rpcCaller = vi.fn().mockResolvedValue({});
    await logClientError('Error calling /api?did_text=segredo Bearer eyJhbGciOiJIUzI1NiJ9.a.b', {
      page: '/planos/123/relatorios?secret=abc&draft=conteudo',
      rpcCaller,
    });

    expect(rpcCaller).toHaveBeenCalledTimes(1);
    const arg = rpcCaller.mock.calls[0]?.[0] as { p_page: string; p_message: string };
    expect(arg.p_page).toBe('/planos/123/relatorios');
    expect(arg.p_page).not.toContain('secret=');
    expect(arg.p_message).not.toContain('did_text=');
    expect(arg.p_message).not.toContain('eyJhbGci');

    expect(sanitizePagePath('https://app.lab/perfil?a=1#secao')).toBe('/perfil');
    expect(sanitizeErrorMessage('Falha?token=123')).toBe('Falha');
    expect(shouldLogRpcError({ code: 'P0001', message: 'Prazo ainda não começou.' })).toBe(false);
    expect(shouldLogRpcError({ code: '42501', message: 'Sem permissão.' })).toBe(false);
    expect(shouldLogRpcError({ code: '500', message: 'Internal Server Error' })).toBe(true);
  });
});

describe('T-FE-1C-B3: exportação CSV do piloto com BOM UTF-8, ; e acentos', () => {
  it('gera CSV com BOM UTF-8, separador ponto e vírgula e acentos preservados', () => {
    const rows = levelRowsForExport([
      {
        nivel: 'IC',
        esperados: 10,
        no_prazo: 9,
        entregues_no_prazo_pct: 90.0,
        tempo_preenchimento_mediana_s: 125.5,
        tempo_preenchimento_n: 9,
        tempo_revisao_mediana_h: 18.2,
        pendentes_72h: 0,
        planos_criados: 4,
        planos_parados_7d: 1,
      },
      {
        nivel: 'POSDOC',
        esperados: 2,
        no_prazo: 2,
        entregues_no_prazo_pct: 100.0,
        tempo_preenchimento_mediana_s: null,
        tempo_preenchimento_n: 0,
        tempo_revisao_mediana_h: null,
        pendentes_72h: 0,
        planos_criados: 1,
        planos_parados_7d: 0,
      },
    ]);

    const csv = buildPilotCsv(LEVEL_TABLE_HEADERS, rows);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toContain('Nível;Esperados;No prazo;Entregues no prazo (%)');
    expect(lines[1]).toContain('Iniciação científica;10;9;90%;125,5;18,2;0;4;1');
    expect(lines[2]).toContain('Pós-doutorado;2;2;100%;—;—;0;1;0');

    // Escapa ponto e vírgula e aspas duplas corretamente
    const especial = buildPilotCsv(['Nome', 'Nota'], [['João; "Ana"', '10']]);
    expect(especial).toBe(`${UTF8_BOM}Nome;Nota\r\n"João; ""Ana""";10`);
  });
});
