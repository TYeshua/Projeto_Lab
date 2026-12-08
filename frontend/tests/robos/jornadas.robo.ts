// Jornadas das personas, do jeito que uma pessoa usa: entra, lê, rola, troca de aba, abre o
// que interessa e volta. Só leitura e ações reversíveis: as mesmas jornadas rodam na
// homologação (@leve). @rapida entra no CI de cada PR.
import { entrarComo, temConta } from './contas';
import { abrirPrimeiroItem, irPara, percorrerAbas } from './navegar';
import { expect, passo, test } from './robo';

test.describe('Jornadas das personas', () => {
  test('bolsista: o dia de quem tem um plano @rapida @leve', async ({ page, humano, vigia }) => {
    test.skip(!temConta('bolsista'), 'Sem conta de robô bolsista neste ambiente.');
    await passo(vigia, 'entra', () => entrarComo(page, humano, 'bolsista'));
    await passo(vigia, 'lê o início e rola', async () => {
      await humano.ler();
      await humano.rolar();
      await humano.voltarAoTopo();
    });
    await passo(vigia, 'confere as notificações nas duas abas', async () => {
      await irPara(page, humano, /^Notificações/, '/notificacoes');
      await percorrerAbas(page, humano);
    });
    await passo(vigia, 'olha as próprias tarefas', async () => {
      await irPara(page, humano, /^Minhas tarefas|^Tarefas/, '/tarefas');
    });
    await passo(vigia, 'abre o plano e lê até o cronograma', async () => {
      await irPara(page, humano, /^Meus planos/, '/planos');
      if (await abrirPrimeiroItem(page, humano)) {
        await humano.rolar(humano.acaso.inteiro(4, 9));
        const sumario = page.getByRole('navigation', { name: 'Nesta página' });
        if (await sumario.isVisible().catch(() => false)) {
          await humano.clicar(sumario.getByRole('link', { name: /Cronograma/ }));
          await humano.ler(1500);
        }
      }
    });
    await passo(vigia, 'abre a agenda', async () => {
      await irPara(page, humano, /^Agenda/, '/agenda');
      await percorrerAbas(page, humano);
    });
    await passo(vigia, 'abre "Dar opinião" e desiste', async () => {
      const opiniao = page.getByRole('button', { name: 'Dar opinião' });
      if (!(await opiniao.isVisible().catch(() => false))) return;
      await humano.clicar(opiniao);
      await expect(page.getByRole('dialog', { name: 'Dar opinião' })).toBeVisible();
      await humano.ler(1200);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Dar opinião' })).toBeHidden();
    });
  });

  test('orientador: orientandos e fila de revisão @leve', async ({ page, humano, vigia }) => {
    test.skip(!temConta('orientador'), 'Sem conta de robô orientador neste ambiente.');
    await passo(vigia, 'entra', () => entrarComo(page, humano, 'orientador'));
    await passo(vigia, 'lê o início', async () => {
      await humano.ler();
      await humano.rolar();
    });
    await passo(vigia, 'abre os orientandos e a ficha de um', async () => {
      await irPara(page, humano, /^Orientandos/, '/orientandos');
      await abrirPrimeiroItem(page, humano);
    });
    await passo(vigia, 'abre a fila de revisão', async () => {
      await irPara(page, humano, /^(Fila|Revisões)/, '/revisoes');
      await abrirPrimeiroItem(page, humano);
      await humano.rolar();
    });
    await passo(vigia, 'confere as notificações', async () => {
      await irPara(page, humano, /^Notificações/, '/notificacoes');
      await percorrerAbas(page, humano);
    });
  });

  test('coordenação: laboratório, projetos e agenda @rapida @leve', async ({
    page,
    humano,
    vigia,
  }) => {
    test.skip(!temConta('coordenador'), 'Sem conta de robô da coordenação neste ambiente.');
    await passo(vigia, 'entra (com a segunda etapa)', () =>
      entrarComo(page, humano, 'coordenador'),
    );
    await passo(vigia, 'abre o laboratório e passa pelas abas', async () => {
      await irPara(page, humano, /^Laboratório/, '/lab');
      await percorrerAbas(page, humano);
      await humano.rolar();
    });
    await passo(vigia, 'abre um projeto', async () => {
      await irPara(page, humano, /^Projetos/, '/lab');
      if (await abrirPrimeiroItem(page, humano)) await percorrerAbas(page, humano);
    });
    await passo(vigia, 'abre a agenda e as abas', async () => {
      await irPara(page, humano, /^Agenda/, '/agenda');
      await percorrerAbas(page, humano);
    });
    await passo(vigia, 'abre o menu da conta e fecha', async () => {
      const conta = page.getByRole('button', { name: 'Menu da conta' }).first();
      await humano.clicar(conta);
      await humano.pausa(300, 900);
      await page.keyboard.press('Escape');
    });
  });
});
