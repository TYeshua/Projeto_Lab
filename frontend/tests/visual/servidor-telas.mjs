// Build de produção apontando para o Supabase simulado (https://telas.supabase.co) e vite preview.
// Usado pelo playwright.telas.config.ts; as rotas do Supabase são atendidas por tests/visual/mock.ts.

import { spawnSync, spawn } from 'node:child_process';

const env = {
  ...process.env,
  VITE_SUPABASE_URL: 'https://telas.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'chave-anon-de-telas-simuladas',
};

const build = spawnSync('npx', ['vite', 'build', '--outDir', 'dist-telas', '--emptyOutDir'], {
  env,
  stdio: 'inherit',
  shell: true,
});
if (build.status !== 0) process.exit(build.status ?? 1);

const preview = spawn(
  'npx',
  [
    'vite',
    'preview',
    '--outDir',
    'dist-telas',
    '--host',
    '127.0.0.1',
    '--port',
    '4174',
    '--strictPort',
  ],
  { env, stdio: 'inherit', shell: true },
);
const encerrar = () => preview.kill();
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
preview.on('exit', (code) => process.exit(code ?? 0));
