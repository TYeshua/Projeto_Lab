// Montagem dos laboratórios dos robôs, uma vez: as duas coordenações se cadastram, ativam o
// autenticador e criam o laboratório; os 14 bolsistas entram pelo convite; a coordenação
// aprova a entrada, cada bolsista escreve e envia o plano, e a coordenação revisa (pedindo
// ajustes a quem é desleixado) e homologa. Pode rodar de novo: o que já foi feito é pulado.
//
//   npm run robos:montar            (abre os navegadores: você assiste)
import { expect, test } from '@playwright/test';
import {
  ajustarPlano,
  aprovarMembros,
  criarLaboratorio,
  entrarPeloConvite,
  escreverPlano,
  revisarPlano,
} from './atos';
import { falhas } from './diario';
import { ELENCO } from './elenco';
import { fazer, Palco } from './palco';

test('montagem dos laboratórios dos robôs', async ({ browser }) => {
  test.setTimeout(4 * 60 * 60_000);
  const palco = new Palco(browser);
  try {
    for (const lab of ELENCO) {
      const coord = await palco.ator(lab.coordenacao.slug, lab.coordenacao.nome, lab);
      await fazer(coord, 'criou o laboratório e o projeto', () => criarLaboratorio(palco, coord));
      const codigo = palco.cofre.labs[lab.slug]?.convite;
      if (!codigo) continue;

      for (const b of lab.bolsistas) {
        const a = await palco.ator(b.slug, b.nome, lab, b.celular);
        await fazer(a, 'entrou pelo convite', () => entrarPeloConvite(palco, a, b, codigo));
        await palco.dispensar(b.slug);
      }
      await fazer(coord, 'aprovou os pedidos de entrada', () => aprovarMembros(palco, coord));

      for (const b of lab.bolsistas) {
        const a = await palco.ator(b.slug, b.nome, lab, b.celular);
        await fazer(a, 'escreveu o plano e enviou', () => escreverPlano(palco, a, b));
        await palco.dispensar(b.slug);
      }

      // Quem é desleixado recebe pedido de ajuste; o resto é homologado de primeira.
      const comAjuste = lab.bolsistas.filter((b) => b.jeito === 'atrasado' || b.jeito === 'sumido');
      for (const b of lab.bolsistas) {
        const decisao = comAjuste.includes(b) ? 'ajustes' : 'homologar';
        await fazer(coord, `revisou o plano de ${b.nome}`, () =>
          revisarPlano(palco, coord, b.slug, decisao),
        );
      }
      for (const b of comAjuste) {
        const a = await palco.ator(b.slug, b.nome, lab, b.celular);
        await fazer(a, 'atendeu o pedido de ajustes', () => ajustarPlano(palco, a, b));
        await palco.dispensar(b.slug);
        await fazer(coord, `homologou o plano ajustado de ${b.nome}`, () =>
          revisarPlano(palco, coord, b.slug, 'homologar'),
        );
      }
      await palco.dispensar(coord.slug);
    }
  } finally {
    await palco.encerrar();
  }
  expect(falhas.map((f) => `${f.robo}: ${f.acao} — ${f.detalhe}`)).toEqual([]);
});
