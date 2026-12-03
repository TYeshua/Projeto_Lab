import { PYODIDE_CDN_BASE_URL, PYODIDE_MODULE_URL } from '../config/pyodide';
import {
  ALLOWED_ENGINE_FUNCTIONS,
  type AllowedEngineFunction,
  type EngineManifest,
  type WorkerProgressMessage,
  type WorkerRequestMessage,
  type WorkerResponseMessage,
} from '../types/engine';

interface PyCallableProxy {
  (...args: unknown[]): PyProxyLike;
  destroy?: () => void;
}

interface PyProxyLike {
  destroy?: () => void;
  [key: string]: unknown;
}

interface PyodideFs {
  mkdirTree(path: string): void;
  writeFile(path: string, data: Uint8Array): void;
}

interface PyodideInstance {
  FS: PyodideFs;
  pyimport(moduleName: string): PyProxyLike;
}

interface PyodideModuleNamespace {
  loadPyodide(options: { indexURL: string }): Promise<PyodideInstance>;
}

export interface EngineWorkerRuntime {
  loadTimeMs: number;
  invokeJson(fn: AllowedEngineFunction, jsonPayload: string): unknown;
}

const ALLOWED_SET: ReadonlySet<string> = new Set<string>(ALLOWED_ENGINE_FUNCTIONS);
const ZERO_ARG_FUNCTIONS: ReadonlySet<AllowedEngineFunction> = new Set<AllowedEngineFunction>([
  'versao',
  'exemplo_diagnostico',
]);

/**
 * Verifica se o nome informado pertence estritamente à lista branca de funções do motor.
 */
export function isAllowedEngineFunction(fn: string): fn is AllowedEngineFunction {
  return ALLOWED_SET.has(fn);
}

/**
 * Calcula o hash SHA-256 em hexadecimal a partir de bytes binários usando Web Crypto.
 */
export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Despacha uma mensagem do protocolo do worker aplicando lista branca antes de tocar no runtime.
 */
export async function dispatchWorkerRequest(
  request: WorkerRequestMessage,
  getRuntime: () => Promise<EngineWorkerRuntime>,
): Promise<WorkerResponseMessage> {
  const requestId = typeof request?.id === 'string' ? request.id : 'unknown';

  if (!request || typeof request.fn !== 'string') {
    return {
      id: requestId,
      ok: false,
      error: 'Pedido inválido enviado ao worker do motor Python.',
    };
  }

  if (!isAllowedEngineFunction(request.fn)) {
    return {
      id: requestId,
      ok: false,
      error: `Função recusada fora da lista branca: "${request.fn}".`,
    };
  }

  try {
    const runtime = await getRuntime();
    const serializedArgs = JSON.stringify(request.args ?? {});
    const result = runtime.invokeJson(request.fn, serializedArgs);
    return {
      id: requestId,
      ok: true,
      result,
      loadTimeMs: runtime.loadTimeMs,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      id: requestId,
      ok: false,
      error: message,
    };
  }
}

function isValidModuleFilename(filePath: string): boolean {
  return /^[a-zA-Z0-9_]+\.py$/.test(filePath);
}

/** Avisa a página de cada etapa do carregamento (a tela de entrada mostra a lista). */
function avisar(progresso: Omit<WorkerProgressMessage, 'tipo'>): void {
  if (typeof self.postMessage === 'function') self.postMessage({ tipo: 'progresso', ...progresso });
}

async function initializePyodideRuntime(): Promise<EngineWorkerRuntime> {
  const startedAt = performance.now();
  avisar({ etapa: 'nucleo' });

  const pyodideModule = (await import(
    /* @vite-ignore */ PYODIDE_MODULE_URL
  )) as PyodideModuleNamespace;

  avisar({ etapa: 'python' });
  const pyodide = await pyodideModule.loadPyodide({
    indexURL: PYODIDE_CDN_BASE_URL,
  });

  const origin = self.location.origin;
  const manifestUrl = new URL('/engine/manifest.json', origin).href;
  const manifestResponse = await fetch(manifestUrl, { cache: 'no-cache' });
  if (!manifestResponse.ok) {
    throw new Error(`Falha ao baixar manifest.json do motor (${manifestResponse.status}).`);
  }

  const manifest = (await manifestResponse.json()) as EngineManifest;
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('Manifesto do motor Python inválido ou vazio.');
  }

  avisar({ etapa: 'motor', feitos: 0, total: manifest.files.length });
  const targetRoot = '/lab_engine';
  const packageDir = `${targetRoot}/engine`;
  pyodide.FS.mkdirTree(packageDir);

  for (const entry of manifest.files) {
    if (!isValidModuleFilename(entry.path)) {
      throw new Error(`Nome de módulo inválido no manifesto: "${entry.path}".`);
    }

    const fileUrl = new URL(`/engine/${entry.path}`, origin).href;
    const fileResponse = await fetch(fileUrl, { cache: 'no-cache' });
    if (!fileResponse.ok) {
      throw new Error(`Falha ao baixar módulo ${entry.path} (${fileResponse.status}).`);
    }

    const rawBuffer = await fileResponse.arrayBuffer();
    const calculatedHash = await computeSha256Hex(rawBuffer);
    if (calculatedHash !== entry.sha256.toLowerCase()) {
      throw new Error(
        `Divergência de integridade SHA-256 em ${entry.path}: esperado ${entry.sha256}, obtido ${calculatedHash}.`,
      );
    }

    pyodide.FS.writeFile(`${packageDir}/${entry.path}`, new Uint8Array(rawBuffer));
    avisar({
      etapa: 'motor',
      arquivo: entry.path,
      feitos: manifest.files.indexOf(entry) + 1,
      total: manifest.files.length,
    });
  }

  const sysModule = pyodide.pyimport('sys');
  const sysPath = sysModule.path as {
    insert(index: number, value: string): void;
    destroy?: () => void;
  };
  sysPath.insert(0, targetRoot);
  sysPath.destroy?.();
  sysModule.destroy?.();

  const jsonModule = pyodide.pyimport('json');
  const apiModule = pyodide.pyimport('engine.api');
  const loadTimeMs = Math.max(1, Math.round(performance.now() - startedAt));
  avisar({ etapa: 'pronto' });

  return {
    loadTimeMs,
    invokeJson(fn: AllowedEngineFunction, jsonPayload: string): unknown {
      const jsonLoads = jsonModule.loads as PyCallableProxy;
      const jsonDumps = jsonModule.dumps as PyCallableProxy;
      const targetCallable = apiModule[fn] as PyCallableProxy | undefined;

      if (typeof targetCallable !== 'function') {
        throw new Error(`Função "${fn}" não encontrada em engine.api.`);
      }

      let parsedInputProxy: PyProxyLike | null = null;
      let pyResultProxy: PyProxyLike | null = null;
      let serializedResultProxy: PyProxyLike | string | null = null;

      try {
        if (ZERO_ARG_FUNCTIONS.has(fn)) {
          pyResultProxy = targetCallable();
        } else {
          parsedInputProxy = jsonLoads(jsonPayload);
          pyResultProxy = targetCallable(parsedInputProxy);
        }

        serializedResultProxy = jsonDumps(pyResultProxy);
        const jsonResultString = String(serializedResultProxy);
        return JSON.parse(jsonResultString) as unknown;
      } finally {
        if (
          serializedResultProxy &&
          typeof serializedResultProxy === 'object' &&
          typeof serializedResultProxy.destroy === 'function'
        ) {
          serializedResultProxy.destroy();
        }
        pyResultProxy?.destroy?.();
        parsedInputProxy?.destroy?.();
        targetCallable.destroy?.();
        jsonLoads.destroy?.();
        jsonDumps.destroy?.();
      }
    },
  };
}

let runtimePromise: Promise<EngineWorkerRuntime> | null = null;

function getOrLoadRuntime(): Promise<EngineWorkerRuntime> {
  if (!runtimePromise) {
    runtimePromise = initializePyodideRuntime().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

const isDedicatedWorkerScope =
  typeof self !== 'undefined' &&
  typeof (self as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined';

if (isDedicatedWorkerScope) {
  self.addEventListener('message', (event: MessageEvent<WorkerRequestMessage>) => {
    void dispatchWorkerRequest(event.data, getOrLoadRuntime).then((response) => {
      self.postMessage(response);
    });
  });
}
