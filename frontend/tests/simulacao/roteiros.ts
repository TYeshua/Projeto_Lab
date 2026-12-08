// Os roteiros por laboratório, usados pela montagem, pela rotina diária e pelo ano comprimido.
// Cada laboratório roda num trilho próprio (emParalelo): pessoas de laboratórios diferentes
// usam o app ao mesmo tempo, como na vida real.
import type { Acaso } from '../robos/humano';
import {
  ajustarPlano,
  aprovarMembros,
  criarDemanda,
  criarLaboratorio,
  cuidarDasTarefas,
  entrarPeloConvite,
  escreverPlano,
  homologarPendentes,
  lerNotificacoes,
  marcarReuniao,
  publicarAviso,
  relatorioDaVez,
  revisarPlano,
  revisarRelatorios,
} from './atos';
import { anotar } from './diario';
import type { Jeito, Laboratorio } from './elenco';
import { fazer, type Palco } from './palco';

/** Montagem de um laboratório: coordenação, convites, entrada, planos, revisão e homologação. */
export async function montarLaboratorio(palco: Palco, lab: Laboratorio) {
  const coord = await palco.ator(lab.coordenacao.slug, lab.coordenacao.nome, lab);
  await fazer(coord, 'criou o laboratório e o projeto', () => criarLaboratorio(palco, coord));
  const codigo = palco.cofre.labs[lab.slug]?.convite;
  if (!codigo) return;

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
  const jaHomologados = new Set(palco.cofre.homologados ?? []);
  const pendentes = lab.bolsistas.filter((b) => !jaHomologados.has(b.slug));
  const comAjuste = pendentes.filter((b) => b.jeito === 'atrasado' || b.jeito === 'sumido');
  for (const b of pendentes) {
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

/** Chance de aparecer no app num dia útil (ou num mês, no ano comprimido). */
const APARECE: Record<Jeito, number> = {
  pontual: 0.9,
  caprichoso: 0.95,
  sucinto: 0.8,
  atrasado: 0.5,
  sumido: 0.15,
};

export interface Dia {
  acaso: Acaso;
  /** 0 domingo … 6 sábado (no ano comprimido, o dia simulado). */
  diaDaSemana: number;
  /** "Hoje" para datas de reunião e demanda. */
  hoje: Date;
  /** Ano comprimido: um "dia" vale um mês, então a coordenação faz mais coisas por vez. */
  mensal?: boolean;
}

/** Um dia (ou mês) de trabalho num laboratório: bolsistas primeiro, a coordenação no fim. */
export async function viverDia(palco: Palco, lab: Laboratorio, dia: Dia) {
  const { acaso, diaDaSemana, hoje, mensal } = dia;
  const fimDeSemana = !mensal && (diaDaSemana === 0 || diaDaSemana === 6);
  const ordem = [...lab.bolsistas].sort(() => acaso.numero() - 0.5);
  for (const b of ordem) {
    if (!palco.tem(b.slug)) continue;
    const chance = APARECE[b.jeito] * (fimDeSemana ? 0.2 : 1);
    if (!acaso.chance(chance)) {
      anotar({
        robo: b.nome,
        lab: lab.nome,
        acao: mensal ? 'não apareceu neste mês' : 'não apareceu hoje',
        ok: true,
      });
      continue;
    }
    const a = await palco.ator(b.slug, b.nome, lab, b.celular);
    if (await fazer(a, 'entrou no app', () => palco.entrar(a))) {
      // O atrasado só escreve em metade das vezes em que aparece.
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

  if (!palco.tem(lab.coordenacao.slug)) return;
  const c = await palco.ator(lab.coordenacao.slug, lab.coordenacao.nome, lab);
  if (await fazer(c, 'entrou no app', () => palco.entrar(c))) {
    await fazer(c, 'fila de revisão', () => revisarRelatorios(c));
    await fazer(c, 'planos que voltaram de ajuste', () => homologarPendentes(palco, c, lab));
    if (diaDaSemana === 1 || acaso.chance(mensal ? 0.6 : 0.15)) {
      await fazer(c, 'publicou um aviso', () => publicarAviso(c));
    }
    if (diaDaSemana === 3 || acaso.chance(mensal ? 0.8 : 0.1)) {
      await fazer(c, 'marcou a reunião do grupo', () => marcarReuniao(c, lab, hoje));
    }
    if (acaso.chance(mensal ? 0.4 : 0.25))
      await fazer(c, 'criou uma demanda', () => criarDemanda(c, hoje));
    if (acaso.chance(0.5)) await fazer(c, 'notificações', () => lerNotificacoes(c));
  }
  await palco.dispensar(c.slug);
}
