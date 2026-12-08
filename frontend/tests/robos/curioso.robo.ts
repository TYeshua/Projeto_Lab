// O robô curioso: entra e sai clicando no que vê (links, botões, abas, itens de menu), ao
// acaso, como alguém explorando o app pela primeira vez. Não aperta nada que apague, envie
// ou decida (a lista NAO_APERTA). A cada passo o vigia confere a tela; no fim, o axe.
// Só no CI local (o banco é descartável).
import AxeBuilder from '@axe-core/playwright';
import { entrarComo, NA_HOMOLOGACAO, type Papel } from './contas';
import { expect, passo, test } from './robo';

const PASSOS = Number(process.env.ROBO_PASSOS_CURIOSO ?? 45);

/** Ações que mudam dados para valer ou encerram a sessão: o curioso não aperta. */
const NAO_APERTA =
  /sair|excluir|remover|apagar|desativar|revogar|encerrar|descartar|recusar|devolver|homologar|validar|aprovar|enviar|trocar de aplicativo|cancelar (a |)(demanda|reunião|convite)|marcar .*como lida|concluir|reabrir|gerar|limpar|suspender|transferir|desligar/i;

const CLICAVEIS = [
  'main a[href^="/"]',
  'nav a[href^="/"]',
  'main button:not([disabled])',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemradio"]',
].join(', ');

for (const papel of ['bolsista', 'coordenador'] as Papel[]) {
  test(`curioso como ${papel}`, async ({ page, humano, vigia }) => {
    test.skip(NA_HOMOLOGACAO, 'O curioso só roda no CI local.');
    test.setTimeout(8 * 60_000);
    await passo(vigia, 'entra', () => entrarComo(page, humano, papel));
    const inicio = new URL(page.url()).origin;
    const caminho: string[] = [];

    for (let i = 0; i < PASSOS; i++) {
      await passo(vigia, `passo ${i + 1}`, async () => {
        // Saiu do app (link externo)? Volta.
        if (new URL(page.url()).origin !== inicio) {
          await page.goBack().catch(() => page.goto('/'));
          return;
        }
        // Diálogo aberto: às vezes explora dentro, às vezes desiste com Esc.
        const dialogo = page.locator('dialog[open]');
        const escopo = (await dialogo.count()) ? dialogo.first() : page.locator('body');
        if ((await dialogo.count()) && humano.acaso.chance(0.5)) {
          await page.keyboard.press('Escape');
          caminho.push('Esc');
          return;
        }
        const candidatos = await escopo.locator(CLICAVEIS).all();
        const visiveis = [];
        for (const c of candidatos) {
          if (!(await c.isVisible().catch(() => false))) continue;
          const nome = (
            (await c.getAttribute('aria-label')) ?? (await c.innerText().catch(() => ''))
          )
            .trim()
            .slice(0, 60);
          if (!nome || NAO_APERTA.test(nome)) continue;
          if ((await c.getAttribute('target')) === '_blank') continue;
          if ((await c.getAttribute('type')) === 'submit') continue;
          visiveis.push({ c, nome });
        }
        if (visiveis.length === 0) {
          await page.goBack().catch(() => page.goto('/'));
          caminho.push('voltar');
          return;
        }
        const { c, nome } = humano.acaso.um(visiveis);
        caminho.push(nome);
        await humano.clicar(c).catch(() => caminho.push(`(não deu para clicar em ${nome})`));
        await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
        if (humano.acaso.chance(0.3)) await humano.rolar(humano.acaso.inteiro(1, 3));
      });
    }

    await test
      .info()
      .attach('caminho.txt', { body: caminho.join('\n'), contentType: 'text/plain' });
    await passo(vigia, 'acessibilidade onde parou', async () => {
      if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
      const resultado = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const graves = resultado.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id} em ${page.url()}`);
      expect(graves).toEqual([]);
    });
  });
}
