// Converte as 12 telas-chave (tema claro) para WebP qualidade 70.
// Uso: node tests/visual/exportar-webp.mjs antes|depois|antes-1e|depois-1e
// O Chromium do Playwright faz a conversão via canvas, sem dependência extra.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const AQUI = dirname(fileURLToPath(import.meta.url));
const destinoNome = process.argv[2];
const VALIDOS = ['antes', 'depois', 'antes-1e', 'depois-1e'];
if (!VALIDOS.includes(destinoNome)) {
  console.error(`Informe ${VALIDOS.join(', ')}.`);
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
// Fase 1D: desktop e celular. Fase 1E (-1e): iPhone 16 Pro e iPad 11", em pé e deitados.
const LARGURAS = destinoNome.endsWith('-1e')
  ? {
      'iphone16pro-retrato': 'iphone-retrato',
      'iphone16pro-paisagem': 'iphone-paisagem',
      'ipad11-retrato': 'ipad-retrato',
      'ipad11-paisagem': 'ipad-paisagem',
    }
  : { 'desktop-claro': 'desktop', 'celular-claro': 'celular' };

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
