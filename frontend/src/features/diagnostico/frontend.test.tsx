import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { syncEngine } from '../../../scripts/sync-engine.mjs';
import { EngineClient, type WorkerLike } from '../../lib/engineClient';
import { resolveSupabaseConfig } from '../../lib/supabase';
import type { WorkerRequestMessage, WorkerResponseMessage } from '../../types/engine';
import { dispatchWorkerRequest, type EngineWorkerRuntime } from '../../workers/pyodide.worker';
import { DiagnosticoPage } from './DiagnosticoPage';

class SimulatedWorker implements WorkerLike {
  public readonly received: WorkerRequestMessage[] = [];
  private readonly messageListeners = new Set<
    (event: MessageEvent<WorkerResponseMessage>) => void
  >();
  private readonly errorListeners = new Set<(event: ErrorEvent) => void>();

  postMessage(message: WorkerRequestMessage): void {
    this.received.push(message);
  }

  addEventListener(
    type: 'message' | 'error',
    listener:
      ((event: MessageEvent<WorkerResponseMessage>) => void) | ((event: ErrorEvent) => void),
  ): void {
    if (type === 'message') {
      this.messageListeners.add(listener as (event: MessageEvent<WorkerResponseMessage>) => void);
    } else {
      this.errorListeners.add(listener as (event: ErrorEvent) => void);
    }
  }

  emitResponse(response: WorkerResponseMessage): void {
    const event = { data: response } as MessageEvent<WorkerResponseMessage>;
    for (const listener of this.messageListeners) {
      listener(event);
    }
  }

  terminate(): void {
    this.messageListeners.clear();
    this.errorListeners.clear();
  }
}

describe('Fase 0 — Testes de unidade do Frontend (T-FE-01 a T-FE-04)', () => {
  it('T-FE-01: EngineClient resolve a resposta certa pelo id, rejeita ok:false e rejeita por timeout', async () => {
    const worker = new SimulatedWorker();
    const client = new EngineClient(() => worker);

    expect(client.status).toBe('idle');

    // Duas chamadas concorrentes respondidas fora de ordem para validar correlação por id
    const pVersao = client.call('versao');
    const pDiag = client.call('exemplo_diagnostico');

    expect(client.status).toBe('loading');
    expect(worker.received).toHaveLength(2);
    const idFirst = worker.received[0]?.id ?? '';
    const idSecond = worker.received[1]?.id ?? '';
    expect(idFirst).not.toBe(idSecond);

    worker.emitResponse({
      id: idSecond,
      ok: true,
      loadTimeMs: 420,
      result: {
        mes: 4,
        planejado: 33.3,
        realizado: 10.0,
        gap: -23.3,
        semaforo: 'ATENCAO',
      },
    });

    worker.emitResponse({
      id: idFirst,
      ok: true,
      result: { engine: '0.1.0', python: '3.12.7' },
    });

    await expect(pDiag).resolves.toEqual({
      mes: 4,
      planejado: 33.3,
      realizado: 10.0,
      gap: -23.3,
      semaforo: 'ATENCAO',
    });
    await expect(pVersao).resolves.toEqual({ engine: '0.1.0', python: '3.12.7' });
    expect(client.status).toBe('ready');
    expect(client.loadTimeMs).toBe(420);

    // Rejeição quando ok: false
    const pFalha = client.call('versao');
    const idFalha = worker.received[2]?.id ?? '';
    worker.emitResponse({
      id: idFalha,
      ok: false,
      error: 'Falha simulada no worker',
    });
    await expect(pFalha).rejects.toThrow('Falha simulada no worker');

    // Rejeição quando estoura o timeout
    vi.useFakeTimers();
    try {
      const pTimeout = client.call('versao', undefined, 50);
      const rejectionAssertion = expect(pTimeout).rejects.toThrow(/Tempo limite excedido/);
      await vi.advanceTimersByTimeAsync(60);
      await rejectionAssertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it('T-FE-02: dispatchWorkerRequest recusa qualquer função fora da lista branca sem acionar o runtime', async () => {
    let runtimeAcionado = false;
    const fakeRuntime = async (): Promise<EngineWorkerRuntime> => {
      runtimeAcionado = true;
      return {
        loadTimeMs: 10,
        invokeJson: () => ({}),
      };
    };

    const respostaProibida = await dispatchWorkerRequest(
      { id: 'req-99', fn: '__import__' },
      fakeRuntime,
    );

    expect(respostaProibida).toEqual({
      id: 'req-99',
      ok: false,
      error: 'Função recusada fora da lista branca: "__import__".',
    });
    expect(runtimeAcionado).toBe(false);

    const respostaPermitida = await dispatchWorkerRequest(
      { id: 'req-100', fn: 'versao' },
      async () => ({
        loadTimeMs: 15,
        invokeJson: () => ({ engine: '0.1.0', python: '3.12.7' }),
      }),
    );

    expect(respostaPermitida).toEqual({
      id: 'req-100',
      ok: true,
      loadTimeMs: 15,
      result: { engine: '0.1.0', python: '3.12.7' },
    });
  });

  it('T-FE-03: sync-engine gera manifest.json com todos os módulos .py e hashes SHA-256 exatos', () => {
    const tempOutput = mkdtempSync(join(tmpdir(), 'lab-manager-sync-'));
    const realEngineDir = resolve(process.cwd(), '..', 'engine', 'engine');

    try {
      const manifest = syncEngine({
        engineDir: realEngineDir,
        outputDir: tempOutput,
      });

      expect(manifest.version).toBe('0.2.0');
      const nomesArquivos = manifest.files.map((item) => item.path);
      expect(nomesArquivos).toEqual([
        '__init__.py',
        'aderencia.py',
        'api.py',
        'piloto.py',
        'prazos.py',
        'validacao.py',
      ]);

      const manifestFromDisk = JSON.parse(
        readFileSync(join(tempOutput, 'manifest.json'), 'utf8'),
      ) as typeof manifest;
      expect(manifestFromDisk).toEqual(manifest);

      for (const entry of manifest.files) {
        const copiedContent = readFileSync(join(tempOutput, entry.path));
        const expectedHash = createHash('sha256').update(copiedContent).digest('hex');
        expect(entry.sha256).toBe(expectedHash);
      }
    } finally {
      rmSync(tempOutput, { recursive: true, force: true });
    }
  });

  it('T-FE-04: DiagnosticoPage exibe aviso claro quando faltam as variáveis do Supabase', async () => {
    const worker = new SimulatedWorker();
    const fakeEngine = new EngineClient(() => worker);
    const missingConfig = resolveSupabaseConfig({
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    });

    render(
      <MemoryRouter initialEntries={['/diagnostico']}>
        <DiagnosticoPage
          supabaseClient={null}
          connectionConfig={missingConfig}
          engine={fakeEngine}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Configuração pendente do Supabase')).toBeInTheDocument();
    expect(screen.getByText(/VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY/)).toBeInTheDocument();

    // Conclui a chamada inicial de versao() para evitar pendências no teste
    const initialReq = worker.received[0];
    if (initialReq) {
      worker.emitResponse({
        id: initialReq.id,
        ok: true,
        loadTimeMs: 25,
        result: { engine: '0.1.0', python: '3.12.7' },
      });
    }

    expect(await screen.findByText('Pronto')).toBeInTheDocument();
  });
});
