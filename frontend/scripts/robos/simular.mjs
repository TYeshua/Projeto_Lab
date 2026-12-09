// Lançador da simulação com robôs, na sua máquina.
//
//   npm run robos:montar     cria os dois laboratórios, os 16 robôs e os planos (uma vez)
//   npm run robos:rotina     um dia de trabalho dos robôs
//   … -- --sem-ver           sem abrir os navegadores
//   … -- --local             contra o app local (npm run preview:e2e + Supabase local)
//   … -- --paralelo 1        um laboratório por vez (padrão: 3, cada um numa janela)
//
// Na primeira montagem ele pergunta o seu e-mail (os robôs usam apelidos dele, como
// voce+robo-alfa-ana@gmail.com) e guarda em .robos/config.json, fora do Git. No fim da montagem
// pergunta se pode guardar o cofre (senhas dos robôs) como segredo do GitHub, para a rotina
// rodar sozinha toda manhã.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

const HOMOLOGACAO = 'https://projeto-lab-iota.vercel.app';
const PASTA = resolve(process.cwd(), '.robos');
const CONFIG = resolve(PASTA, 'config.json');
const modo = process.argv[2];
const args = process.argv.slice(3);
if (!['montar', 'rotina'].includes(modo)) {
  console.error('Uso: node scripts/robos/simular.mjs <montar|rotina> [--sem-ver] [--local]');
  process.exit(2);
}

const pergunta = async (texto) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const r = (await rl.question(texto)).trim();
  rl.close();
  return r;
};

mkdirSync(PASTA, { recursive: true });
const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {};
const local = args.includes('--local');
if (!local && !config.emailBase) {
  config.emailBase = await pergunta(
    'Seu e-mail (os robôs usam apelidos dele, ex.: voce+robo-alfa-ana@gmail.com): ',
  );
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(config.emailBase)) {
    console.error('E-mail inválido.');
    process.exit(2);
  }
  writeFileSync(CONFIG, JSON.stringify(config, null, 2));
}

const env = {
  ...process.env,
  ROBO_RODADA: modo === 'montar' ? 'montagem' : 'rotina',
  ROBO_VER: args.includes('--sem-ver') ? '0' : '1',
  ROBO_RITMO: process.env.ROBO_RITMO ?? '1',
  ROBO_PARALELO: args.includes('--paralelo') ? args[args.indexOf('--paralelo') + 1] : '3',
  ...(local ? {} : { ROBO_BASE_URL: HOMOLOGACAO, ROBO_EMAIL_BASE: config.emailBase }),
};
console.log(
  `\n${modo === 'montar' ? 'Montagem' : 'Rotina'} dos robôs em ${local ? 'ambiente local' : HOMOLOGACAO}.`,
);
console.log('Diário: .robos/diario.jsonl · vídeos: .robos/videos · tropeços: .robos/falhas\n');

const r = spawnSync(
  'npx',
  [
    'playwright',
    'test',
    '-c',
    'playwright.simulacao.config.ts',
    modo === 'montar' ? 'montagem' : 'rotina',
  ],
  { stdio: 'inherit', env, shell: process.platform === 'win32' },
);

spawnSync('node', ['scripts/robos/diario.mjs'], { stdio: 'inherit', env });

if (modo === 'montar' && !local && existsSync(resolve(PASTA, 'cofre.json'))) {
  const sim = await pergunta(
    '\nGuardar o cofre (e-mails, senhas e chaves dos robôs) como o segredo ROBOS_COFRE do GitHub,\npara a rotina rodar sozinha toda manhã? [s/N] ',
  );
  if (/^s/i.test(sim)) {
    const cofre = Buffer.from(readFileSync(resolve(PASTA, 'cofre.json'))).toString('base64');
    execFileSync('gh', ['secret', 'set', 'ROBOS_COFRE', '--body', cofre], { stdio: 'inherit' });
    console.log('Segredo ROBOS_COFRE guardado.');
  }
}
process.exit(r.status ?? 1);
