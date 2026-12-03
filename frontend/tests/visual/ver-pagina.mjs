// Captura rápida de uma URL em 1366 e 390 px, claro e escuro (página inteira).
// Uso: node tests/visual/ver-pagina.mjs <url> <prefixo-da-saida>
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const [url, prefixo = 'pagina'] = process.argv.slice(2);
const SAIDA = join(dirname(fileURLToPath(import.meta.url)), 'saida', 'avulsas');
mkdirSync(SAIDA, { recursive: true });

const browser = await chromium.launch();
for (const [nome, viewport] of [
  ['desktop', { width: 1366, height: 900 }],
  ['celular', { width: 390, height: 844 }],
]) {
  for (const tema of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, colorScheme: tema, locale: 'pt-BR' });
    const page = await ctx.newPage();
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const arquivo = join(SAIDA, `${prefixo}-${nome}-${tema === 'light' ? 'claro' : 'escuro'}.png`);
    await page.screenshot({ path: arquivo, fullPage: true });
    const larguraRolagem = await page.evaluate(() => document.documentElement.scrollWidth);
    console.log(
      `${arquivo} · scrollWidth ${larguraRolagem}${erros.length ? ` · erros: ${erros.join(' | ')}` : ''}`,
    );
    await ctx.close();
  }
}
await browser.close();
