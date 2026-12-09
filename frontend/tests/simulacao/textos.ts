// O que os robôs escrevem. Frases montadas a partir do tema de cada um e do jeito de
// trabalhar: o caprichoso escreve mais, o sucinto escreve uma linha, o atrasado se desculpa.
import type { Acaso } from '../robos/humano';
import type { Bolsista } from './elenco';

const FEITOS = [
  'Avancei na atividade "{a}" e registrei os resultados no caderno do laboratório.',
  'Terminei a primeira versão de "{a}" e conferi os números com a orientação.',
  'Revisei o que estava pendente em "{a}" e corrigi dois pontos que o grupo apontou.',
  'Organizei os dados de "{a}" e montei as figuras para a próxima reunião.',
  'Li três artigos ligados a "{a}" e resumi o que muda no nosso método.',
];
const TRAVAS = [
  'O computador do laboratório ficou ocupado boa parte da semana.',
  'Faltou um dado de campo que depende de outro grupo.',
  'Tive provas na graduação e rendi menos.',
  'Um resultado não bateu com o esperado e ainda estou investigando.',
];
const PROXIMOS = [
  'Fechar "{a}" e começar a escrita.',
  'Rodar os casos que faltam em "{a}".',
  'Apresentar o andamento de "{a}" na reunião do grupo.',
];

const trocar = (frase: string, atividade: string) => frase.replace('{a}', atividade);

export function textoDoRelatorio(b: Bolsista, acaso: Acaso) {
  const atividade = acaso.um(b.tema.atividades);
  const feito = trocar(acaso.um(FEITOS), atividade);
  switch (b.jeito) {
    case 'caprichoso':
      return {
        oQueFiz: `${feito} ${trocar(acaso.um(FEITOS), acaso.um(b.tema.atividades))} Também atualizei o quadro de tarefas e deixei as referências organizadas.`,
        travou: acaso.chance(0.5) ? acaso.um(TRAVAS) : '',
        proximo: trocar(acaso.um(PROXIMOS), atividade),
        foto: true,
      };
    case 'sucinto':
      return { oQueFiz: `Segui com "${atividade}".`, travou: '', proximo: '', foto: false };
    case 'atrasado':
    case 'sumido':
      return {
        oQueFiz: `Desculpem o atraso. ${feito}`,
        travou: acaso.um(TRAVAS),
        proximo: trocar(acaso.um(PROXIMOS), atividade),
        foto: false,
      };
    default:
      return {
        oQueFiz: feito,
        travou: acaso.chance(0.3) ? acaso.um(TRAVAS) : '',
        proximo: acaso.chance(0.6) ? trocar(acaso.um(PROXIMOS), atividade) : '',
        foto: acaso.chance(0.3),
      };
  }
}

export const TAREFAS = [
  'Pedir a planilha de dados ao grupo vizinho',
  'Atualizar as figuras do relatório',
  'Marcar horário no laboratório de informática',
  'Revisar as referências',
  'Preparar os slides da reunião',
  'Conferir as unidades da tabela',
  'Escrever a seção de métodos',
];

export const COMENTARIOS_DE_AJUSTE = [
  'Detalhe melhor o que foi feito e anexe uma evidência.',
  'O percentual parece alto para o que foi descrito; confira, por favor.',
  'Faltou dizer o próximo passo.',
];

export const AVISOS = [
  {
    assunto: 'Reunião do grupo nesta semana',
    mensagem: 'Pessoal, a reunião do grupo continua na sexta às 14h. Tragam o andamento de vocês.',
  },
  {
    assunto: 'Relatórios da semana',
    mensagem:
      'Lembrete: o relatório semanal vence na sexta. Quem estiver travado, me procure antes.',
  },
  {
    assunto: 'Uso do laboratório de informática',
    mensagem:
      'O laboratório de informática estará reservado na quarta pela manhã para a aula prática.',
  },
];

export const DEMANDAS = [
  'Organizar a pasta compartilhada do laboratório',
  'Atualizar a lista de equipamentos',
  'Revisar o guia de boas práticas do grupo',
  'Preparar o material da visita técnica',
];
