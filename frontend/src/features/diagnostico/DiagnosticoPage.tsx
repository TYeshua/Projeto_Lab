import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button, Pagina, Panel, StatusTag } from '../../components';
import type { Situacao } from '../../components/status';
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

const ENGINE_STATUS: Record<EngineStatus, { rotulo: string; situacao: Situacao }> = {
  idle: { rotulo: 'Inativo', situacao: 'neutro' },
  loading: { rotulo: 'Carregando', situacao: 'aguardando' },
  ready: { rotulo: 'Pronto', situacao: 'validado' },
  error: { rotulo: 'Erro', situacao: 'atrasado' },
};

const SEMAFORO: Record<SemaphoreState, Situacao> = {
  NO_PRAZO: 'validado',
  ATENCAO: 'ajuste',
  CRITICO: 'atrasado',
};

/** Linha "rótulo — valor" com o valor em Mono, alinhado à direita. */
function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-tinta-suave">{rotulo}</dt>
      <dd className="dado text-right font-medium text-tinta">{children}</dd>
    </div>
  );
}

/** Falha técnica: esta página é a ferramenta de verificação, então o detalhe aparece em Mono. */
function Falha({ titulo, detalhe }: { titulo: string; detalhe: string }) {
  return (
    <div className="rounded-controle border border-atrasado-texto/40 bg-atrasado-tint p-3 text-texto-meta text-atrasado-texto">
      <p className="font-semibold">{titulo}</p>
      <p className="dado mt-1 wrap-break-word">{detalhe}</p>
    </div>
  );
}

function Cartao({
  id,
  titulo,
  sonda,
  children,
}: {
  id: string;
  titulo: string;
  sonda: string;
  children: ReactNode;
}) {
  return (
    <Panel tom="superficie" aria-labelledby={id} className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2 border-b border-linha pb-3">
        <h2 id={id} className="text-titulo-secao font-semibold text-tinta">
          {titulo}
        </h2>
        <span className="dado text-texto-meta text-tinta-suave">{sonda}</span>
      </div>
      <div aria-live="polite" className="mt-4 flex flex-1 flex-col gap-4 text-texto-pequeno">
        {children}
      </div>
    </Panel>
  );
}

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
    if (!connectionConfig.configured || !supabaseClient) return;
    let active = true;
    Promise.resolve(supabaseClient.rpc('health'))
      .then(({ data, error }) => {
        if (!active) return;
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
        if (!active) return;
        setRpcOutcome({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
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
        if (active) setEngineError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, [engine]);

  async function handleRunDiagnosticTest(): Promise<void> {
    setTestRunning(true);
    setTestError(null);
    try {
      setTestResult(await engine.call('exemplo_diagnostico'));
    } catch (err: unknown) {
      setTestError(err instanceof Error ? err.message : String(err));
    } finally {
      setTestRunning(false);
    }
  }

  const estadoMotor = ENGINE_STATUS[engineStatus];
  const erroMotor = engineError ?? engine.lastError;

  return (
    <Pagina
      titulo="Diagnóstico do sistema"
      contexto={
        <>
          Conexão com o Supabase e execução do pacote{' '}
          <code className="dado text-sobre-petroleo">engine/</code> via Pyodide em Web Worker.
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <Cartao id="card-supabase-title" titulo="Supabase" sonda="rpc('health')">
          {dbState.kind === 'unconfigured' ? (
            <div
              role="status"
              className="rounded-controle border border-ajuste-texto/40 bg-ajuste-tint p-3 text-texto-pequeno text-ajuste-texto"
            >
              <p className="font-semibold">Configuração pendente do Supabase</p>
              <p className="mt-1">
                Defina <code className="dado">{dbState.missingVars.join(' e ')}</code> no arquivo{' '}
                <code className="dado">frontend/.env</code> (use{' '}
                <code className="dado">.env.example</code> como modelo).
              </p>
            </div>
          ) : null}
          {dbState.kind === 'checking' ? (
            <p className="font-medium text-tinta-suave">Verificando conexão…</p>
          ) : null}
          {dbState.kind === 'connected' ? (
            <>
              <div>
                <StatusTag situacao="validado" rotulo="Conectado" icone="CheckCircle" />
              </div>
              <dl className="border-t border-linha pt-2">
                <Linha rotulo="Retorno RPC">{dbState.response}</Linha>
              </dl>
            </>
          ) : null}
          {dbState.kind === 'error' ? (
            <Falha titulo="Falha na conexão" detalhe={dbState.message} />
          ) : null}
        </Cartao>

        <Cartao id="card-engine-title" titulo="Motor Python" sonda={`Pyodide ${PYODIDE_VERSION}`}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-tinta-suave">Situação</span>
            <span data-testid="engine-status-badge">
              <StatusTag situacao={estadoMotor.situacao} rotulo={estadoMotor.rotulo} />
            </span>
          </div>
          <dl className="border-t border-linha pt-2">
            <Linha rotulo="Versão do engine">{versionInfo ? versionInfo.engine : '—'}</Linha>
            <Linha rotulo="Versão do Python">{versionInfo ? versionInfo.python : '—'}</Linha>
            <Linha rotulo="Tempo de carga">
              {engine.loadTimeMs !== null ? `${engine.loadTimeMs} ms` : '—'}
            </Linha>
          </dl>
          {erroMotor ? <Falha titulo="Erro no Web Worker" detalhe={erroMotor} /> : null}
        </Cartao>

        <Cartao id="card-test-title" titulo="Teste do motor" sonda="exemplo_diagnostico">
          <p className="text-tinta-suave">
            Executa o cálculo determinístico de aderência para validar a comunicação JSON com o Web
            Worker.
          </p>
          <Button largo carregando={testRunning} onClick={() => void handleRunDiagnosticTest()}>
            Rodar teste
          </Button>
          {testError ? <Falha titulo="Erro ao executar teste" detalhe={testError} /> : null}
          {testResult ? (
            <dl data-testid="diagnostic-test-results" className="border-t border-linha pt-2">
              <Linha rotulo="Mês corrente">{testResult.mes}</Linha>
              <Linha rotulo="Planejado">{testResult.planejado.toFixed(1)}%</Linha>
              <Linha rotulo="Realizado">{testResult.realizado.toFixed(1)}%</Linha>
              <Linha rotulo="Gap">{testResult.gap.toFixed(1)}%</Linha>
              <div className="flex items-center justify-between gap-3 py-1.5">
                <dt className="text-tinta-suave">Semáforo</dt>
                <dd>
                  <StatusTag
                    situacao={SEMAFORO[testResult.semaforo]}
                    rotulo={testResult.semaforo}
                  />
                </dd>
              </div>
            </dl>
          ) : null}
        </Cartao>
      </div>
    </Pagina>
  );
}
