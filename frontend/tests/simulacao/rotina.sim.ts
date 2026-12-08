// Um dia na vida dos laboratórios dos robôs. Cada bolsista aparece (ou não) conforme o jeito
// dele; quem aparece escreve o relatório da vez, mexe nas tarefas e lê as notificações. No fim
// do dia a coordenação passa pela fila de revisão, homologa o que voltou de ajuste e, conforme
// o dia, publica aviso, marca reunião ou cria demanda.
//
//   npm run robos:rotina            (na sua máquina, com os navegadores abertos)
//   no GitHub Actions: toda manhã (workflow simulacao)
import { expect, test } from '@playwright/test';
import { criarAcaso, sementeDaExecucao } from '../robos/humano';
import {
  criarDemanda,
  cuidarDasTarefas,
  homologarPendentes,
  lerNotificacoes,
  marcarReuniao,
  publicarAviso,
  relatorioDaVez,
  revisarRelatorios,
} from './atos';
import { anotar, falhas } from './diario';
import { ELENCO, type Jeito } from './elenco';
import { fazer, Palco } from './palco';

/** Chance de aparecer no app num dia útil. */
const APARECE: Record<Jeito, number> = {
  pontual: 0.9,
  caprichoso: 0.95,
  sucinto: 0.8,
  atrasado: 0.5,
  sumido: 0.15,
};

test('um dia na vida dos laboratórios dos robôs', async ({ browser }) => {
  test.setTimeout(3 * 60 * 60_000);
  const palco = new Palco(browser);
  const acaso = criarAcaso(sementeDaExecucao());
  const diaDaSemana = new Date().getDay(); // 0 domingo … 6 sábado
  const fimDeSemana = diaDaSemana === 0 || diaDaSemana === 6;
  try {
    for (const lab of ELENCO) {
      // Bolsistas, cada dia numa ordem.
      const ordem = [...lab.bolsistas].sort(() => acaso.numero() - 0.5);
      for (const b of ordem) {
        if (!palco.tem(b.slug)) continue;
        const chance = APARECE[b.jeito] * (fimDeSemana ? 0.2 : 1);
        if (!acaso.chance(chance)) {
          anotar({ robo: b.nome, lab: lab.nome, acao: 'não apareceu hoje', ok: true });
          continue;
        }
        const a = await palco.ator(b.slug, b.nome, lab, b.celular);
        if (await fazer(a, 'entrou no app', () => palco.entrar(a))) {
          // O atrasado só escreve em metade dos dias em que aparece.
          if (b.jeito !== 'atrasado' || acaso.chance(0.5)) {
            await fazer(a, 'relatório da vez', () => relatorioDaVez(a, b));
          }
          if (acaso.chance(b.jeito === 'caprichoso' ? 0.9 : 0.45)) {
            await fazer(a, 'quadro de tarefas', () => cuidarDasTarefas(palco, a));
          }
          if (acaso.chance(0.6)) await fazer(a, 'notificações', () => lerNotificacoes(a));
        }
        await palco.dispensar(b.slug);
      }

      // Coordenação, no fim do dia.
      if (!palco.tem(lab.coordenacao.slug)) continue;
      const c = await palco.ator(lab.coordenacao.slug, lab.coordenacao.nome, lab);
      if (await fazer(c, 'entrou no app', () => palco.entrar(c))) {
        await fazer(c, 'fila de revisão', () => revisarRelatorios(c));
        await fazer(c, 'planos que voltaram de ajuste', () => homologarPendentes(palco, c, lab));
        if (diaDaSemana === 1 || acaso.chance(0.15)) {
          await fazer(c, 'publicou um aviso', () => publicarAviso(c));
        }
        if (diaDaSemana === 3 || acaso.chance(0.1)) {
          await fazer(c, 'marcou a reunião do grupo', () => marcarReuniao(c, lab));
        }
        if (acaso.chance(0.25)) await fazer(c, 'criou uma demanda', () => criarDemanda(c));
        if (acaso.chance(0.5)) await fazer(c, 'notificações', () => lerNotificacoes(c));
      }
      await palco.dispensar(c.slug);
    }
  } finally {
    await palco.encerrar();
  }
  expect(falhas.map((f) => `${f.robo}: ${f.acao} — ${f.detalhe}`)).toEqual([]);
});
