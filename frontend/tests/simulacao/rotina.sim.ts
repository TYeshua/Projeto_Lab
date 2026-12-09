// Um dia na vida dos laboratórios dos robôs. Cada bolsista aparece (ou não) conforme o jeito
// dele; quem aparece escreve o relatório da vez, mexe nas tarefas e lê as notificações. No fim
// do dia a coordenação passa pela fila de revisão, homologa o que voltou de ajuste e, conforme
// o dia, publica aviso, marca reunião ou cria demanda.
//
//   npm run robos:rotina            (na sua máquina, com os navegadores abertos)
//   no GitHub Actions: toda manhã (workflow simulacao)
import { expect, test } from '@playwright/test';
import { criarAcaso, sementeDaExecucao } from '../robos/humano';
import { falhas } from './diario';
import { ELENCO } from './elenco';
import { emParalelo, Palco, PARALELO } from './palco';
import { viverDia } from './roteiros';

test('um dia na vida dos laboratórios dos robôs', async ({ browser }) => {
  test.setTimeout(5 * 60 * 60_000);
  const palco = new Palco(browser);
  const acaso = criarAcaso(sementeDaExecucao());
  const hoje = new Date();
  try {
    await emParalelo(ELENCO, PARALELO, (lab) =>
      viverDia(palco, lab, { acaso, diaDaSemana: hoje.getDay(), hoje }),
    );
  } finally {
    await palco.encerrar();
  }
  expect(falhas.map((f) => `${f.robo}: ${f.acao} — ${f.detalhe}`)).toEqual([]);
});
