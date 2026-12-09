// Um ano comprimido (ROBO_ANO=1), só no CI local (banco descartável): os 70 robôs montam os
// laboratórios com planos de janeiro a dezembro e relatórios mensais, e depois vivem os 12 meses
// em sequência. A cada mês o relógio do navegador de todos os robôs vai para o começo do mês
// seguinte: o app mostra o relatório daquele mês como "da vez", e eles fazem o que fariam.
// O banco aceita relatório de período passado (não de futuro), por isso o ano é o que acabou
// de passar. Os horários gravados pelo servidor continuam reais: o que importa aqui é o volume
// de um ano de uso e como o app se comporta enquanto os dados crescem (medidas por mês).
import { expect, test } from '@playwright/test';
import { criarAcaso, sementeDaExecucao } from '../robos/humano';
import { ANO, inicioDoAno } from './atos';
import { anotar, falhas, mesDoDiario } from './diario';
import { ELENCO } from './elenco';
import { definirMesSimulado } from './medidas';
import { emParalelo, Palco, PARALELO } from './palco';
import { montarLaboratorio, viverDia } from './roteiros';

test('um ano comprimido na vida dos laboratórios dos robôs', async ({ browser }) => {
  test.skip(!ANO, 'Só com ROBO_ANO=1 (ensaio do ano no CI local).');
  test.skip(Boolean(process.env.ROBO_BASE_URL), 'O ano comprimido só roda no CI local.');
  test.setTimeout(6 * 60 * 60_000);
  const palco = new Palco(browser);
  const acaso = criarAcaso(sementeDaExecucao());
  const inicio = inicioDoAno();
  try {
    await emParalelo(ELENCO, PARALELO, (lab) => montarLaboratorio(palco, lab));
    for (let m = 0; m < 12; m++) {
      // Dia 3 do mês seguinte, 10h em Belém: o relatório do mês m está "em aberto".
      // Nunca no futuro: com o relógio à frente, o login do navegador acha que a sessão venceu.
      const dia = new Date(
        Math.min(
          Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + m + 1, 3, 13),
          Date.now() - 60 * 60_000,
        ),
      );
      definirMesSimulado(m + 1);
      mesDoDiario(m + 1);
      await palco.ajustarRelogio(dia);
      anotar({
        robo: 'relógio',
        lab: 'todos',
        acao: `mês simulado ${m + 1} de 12`,
        detalhe: dia.toISOString().slice(0, 10),
        ok: true,
      });
      await emParalelo(ELENCO, PARALELO, (lab) =>
        viverDia(palco, lab, { acaso, diaDaSemana: dia.getUTCDay(), hoje: dia, mensal: true }),
      );
    }
  } finally {
    definirMesSimulado(null);
    mesDoDiario(null);
    await palco.encerrar();
  }
  expect(falhas.map((f) => `${f.robo}: ${f.acao} — ${f.detalhe}`)).toEqual([]);
});
