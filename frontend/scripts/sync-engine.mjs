import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ENGINE_DIR = resolve(SCRIPT_DIR, '..', '..', 'engine', 'engine');
const DEFAULT_OUTPUT_DIR = resolve(SCRIPT_DIR, '..', 'public', 'engine');

/**
 * Extrai a versão declarada em __init__.py do pacote engine.
 * @param {string} initContent
 * @returns {string}
 */
export function extractEngineVersion(initContent) {
  const match = initContent.match(/__version__\s*=\s*["']([^"']+)["']/);
  if (!match || !match[1]) {
    throw new Error('Não foi possível localizar __version__ em engine/__init__.py.');
  }
  return match[1];
}

/**
 * Calcula o hash SHA-256 em hexadecimal de um Buffer.
 * @param {Buffer} buffer
 * @returns {string}
 */
export function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Copia os módulos .py de engine/engine para frontend/public/engine e gera manifest.json.
 * @param {{ engineDir?: string; outputDir?: string }} [options]
 */
export function syncEngine(options = {}) {
  const engineDir = options.engineDir ?? DEFAULT_ENGINE_DIR;
  const outputDir = options.outputDir ?? DEFAULT_OUTPUT_DIR;

  if (!existsSync(engineDir)) {
    throw new Error(`Diretório do engine não encontrado: ${engineDir}`);
  }

  rmSync(outputDir, { recursive: true, force: true });
  mkdirSync(outputDir, { recursive: true });

  const pyFiles = readdirSync(engineDir)
    .filter((entry) => entry.endsWith('.py'))
    .sort((a, b) => a.localeCompare(b));

  if (pyFiles.length === 0) {
    throw new Error(`Nenhum arquivo .py encontrado em: ${engineDir}`);
  }

  const initPath = join(engineDir, '__init__.py');
  if (!existsSync(initPath)) {
    throw new Error(`Arquivo obrigatório ausente: ${initPath}`);
  }
  const version = extractEngineVersion(readFileSync(initPath, 'utf8'));

  const files = pyFiles.map((fileName) => {
    const sourcePath = join(engineDir, fileName);
    const destPath = join(outputDir, fileName);
    copyFileSync(sourcePath, destPath);
    const copiedBytes = readFileSync(destPath);
    return {
      path: fileName,
      sha256: sha256Hex(copiedBytes),
    };
  });

  const manifest = {
    version,
    files,
  };

  const manifestPath = join(outputDir, 'manifest.json');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return manifest;
}

const isExecutedDirectly =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isExecutedDirectly) {
  const manifest = syncEngine();
  console.log(
    `[sync-engine] Sincronizados ${manifest.files.length} módulos Python (v${manifest.version}).`,
  );
}
