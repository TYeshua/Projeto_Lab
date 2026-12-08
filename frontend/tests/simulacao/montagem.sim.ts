// Montagem dos laboratórios dos robôs, uma vez: cada coordenação se cadastra, ativa o
// autenticador e cria o laboratório; os bolsistas entram pelo convite; a coordenação aprova a
// entrada, cada bolsista escreve e envia o plano, e a coordenação revisa (pedindo ajustes a quem
// é desleixado) e homologa. Pode rodar de novo: o que já foi feito é pulado.
//
//   npm run robos:montar            (abre os navegadores: você assiste)
import { expect, test } from '@playwright/test';
import { falhas } from './diario';
import { ELENCO } from './elenco';
import { emParalelo, Palco, PARALELO } from './palco';
import { montarLaboratorio } from './roteiros';

test('montagem dos laboratórios dos robôs', async ({ browser }) => {
  test.setTimeout(6 * 60 * 60_000);
  const palco = new Palco(browser);
  try {
    await emParalelo(ELENCO, PARALELO, (lab) => montarLaboratorio(palco, lab));
  } finally {
    await palco.encerrar();
  }
  expect(falhas.map((f) => `${f.robo}: ${f.acao} — ${f.detalhe}`)).toEqual([]);
});
