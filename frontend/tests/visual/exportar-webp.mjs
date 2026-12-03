// Converte as 12 telas-chave (desktop e celular, tema claro) para WebP qualidade 70.
// Uso: node tests/visual/exportar-webp.mjs antes|depois
// O Chromium do Playwright faz a conversão via canvas, sem dependência extra.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const AQUI = dirname(fileURLToPath(import.meta.url));
const destinoNome = process.argv[2];
if (destinoNome !== 'antes' && destinoNome !== 'depois') {
  console.error('Informe "antes" ou "depois".');
  process.exit(1);
}

const CHAVE = [
  'entrar',
  'inicio-pesquisador',
  'inicio-coordenacao',
  'formulario-relatorio',
  'fila',
  'revisao',
  'editor-plano',
  'laboratorio',
  'projeto',
  'metricas',
  'admin',
  'perfil',
];
const LARGURAS = { 'desktop-claro': 'desktop', 'celular-claro': 'celular' };

const destino = resolve(AQUI, '..', '..', '..', 'docs', 'design', destinoNome);
mkdirSync(destino, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
let total = 0;
for (const [projeto, sufixo] of Object.entries(LARGURAS)) {
  for (const tela of CHAVE) {
    const origem = join(AQUI, 'saida', projeto, `${tela}.png`);
    if (!existsSync(origem)) {
      console.warn(`faltando: ${origem}`);
      continue;
    }
    const png = readFileSync(origem).toString('base64');
    const webp = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', 0.7).split(',')[1];
    }, png);
    const arquivo = join(destino, `${tela}-${sufixo}.webp`);
    writeFileSync(arquivo, Buffer.from(webp, 'base64'));
    total++;
  }
}
await browser.close();
console.log(`${total} imagens em ${destino}`);
