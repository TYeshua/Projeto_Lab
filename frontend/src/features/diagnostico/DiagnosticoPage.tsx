import { useEffect, useState, useSyncExternalStore } from 'react';
import { PYODIDE_VERSION } from '../../config/pyodide';
import { engineClient, type EngineClient } from '../../lib/engineClient';
import {
  supabase as defaultSupabase,
  supabaseConfig as defaultSupabaseConfig,
  type SupabaseConnectionConfig,
} from '../../lib/supabase';
import type {
  EngineStatus,
  EngineVersionResult,
  ResearcherStatusResult,
  SemaphoreState,
} from '../../types/engine';

export interface SupabaseRpcLike {
  rpc(fn: string): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export interface DiagnosticoPageProps {
  supabaseClient?: SupabaseRpcLike | null;
  connectionConfig?: SupabaseConnectionConfig;
  engine?: EngineClient;
}

type DbCheckState =
  | { kind: 'unconfigured'; missingVars: string[] }
  | { kind: 'checking' }
  | { kind: 'connected'; response: string }
  | { kind: 'error'; message: string };

const ENGINE_STATUS_LABEL: Record<EngineStatus, string> = {
  idle: 'Inativo',
  loading: 'Carregando',
  ready: 'Pronto',
  error: 'Erro',
};

const SEMAPHORE_BADGE_CLASSES: Record<SemaphoreState, string> = {
  NO_PRAZO: 'border-petroleo bg-petroleo-tint text-petroleo-link',
  ATENCAO: 'border-ajuste-texto bg-ajuste-tint text-ajuste-texto',
  CRITICO: 'border-atrasado-texto bg-atrasado-tint text-atrasado-texto',
};

export function DiagnosticoPage({
  supabaseClient = defaultSupabase,
  connectionConfig = defaultSupabaseConfig,
  engine = engineClient,
}: DiagnosticoPageProps) {
  const engineStatus = useSyncExternalStore(
    (onStoreChange) => engine.subscribe(onStoreChange),
    () => engine.status,
  );

  const [rpcOutcome, setRpcOutcome] = useState<
    | { kind: 'checking' }
    | { kind: 'connected'; response: string }
    | { kind: 'error'; message: string }
  >({ kind: 'checking' });

  const dbState: DbCheckState =
    !connectionConfig.configured || !supabaseClient
      ? { kind: 'unconfigured', missingVars: connectionConfig.missingVars }
      : rpcOutcome;

  const [versionInfo, setVersionInfo] = useState<EngineVersionResult | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);

  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<ResearcherStatusResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  useEffect(() => {
    if (!connectionConfig.configured || !supabaseClient) {
      return;
    }

    let active = true;

    Promise.resolve(supabaseClient.rpc('health'))
      .then(({ data, error }) => {
        if (!active) {
          return;
        }
        if (error) {
          setRpcOutcome({ kind: 'error', message: error.message });
          return;
        }
        if (data === 'ok') {
          setRpcOutcome({ kind: 'connected', response: 'ok' });
          return;
        }
        setRpcOutcome({
          kind: 'error',
          message: `Resposta inesperada de health(): ${JSON.stringify(data)}`,
        });
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        setRpcOutcome({ kind: 'error', message });
      });

    return () => {
      active = false;
    };
  }, [connectionConfig, supabaseClient]);

  useEffect(() => {
    let active = true;

    engine
      .call('versao')
      .then((info) => {
        if (active) {
          setEngineError(null);
          setVersionInfo(info);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const message = err instanceof Error ? err.message : String(err);
          setEngineError(message);
        }
      });

    return () => {
      active = false;
    };
  }, [engine]);

  async function handleRunDiagnosticTest(): Promise<void> {
    setTestRunning(true);
    setTestError(null);
    try {
      const output = await engine.call('exemplo_diagnostico');
      setTestResult(output);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setTestError(message);
    } finally {
      setTestRunning(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-8 border-b border-linha pb-5">
        <p className="font-mono text-texto-meta font-semibold tracking-widest text-aguardando-texto uppercase">
          Verificação Operacional · Fase 0
        </p>
        <h1 className="mt-1 text-titulo-secao font-bold tracking-tight text-tinta sm:text-titulo-pagina">
          Diagnóstico do Sistema
        </h1>
        <p className="mt-2 text-texto-pequeno text-tinta-suave">
          Inspeção em tempo real da conectividade com o Supabase e da execução isolada do pacote{' '}
          <code className="rounded-selo bg-gelo-3 px-1.5 py-0.5 text-texto-meta text-tinta">
            engine/
          </code>{' '}
          via Pyodide em Web Worker.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Cartão 1: Supabase */}
        <section
          aria-labelledby="card-supabase-title"
          className="flex flex-col justify-between rounded-painel border border-linha bg-gelo-superficie p-6 "
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 id="card-supabase-title" className="text-texto-destaque font-semibold text-tinta">
                Supabase
              </h2>
              <span className="font-mono text-texto-meta text-tinta-suave">
                rpc(&apos;health&apos;)
              </span>
            </div>

            <div aria-live="polite" className="mt-4">
              {dbState.kind === 'unconfigured' && (
                <div
                  role="status"
                  className="rounded-controle border border-ajuste-texto bg-ajuste-tint p-4 text-texto-pequeno text-ajuste-texto"
                >
                  <p className="font-semibold">Configuração pendente do Supabase</p>
                  <p className="mt-1">
                    Defina{' '}
                    <code className="font-mono text-texto-meta">
                      {dbState.missingVars.join(' e ')}
                    </code>{' '}
                    no arquivo <code className="font-mono text-texto-meta">frontend/.env</code> (use{' '}
                    <code className="font-mono text-texto-meta">.env.example</code> como modelo).
                  </p>
                </div>
              )}

              {dbState.kind === 'checking' && (
                <p className="text-texto-pequeno font-medium text-tinta-suave">
                  Verificando conexão...
                </p>
              )}

              {dbState.kind === 'connected' && (
                <div className="space-y-3">
                  <span className="inline-flex items-center rounded-controle border border-petroleo bg-petroleo-tint px-2.5 py-1 text-texto-meta font-semibold text-petroleo-link">
                    Conectado
                  </span>
                  <dl className="grid grid-cols-2 gap-2 border-t border-linha pt-3 text-texto-pequeno">
                    <dt className="text-tinta-suave">Retorno RPC</dt>
                    <dd className="text-right font-mono font-semibold text-tinta">
                      {dbState.response}
                    </dd>
                  </dl>
                </div>
              )}

              {dbState.kind === 'error' && (
                <div className="rounded-controle border border-atrasado-texto bg-atrasado-tint p-4 text-texto-pequeno text-atrasado-texto">
                  <p className="font-semibold">Falha na conexão</p>
                  <p className="mt-1 font-mono text-texto-meta break-words">{dbState.message}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Cartão 2: Motor Python */}
        <section
          aria-labelledby="card-engine-title"
          className="flex flex-col justify-between rounded-painel border border-linha bg-gelo-superficie p-6 "
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 id="card-engine-title" className="text-texto-destaque font-semibold text-tinta">
                Motor Python
              </h2>
              <span className="font-mono text-texto-meta text-tinta-suave">
                Pyodide {PYODIDE_VERSION}
              </span>
            </div>

            <div aria-live="polite" className="mt-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-texto-pequeno text-tinta-suave">Status</span>
                <span
                  data-testid="engine-status-badge"
                  className={`inline-flex items-center rounded-controle border px-2.5 py-1 text-texto-meta font-semibold ${
                    engineStatus === 'ready'
                      ? 'border-petroleo bg-petroleo-tint text-petroleo-link'
                      : engineStatus === 'error'
                        ? 'border-atrasado-texto bg-atrasado-tint text-atrasado-texto'
                        : 'border-aguardando-texto bg-aguardando-tint text-aguardando-texto'
                  }`}
                >
                  {ENGINE_STATUS_LABEL[engineStatus]}
                </span>
              </div>

              <dl className="space-y-2 border-t border-linha pt-3 text-texto-pequeno">
                <div className="flex items-center justify-between">
                  <dt className="text-tinta-suave">Versão do engine</dt>
                  <dd className="font-mono font-semibold text-tinta">
                    {versionInfo ? versionInfo.engine : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-tinta-suave">Versão do Python</dt>
                  <dd className="font-mono font-semibold text-tinta">
                    {versionInfo ? versionInfo.python : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-tinta-suave">Tempo de carga</dt>
                  <dd className="font-mono font-semibold text-tinta">
                    {engine.loadTimeMs !== null ? `${engine.loadTimeMs} ms` : '—'}
                  </dd>
                </div>
              </dl>

              {(engineError ?? engine.lastError) && (
                <div className="rounded-controle border border-atrasado-texto bg-atrasado-tint p-3 text-texto-meta text-atrasado-texto">
                  <p className="font-semibold">Erro no Web Worker</p>
                  <p className="mt-1 font-mono break-words">{engineError ?? engine.lastError}</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Cartão 3: Teste do motor */}
        <section
          aria-labelledby="card-test-title"
          className="flex flex-col justify-between rounded-painel border border-linha bg-gelo-superficie p-6 "
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 id="card-test-title" className="text-texto-destaque font-semibold text-tinta">
                Teste do motor
              </h2>
              <span className="font-mono text-texto-meta text-tinta-suave">
                exemplo_diagnostico
              </span>
            </div>

            <p className="mt-3 text-texto-pequeno text-tinta-suave">
              Executa o cálculo determinístico de aderência para validar a comunicação JSON com o
              Web Worker.
            </p>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  void handleRunDiagnosticTest();
                }}
                disabled={testRunning}
                className="inline-flex w-full items-center justify-center rounded-controle bg-petroleo px-4 py-2.5 text-texto-pequeno font-semibold text-sobre-petroleo transition-colors hover:bg-petroleo-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco disabled:cursor-not-allowed disabled:bg-gelo-3"
              >
                {testRunning ? 'Executando...' : 'Rodar teste'}
              </button>
            </div>

            <div aria-live="polite" className="mt-4">
              {testError && (
                <div className="rounded-controle border border-atrasado-texto bg-atrasado-tint p-3 text-texto-meta text-atrasado-texto">
                  <p className="font-semibold">Erro ao executar teste</p>
                  <p className="mt-1 font-mono break-words">{testError}</p>
                </div>
              )}

              {testResult && (
                <dl
                  data-testid="diagnostic-test-results"
                  className="space-y-2 border-t border-linha pt-3 text-texto-pequeno"
                >
                  <div className="flex items-center justify-between">
                    <dt className="text-tinta-suave">Mês corrente</dt>
                    <dd className="font-mono font-semibold text-tinta">{testResult.mes}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-tinta-suave">Planejado</dt>
                    <dd className="font-mono font-semibold text-tinta">
                      {testResult.planejado.toFixed(1)}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-tinta-suave">Realizado</dt>
                    <dd className="font-mono font-semibold text-tinta">
                      {testResult.realizado.toFixed(1)}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-tinta-suave">Gap</dt>
                    <dd className="font-mono font-semibold text-tinta">
                      {testResult.gap.toFixed(1)}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <dt className="text-tinta-suave">Semáforo</dt>
                    <dd>
                      <span
                        className={`inline-flex items-center rounded-controle border px-2.5 py-0.5 font-mono text-texto-meta font-bold ${SEMAPHORE_BADGE_CLASSES[testResult.semaforo]}`}
                      >
                        {testResult.semaforo}
                      </span>
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
