// Gera os PDFs dos manuais (public/manuais/*.pdf) a partir da página /ajuda do próprio app:
// mesmo texto e mesmas telas que a pessoa lê no app. Rode de novo sempre que um manual mudar.
//
//   npm run build
//   npx vite preview --port 4173          (em outro terminal)
//   npm run manuais:pdf                   (ou: node scripts/manuais-pdf.mjs http://127.0.0.1:4173)
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4173';
const MANUAIS = [
  { id: 'bolsista', arquivo: 'manual-do-bolsista.pdf', titulo: 'Manual do bolsista' },
  { id: 'coordenacao', arquivo: 'manual-da-coordenacao.pdf', titulo: 'Manual da coordenação do laboratório' },
];

// No PDF fica só o manual: sem o cabeçalho da página, as abas e o sumário lateral.
const SO_O_MANUAL = `
  header, [role="tablist"], nav[aria-label="Sumário do manual"] { display: none !important; }
  .bg-gelo, main { background: #ffffff !important; }
  figure, table, img { break-inside: avoid; }
  h2, h3 { break-after: avoid; }
`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.emulateMedia({ media: 'print', reducedMotion: 'reduce' });
for (const m of MANUAIS) {
  await page.goto(`${BASE}/ajuda?manual=${m.id}`);
  await page.getByRole('heading', { name: m.titulo }).waitFor();
  // As telas carregam sob demanda (loading="lazy"); no PDF, todas precisam estar prontas.
  await page.evaluate(async () => {
    const imagens = [...document.querySelectorAll('article img')];
    for (const img of imagens) img.loading = 'eager';
    await Promise.all(
      imagens.map((img) =>
        img.complete ? null : new Promise((ok) => img.addEventListener('load', ok, { once: true })),
      ),
    );
  });
  // O Chrome guarda no PDF uma imagem WebP sem compressão (arquivo de 7 MB); em JPEG, ela entra
  // comprimida. Cada tela vira JPEG no próprio navegador antes de imprimir.
  await page.evaluate(async () => {
    for (const img of document.querySelectorAll('article img')) {
      const tela = document.createElement('canvas');
      tela.width = img.naturalWidth;
      tela.height = img.naturalHeight;
      const ctx = tela.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tela.width, tela.height);
      ctx.drawImage(img, 0, 0);
      const jpeg = tela.toDataURL('image/jpeg', 0.82);
      await new Promise((ok) => {
        img.addEventListener('load', ok, { once: true });
        img.src = jpeg;
      });
    }
  });
  await page.addStyleTag({ content: SO_O_MANUAL });
  const destino = resolve('public/manuais', m.arquivo);
  await page.pdf({
    path: destino,
    format: 'A4',
    printBackground: true,
    margin: { top: '18mm', bottom: '18mm', left: '14mm', right: '14mm' },
    displayHeaderFooter: true,
    headerTemplate: `<div style="font-size:8px;width:100%;padding:0 14mm;color:#5b6b73;font-family:sans-serif">lab-manager · ${m.titulo}</div>`,
    footerTemplate:
      '<div style="font-size:8px;width:100%;padding:0 14mm;text-align:right;color:#5b6b73;font-family:sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  });
  console.log('ok', destino);
}
await browser.close();
