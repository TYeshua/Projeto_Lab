// Como uma pessoa chega aos lugares: pela navegação que está na tela (barra lateral no
// desktop; barra inferior ou a folha "Mais" no celular), não digitando o endereço.
import type { Page } from '@playwright/test';
import type { Humano } from './humano';

/** "Minhas tarefas" a partir de /^Minhas tarefas|^Tarefas/: o nome que a pessoa procurava. */
function nomeDoRotulo(rotulo: RegExp): string {
  return `"${rotulo.source
    .split('|')[0]!
    .replace(/[\^$\\()]/g, '')
    .trim()}"`;
}

/** Vai a um destino da navegação principal. Sem o link na tela, usa o endereço (como um favorito). */
export async function irPara(page: Page, humano: Humano, rotulo: RegExp, reserva: string) {
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  const link = nav.getByRole('link', { name: rotulo }).first();
  // Atalhos do topo (ex.: o sino de notificações no celular) também estão à vista.
  const noTopo = page.locator('header').getByRole('link', { name: rotulo }).first();
  if (await link.isVisible().catch(() => false)) {
    await humano.clicar(link);
  } else if (await noTopo.isVisible().catch(() => false)) {
    await humano.clicar(noTopo);
  } else {
    const mais = nav.getByRole('button', { name: 'Mais' });
    if (await mais.isVisible().catch(() => false)) {
      await humano.clicar(mais);
      const naFolha = page.getByRole('dialog').getByRole('link', { name: rotulo }).first();
      if (await naFolha.isVisible().catch(() => false)) {
        humano.atrito(`abriu "Mais" para achar ${nomeDoRotulo(rotulo)}`);
        await humano.clicar(naFolha);
      } else {
        await page.keyboard.press('Escape');
        humano.atrito(`não achou ${nomeDoRotulo(rotulo)} na navegação`);
        await page.goto(reserva);
      }
    } else {
      humano.atrito(`não achou ${nomeDoRotulo(rotulo)} na navegação`);
      await page.goto(reserva);
    }
  }
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await humano.ler();
}

/** Passa por todas as abas da tela (até 6), lendo cada uma, e volta para a primeira. */
export async function percorrerAbas(page: Page, humano: Humano) {
  const abas = page.locator('main [role="tab"]');
  const n = Math.min(await abas.count(), 6);
  for (let i = 1; i < n; i++) {
    const aba = abas.nth(i);
    if (!(await aba.isVisible())) continue;
    await humano.clicar(aba);
    await humano.ler(1500);
  }
  if (n > 1 && (await abas.first().isVisible())) await humano.clicar(abas.first());
}

/** Abre o primeiro item de uma lista de recursos, se houver. */
export async function abrirPrimeiroItem(page: Page, humano: Humano, rotuloDaLista?: string) {
  const lista = rotuloDaLista
    ? page.getByRole('list', { name: rotuloDaLista })
    : page.locator('main ul');
  const link = lista.getByRole('link').first();
  if (!(await link.isVisible().catch(() => false))) return false;
  await humano.clicar(link);
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await humano.ler();
  return true;
}
