// Gera public/apple-touch-icon.png (180 px) a partir de public/favicon.svg, com o Chromium
// do Playwright (sem dependência extra). Uso: node scripts/gerar-icones.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PUBLICO = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
// Ícone de toque: sem cantos arredondados (o sistema aplica a máscara).
const svg = readFileSync(join(PUBLICO, 'favicon.svg'), 'utf8').replace('rx="7"', 'rx="0"');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
await page.setContent(
  `<html><body style="margin:0">${svg.replace('<svg ', '<svg width="180" height="180" ')}</body></html>`,
);
await page.screenshot({ path: join(PUBLICO, 'apple-touch-icon.png'), omitBackground: false });
await browser.close();
console.log('public/apple-touch-icon.png gerado');
