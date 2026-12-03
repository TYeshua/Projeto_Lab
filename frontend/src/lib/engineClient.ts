import type {
  AllowedEngineFunction,
  EngineFunctionMap,
  EngineStatus,
  EtapaDoMotor,
  WorkerProgressMessage,
  WorkerRequestMessage,
  WorkerResponseMessage,
} from '../types/engine';

/** O que já chegou do motor: a etapa atual e os módulos Python baixados. */
export interface ProgressoDoMotor {
  etapa: EtapaDoMotor | null;
  arquivos: string[];
  total: number;
}

export interface WorkerLike {
  postMessage(message: WorkerRequestMessage): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerResponseMessage | WorkerProgressMessage>) => void,
  ): void;
  addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
  terminate(): void;
}

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timeoutHandle: ReturnType<typeof setTimeout>;
}

const DEFAULT_TIMEOUT_MS = 120_000;

export class EngineClient {
  private worker: WorkerLike | null = null;
  private currentStatus: EngineStatus = 'idle';
  private measuredLoadTimeMs: number | null = null;
  private lastErrorMessage: string | null = null;
  private progressoAtual: ProgressoDoMotor = { etapa: null, arquivos: [], total: 0 };
  private requestCounter = 0;
  private readonly pending = new Map<string, PendingCall>();
  private readonly listeners = new Set<() => void>();
  private readonly createWorker: () => WorkerLike;

  constructor(workerFactory?: () => WorkerLike) {
    this.createWorker =
      workerFactory ??
      (() =>
        new Worker(new URL('../workers/pyodide.worker.ts', import.meta.url), {
          type: 'module',
        }));
  }

  get status(): EngineStatus {
    return this.currentStatus;
  }

  get loadTimeMs(): number | null {
    return this.measuredLoadTimeMs;
  }

  get lastError(): string | null {
    return this.lastErrorMessage;
  }

  get progresso(): ProgressoDoMotor {
    return this.progressoAtual;
  }

  /** Começa a carregar o motor sem esperar resposta (a tela de entrada mostra o progresso). */
  preparar(): void {
    if (this.currentStatus === 'loading' || this.currentStatus === 'ready') return;
    void this.call('versao').catch(() => undefined);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(nextStatus: EngineStatus, errorMessage: string | null = null): void {
    this.currentStatus = nextStatus;
    this.lastErrorMessage = errorMessage;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private ensureWorker(): WorkerLike {
    if (this.worker) {
      return this.worker;
    }

    const created = this.createWorker();
    created.addEventListener(
      'message',
      (event: MessageEvent<WorkerResponseMessage | WorkerProgressMessage>) => {
        const dado = event.data;
        if (dado && 'tipo' in dado && dado.tipo === 'progresso') {
          const anterior = this.progressoAtual;
          this.progressoAtual = {
            etapa: dado.etapa,
            arquivos:
              dado.arquivo && !anterior.arquivos.includes(dado.arquivo)
                ? [...anterior.arquivos, dado.arquivo]
                : anterior.arquivos,
            total: dado.total ?? anterior.total,
          };
          for (const listener of this.listeners) listener();
          return;
        }
        const msg = dado as WorkerResponseMessage;
        if (!msg || typeof msg.id !== 'string') {
          return;
        }

        const entry = this.pending.get(msg.id);
        if (!entry) {
          return;
        }

        clearTimeout(entry.timeoutHandle);
        this.pending.delete(msg.id);

        if (msg.ok) {
          if (typeof msg.loadTimeMs === 'number' && this.measuredLoadTimeMs === null) {
            this.measuredLoadTimeMs = msg.loadTimeMs;
          }
          this.setStatus('ready', null);
          entry.resolve(msg.result);
        } else {
          if (this.currentStatus !== 'ready') {
            this.setStatus('error', msg.error);
          }
          entry.reject(new Error(msg.error));
        }
      },
    );

    created.addEventListener('error', (event: ErrorEvent) => {
      const reason = new Error(event.message || 'Erro inesperado no Web Worker do Pyodide.');
      this.setStatus('error', reason.message);
      for (const [id, entry] of this.pending.entries()) {
        clearTimeout(entry.timeoutHandle);
        this.pending.delete(id);
        entry.reject(reason);
      }
      this.worker?.terminate();
      this.worker = null;
    });

    this.worker = created;
    return created;
  }

  call<K extends AllowedEngineFunction>(
    fn: K,
    args?: EngineFunctionMap[K]['args'],
    timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ): Promise<EngineFunctionMap[K]['result']> {
    if (this.currentStatus === 'idle' || this.currentStatus === 'error') {
      this.setStatus('loading', null);
    }

    const worker = this.ensureWorker();
    this.requestCounter += 1;
    const id = `eng-${this.requestCounter}`;

    return new Promise<EngineFunctionMap[K]['result']>((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        this.pending.delete(id);
        const timeoutError = new Error(
          `Tempo limite excedido (${timeoutMs} ms) ao aguardar resposta de "${fn}".`,
        );
        if (this.currentStatus !== 'ready') {
          this.setStatus('error', timeoutError.message);
        }
        reject(timeoutError);
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeoutHandle,
      });

      worker.postMessage({ id, fn, args });
    });
  }
}

export const engineClient = new EngineClient();
