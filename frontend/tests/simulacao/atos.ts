// O que os robôs sabem fazer no app, sempre pela tela, como uma pessoa faria. Cada ação
// devolve um detalhe curto para o diário.
import { resolve } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { esperarSalvo } from '../e2e/helpers';
import type { Humano } from '../robos/humano';
import { abrirPrimeiroItem, irPara } from '../robos/navegar';
import { guardarCofre } from './cofre';
import type { Bolsista, Laboratorio } from './elenco';
import type { Ator, Palco } from './palco';
import { AVISOS, COMENTARIOS_DE_AJUSTE, DEMANDAS, TAREFAS, textoDoRelatorio } from './textos';

const FOTO = resolve(process.cwd(), 'tests/e2e/fixtures/foto.jpg');

/**
 * Espera o elemento aparecer (até `ms`) e diz se apareceu. `isVisible()` não espera: numa
 * homologação mais lenta, ele responde "não" enquanto a tela ainda carrega.
 * Com `quem`: quando o elemento não aparece, a espera foi o robô conferindo que não há nada a
 * fazer (não o app demorando), então conta como tempo do robô na medição.
 */
async function aparece(alvo: Locator, ms: number, quem?: Humano) {
  const inicio = Date.now();
  const apareceu = await alvo
    .first()
    .waitFor({ state: 'visible', timeout: ms })
    .then(() => true)
    .catch(() => false);
  if (!apareceu && quem) quem.sinais.tempoDoRoboMs += Date.now() - inicio;
  return apareceu;
}
/**
 * Abre uma aba (parte do plano, aba do projeto) como uma pessoa: se ela não abrir no primeiro
 * clique, clica de novo e anota o atrito. Num ensaio, um clique numa parte do plano não abriu a
 * parte e o robô ficou 20 s procurando um botão que só existia nela.
 */
async function abrirAba(humano: Humano, page: Page, nome: string | RegExp) {
  const aba = page.getByRole('tab', { name: nome });
  await humano.clicar(aba);
  const abriu = await expect(aba)
    .toHaveAttribute('aria-selected', 'true', { timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (abriu) return;
  humano.atrito(`a aba ${String(nome)} não abriu no primeiro clique`);
  await humano.clicar(aba);
  await expect(aba).toHaveAttribute('aria-selected', 'true');
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
/**
 * "Hoje" no fuso dos laboratórios dos robôs (o padrão do app, Belém). O banco compara as datas
 * do plano nesse fuso: com a data UTC, das 21h à meia-noite de Belém a data caía "no futuro".
 */
const hojeNoLab = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem' }).format(new Date());

/** Ano comprimido (ROBO_ANO=1): planos de janeiro a dezembro, relatórios mensais, vividos mês a mês. */
export const ANO = process.env.ROBO_ANO === '1';

/** O ano simulado: do primeiro dia do mês 11 meses atrás até o fim do mês atual (12 meses). */
export function inicioDoAno(): Date {
  const hoje = new Date();
  return new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 11, 1));
}

/**
 * Vigência. No ano comprimido: os 12 meses do ano simulado. Fora dele: do primeiro dia do mês
 * até 11 meses depois (o plano "já estava em andamento").
 */
function vigencia() {
  if (ANO) {
    const inicio = inicioDoAno();
    const fim = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 12, 0));
    return { inicio: iso(inicio), fim: iso(fim) };
  }
  const hoje = hojeNoLab();
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  const inicio = new Date(Date.UTC(ano, mes - 1, 1));
  const fim = new Date(Date.UTC(ano, mes - 1 + 12, 0));
  return { inicio: iso(inicio), fim: iso(fim) };
}

// ------------------------------------------------------------------ montagem

/** Coordenação: cria a conta, ativa o autenticador, cria o laboratório e gera o convite. */
export async function criarLaboratorio(palco: Palco, ator: Ator) {
  const { page, humano, lab } = ator;
  const salvo = (palco.cofre.labs[lab.slug] ??= {});
  if (salvo.convite && salvo.projetoUrl) return 'já existia';
  if (palco.tem(ator.slug)) await palco.entrar(ator);
  else {
    await palco.cadastrar(ator, 'OUTRO');
    await palco.passarPelasPortas(ator);
  }
  const nomeDoLab = page.getByLabel('Nome do laboratório');
  if (!salvo.projetoUrl) {
    if (!(await nomeDoLab.isVisible().catch(() => false))) await page.goto('/comecar');
    // Quem vai coordenar ativa o autenticador antes de ver o formulário do laboratório.
    await palco.passarPelasPortas(ator);
    await expect(nomeDoLab).toBeVisible({ timeout: 30_000 });
    await humano.ler(1500);
    await humano.digitar(nomeDoLab, lab.nome);
    await humano.digitar(
      page.getByLabel('Código do primeiro projeto (opcional)'),
      lab.projeto.codigo,
    );
    await humano.digitar(
      page.getByLabel('Título do primeiro projeto (opcional)'),
      lab.projeto.titulo,
    );
    await humano.clicar(page.getByRole('button', { name: 'Criar laboratório' }));
    await expect(page).toHaveURL(/\/lab$/, { timeout: 30_000 });
    await humano.ler();
    await humano.clicar(page.getByRole('link', { name: lab.projeto.codigo }));
    await page.waitForURL(/\/projetos\//);
    salvo.projetoUrl = new URL(page.url()).pathname;
    guardarCofre(palco.cofre);
  } else {
    await page.goto(salvo.projetoUrl);
  }
  await abrirAba(humano, page, 'Convites');
  await humano.clicar(page.getByRole('button', { name: 'Gerar link' }));
  const codigo = (
    await page.locator('code.font-mono, span.font-mono').first().textContent()
  )?.trim();
  expect(codigo).toMatch(/^[A-Za-z0-9]{12}$/);
  salvo.convite = codigo!;
  guardarCofre(palco.cofre);
  return `${lab.projeto.codigo}, convite gerado`;
}

/** Bolsista: abre o link do convite e se cadastra por ele. */
export async function entrarPeloConvite(palco: Palco, ator: Ator, b: Bolsista, codigo: string) {
  if (palco.tem(ator.slug)) return 'já tinha conta';
  await ator.page.goto(`/convite/${codigo}`);
  await ator.humano.ler(1500);
  await expect(ator.page).toHaveURL(/\/cadastro/, { timeout: 30_000 });
  await palco.cadastrar(ator, b.nivel, ator.page.url());
  await palco.passarPelasPortas(ator);
  return 'pedido de entrada enviado';
}

/** Coordenação: aprova os pedidos de entrada no projeto, um a um. */
export async function aprovarMembros(palco: Palco, ator: Ator) {
  const { page, humano, lab } = ator;
  await palco.entrar(ator);
  const aprovar = page.getByRole('button', { name: 'Aprovar', exact: true });
  let aprovados = 0;
  // Duas passadas: a segunda recarrega a página e pega quem a primeira não viu.
  for (let passada = 0; passada < 2; passada++) {
    await page.goto(palco.cofre.labs[lab.slug]!.projetoUrl!);
    // Os pedidos pendentes só aparecem depois que a lista de membros carrega (na homologação,
    // com muita gente ao mesmo tempo, isso passa de 10 s): procurar antes disso dava "0 aprovados".
    await expect(page.getByRole('heading', { name: /^Membros ativos/ })).toBeVisible({
      timeout: 60_000,
    });
    await humano.ler();
    while (aprovados < 40 && (await aparece(aprovar, 5_000, humano))) {
      await humano.clicar(aprovar.first());
      aprovados++;
      await page.waitForTimeout(1500);
    }
  }
  return `${aprovados} aprovado(s)`;
}

/** Bolsista: cria o plano, preenche as seis partes e envia para homologação. */
export async function escreverPlano(palco: Palco, ator: Ator, b: Bolsista) {
  const { page, humano } = ator;
  if (palco.cofre.planos[ator.slug]) return 'já tinha plano';
  await palco.entrar(ator);
  await humano.ler();
  const novo = page.getByRole('button', { name: 'Novo plano' });
  const pendente = page.getByText(/aguardando aprovação do coordenador/);
  await expect(novo.or(pendente).first()).toBeVisible({ timeout: 45_000 });
  if (await pendente.isVisible()) {
    throw new Error('O pedido de entrada ainda espera a aprovação da coordenação.');
  }
  await humano.clicar(novo);
  const titulo = page.getByLabel('Título provisório');
  if (await titulo.isVisible().catch(() => false)) await humano.digitar(titulo, b.tema.titulo);
  await humano.clicar(page.getByRole('button', { name: 'Criar plano' }));
  await expect(page).toHaveURL(/\/planos\/.+\/editar/, { timeout: 30_000 });
  palco.cofre.planos[ator.slug] = new URL(page.url()).pathname.replace(/\/editar$/, '');
  guardarCofre(palco.cofre);

  const aba = (nome: RegExp) => abrirAba(humano, page, nome);
  const v = vigencia();
  await aba(/1\. Dados institucionais/);
  await page.getByLabel('Início da vigência').fill(v.inicio);
  await page.getByLabel('Fim da vigência').fill(v.fim);
  await humano.digitar(page.getByLabel('Grande área'), 'Engenharias');

  await aba(/2\. Fundamentação/);
  await humano.colar(page.getByLabel('Título do plano'), b.tema.titulo);
  await humano.colar(page.getByLabel('Resumo'), b.tema.resumo);
  await humano.colar(
    page.getByLabel('Introdução'),
    `${b.tema.resumo} O tema faz parte da linha de pesquisa do laboratório.`,
  );
  await humano.colar(
    page.getByLabel('Justificativa'),
    'O laboratório já tem dados e orientação para o tema, e o resultado ajuda as aulas.',
  );

  await aba(/3\. Escopo e metas/);
  await humano.colar(page.getByLabel('Objetivo geral'), b.tema.objetivo);
  for (const [i, objetivo] of b.tema.especificos.entries()) {
    await humano.clicar(page.getByRole('button', { name: 'Adicionar objetivo' }));
    await humano.colar(page.getByLabel(`Objetivo ${i + 1}`, { exact: true }), objetivo);
  }
  await humano.clicar(page.getByRole('button', { name: 'Adicionar resultado' }));
  await humano.colar(
    page.getByLabel('Resultado 1', { exact: true }),
    'Relatório técnico com os resultados',
  );

  await aba(/4\. Metodologia/);
  await humano.clicar(page.getByRole('button', { name: 'Adicionar etapa' }));
  await humano.colar(page.getByLabel('Título da etapa').last(), b.tema.atividades[0]!);
  await page.getByLabel('Objetivo específico atendido').last().selectOption({ index: 1 });

  await aba(/5\. Cronograma/);
  for (const [i, atividade] of b.tema.atividades.entries()) {
    await humano.clicar(page.getByRole('button', { name: 'Adicionar atividade' }).first());
    await humano.colar(page.getByLabel('Título', { exact: true }).last(), atividade);
    const fim = String(Math.min(12, (i + 1) * Math.ceil(12 / b.tema.atividades.length)));
    await page.getByLabel('Mês de fim').last().selectOption(fim);
  }

  await aba(/6\. Referências/);
  await humano.clicar(page.getByRole('button', { name: 'Adicionar referência' }));
  await humano.colar(
    page.getByLabel('Referência 1', { exact: true }),
    'THOMAS, J. E. Fundamentos de engenharia de petróleo. Rio de Janeiro: Interciência, 2001.',
  );
  await esperarSalvo(page);
  await humano.clicar(page.getByRole('button', { name: 'Enviar para homologação' }));
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 60_000 });
  return b.tema.titulo;
}

/** Coordenação: abre o plano para revisar; pede ajustes ou homologa (acompanhando a partir de hoje). */
export async function revisarPlano(
  palco: Palco,
  ator: Ator,
  slugDoBolsista: string,
  decisao: 'homologar' | 'ajustes',
) {
  const { page, humano } = ator;
  const plano = palco.cofre.planos[slugDoBolsista];
  if (!plano) return 'sem plano';
  await palco.entrar(ator);
  await page.goto(`${plano}/revisar`);
  await humano.ler(3000);
  await humano.rolar(3);
  const aprovar = page.getByRole('button', { name: 'Aprovar', exact: true });
  if (!(await aparece(aprovar, 20_000, humano))) return 'nada a revisar';
  if (decisao === 'ajustes') {
    await humano.clicar(page.getByRole('button', { name: 'Pedir ajustes' }));
    await humano.digitar(
      page.getByLabel('O que precisa ser ajustado'),
      'Detalhe melhor o resumo e a metodologia.',
    );
    await humano.clicar(page.getByRole('button', { name: 'Enviar pedido de ajustes' }));
    await expect(page.getByText('Ajustes pedidos ao pesquisador.')).toBeVisible({
      timeout: 30_000,
    });
    return 'pediu ajustes';
  }
  await humano.clicar(aprovar);
  await expect(page.getByText(/Serão cobrados/)).toBeVisible({ timeout: 180_000 });
  if (ANO) {
    // Relatórios mensais, com prazo no dia 10 do mês seguinte: um por mês do ano simulado.
    await humano.clicar(page.getByLabel('Mensal'));
    await page.getByLabel('Dia do mês do prazo').fill('10');
    await humano.clicar(page.getByRole('button', { name: 'Confirmar homologação' }));
    await expect(page.getByText(/Plano homologado/)).toBeVisible({ timeout: 60_000 });
    const lista = (palco.cofre.homologados ??= []);
    if (!lista.includes(slugDoBolsista)) lista.push(slugDoBolsista);
    guardarCofre(palco.cofre);
    return 'homologou (mensal)';
  }
  await humano.clicar(page.getByLabel('Este plano já estava em andamento antes do lab-manager'));
  await page.getByLabel('Acompanhar no lab-manager a partir de').fill(hojeNoLab());
  await humano.colar(
    page.getByLabel('Justificativa').last(),
    'O plano começou no início do mês; o acompanhamento no app vale a partir de hoje.',
  );
  await humano.clicar(page.getByRole('button', { name: 'Confirmar homologação' }));
  await expect(page.getByText(/Plano homologado/)).toBeVisible({ timeout: 60_000 });
  const homologados = (palco.cofre.homologados ??= []);
  if (!homologados.includes(slugDoBolsista)) homologados.push(slugDoBolsista);
  guardarCofre(palco.cofre);
  return 'homologou';
}

/** Bolsista: atende o pedido de ajustes e reenvia. */
export async function ajustarPlano(palco: Palco, ator: Ator, b: Bolsista) {
  const { page, humano } = ator;
  await palco.entrar(ator);
  const ajustes = page.getByRole('link', { name: 'Fazer ajustes' });
  if (!(await aparece(ajustes, 15_000, humano))) return 'sem ajustes pedidos';
  await humano.clicar(ajustes);
  await humano.ler(2500);
  await abrirAba(humano, page, /2\. Fundamentação/);
  await humano.colar(
    page.getByLabel('Resumo'),
    `${b.tema.resumo} Detalhei as etapas e os critérios de avaliação, como pedido na revisão.`,
  );
  await esperarSalvo(page);
  await humano.clicar(page.getByRole('button', { name: 'Enviar para homologação' }));
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 60_000 });
  return 'reenviou o plano';
}

// ------------------------------------------------------------------ rotina

/** Bolsista: escreve (ou corrige) o relatório da vez. */
export async function relatorioDaVez(ator: Ator, b: Bolsista) {
  const { page, humano } = ator;
  await page.goto('/');
  await humano.ler();
  const corrigir = page.getByRole('link', { name: 'Corrigir e reenviar' });
  const escrever = page.getByRole('link', { name: 'Escrever relatório' });
  const corrigindo = await corrigir.isVisible().catch(() => false);
  if (!corrigindo && !(await escrever.isVisible().catch(() => false)))
    return 'nenhum relatório em aberto';
  await humano.clicar(corrigindo ? corrigir : escrever);
  await expect(page.getByLabel('O que fiz')).toBeVisible({ timeout: 30_000 });
  await humano.ler(2000);
  const texto = textoDoRelatorio(b, humano.acaso);
  if (b.jeito === 'sucinto') await humano.digitar(page.getByLabel('O que fiz'), texto.oQueFiz);
  else await humano.colar(page.getByLabel('O que fiz'), texto.oQueFiz);

  // Progresso de cada atividade do período: um pouco acima do que já estava.
  const progressos = page.getByLabel('Progresso');
  for (let i = 0; i < (await progressos.count()); i++) {
    const campo = progressos.nth(i);
    const opcoes = await campo
      .locator('option')
      .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    const atual = await campo.inputValue();
    const acima = opcoes.filter((o) => Number(o) > Number(atual || 0));
    if (acima.length) {
      await campo.selectOption(acima[Math.min(acima.length - 1, humano.acaso.inteiro(0, 2))]!);
    }
  }
  if (texto.travou) await humano.colar(page.getByLabel('O que travou (opcional)'), texto.travou);
  if (texto.proximo) await humano.colar(page.getByLabel('Próximo passo (opcional)'), texto.proximo);
  if (texto.foto) {
    await page.getByLabel('Tirar foto ou escolher imagem').setInputFiles(FOTO);
    await expect(page.getByText(/Enviada ·/)).toBeVisible({ timeout: 60_000 });
  }
  await humano.rolar(2);
  if (corrigindo) {
    await humano.clicar(page.getByRole('button', { name: 'Reenviar relatório' }));
    await expect(page.getByText('Relatório reenviado para revisão.')).toBeVisible({
      timeout: 30_000,
    });
    return 'corrigiu e reenviou o relatório';
  }
  await humano.clicar(page.getByRole('button', { name: 'Enviar relatório' }));
  await expect(page.getByText('Relatório enviado com sucesso.')).toBeVisible({ timeout: 30_000 });
  return texto.foto ? 'enviou o relatório com foto' : 'enviou o relatório';
}

/** Bolsista: mexe no quadro de tarefas do plano (cria uma, conclui outra). */
export async function cuidarDasTarefas(palco: Palco, ator: Ator) {
  const { page, humano } = ator;
  const plano = palco.cofre.planos[ator.slug];
  if (!plano) return 'sem plano';
  await page.goto(plano);
  await humano.ler(1500);
  // No celular, os atalhos do cabeçalho ficam na folha "Mais ações".
  const tarefas = page.getByRole('link', { name: 'Tarefas', exact: true });
  if (!(await tarefas.isVisible().catch(() => false))) {
    humano.atrito('"Tarefas" escondido em "Mais ações" no cabeçalho');
    await humano.clicar(page.getByRole('button', { name: 'Mais ações' }));
    await humano.clicar(
      page.getByRole('dialog').getByRole('link', { name: 'Tarefas', exact: true }),
    );
  } else {
    await humano.clicar(tarefas);
  }
  await expect(page.getByRole('heading', { name: 'A fazer' })).toBeVisible({ timeout: 30_000 });
  const feito: string[] = [];
  if (humano.acaso.chance(0.6)) {
    const titulo = humano.acaso.um(TAREFAS);
    await humano.clicar(page.getByRole('button', { name: 'Adicionar tarefa em A fazer' }));
    await humano.digitar(page.getByLabel('Nova tarefa em A fazer'), titulo);
    await humano.clicar(page.getByRole('button', { name: 'Adicionar', exact: true }));
    await expect(page.getByRole('article', { name: titulo }).first()).toBeVisible({
      timeout: 30_000,
    });
    feito.push(`criou "${titulo}"`);
  }
  const concluir = page.getByRole('button', { name: /^Concluir "/ });
  const n = await concluir.count();
  if (n > 0 && humano.acaso.chance(0.5)) {
    const alvo = concluir.nth(humano.acaso.inteiro(0, n - 1));
    const nome = (await alvo.getAttribute('aria-label'))?.replace(/^Concluir /, '') ?? '';
    await humano.clicar(alvo);
    feito.push(`concluiu ${nome}`);
  }
  return feito.join('; ') || 'só olhou o quadro';
}

/** Qualquer um: lê as notificações e marca uma como lida. */
export async function lerNotificacoes(ator: Ator) {
  const { page, humano } = ator;
  await irPara(page, humano, /^Notificações/, '/notificacoes');
  const marcar = page.getByRole('button', { name: /^Marcar como lida/ });
  const n = await marcar.count();
  if (n === 0) return 'nada novo';
  await humano.clicar(marcar.first());
  return `${n} não lida(s); marcou uma`;
}

/** Coordenação: passa pela fila de revisão, validando ou pedindo ajuste. */
export async function revisarRelatorios(ator: Ator) {
  const { page, humano } = ator;
  let validados = 0;
  let ajustes = 0;
  for (let i = 0; i < 12; i++) {
    await page.goto('/revisoes');
    await humano.ler(1200);
    const lista = page.getByRole('list', { name: 'Relatórios aguardando revisão' });
    const vazia = page.getByText('Fila vazia', { exact: true });
    // Espera a fila carregar: ou a lista, ou o aviso de fila vazia.
    if (!(await aparece(lista.or(vazia), 20_000))) break;
    if (await vazia.isVisible()) break;
    if (!(await abrirPrimeiroItem(page, humano, 'Relatórios aguardando revisão'))) break;
    await humano.rolar(2);
    if (humano.acaso.chance(0.15)) {
      await humano.digitar(
        page.getByLabel('Comentário para o pesquisador'),
        humano.acaso.um(COMENTARIOS_DE_AJUSTE),
      );
      await humano.clicar(page.getByRole('button', { name: 'Pedir ajuste' }));
      ajustes++;
    } else {
      await humano.clicar(page.getByRole('button', { name: 'Validar' }));
      validados++;
    }
    await page.waitForTimeout(1500);
  }
  return `${validados} validado(s), ${ajustes} devolvido(s) para ajuste`;
}

/** Coordenação: publica um aviso para o laboratório. */
export async function publicarAviso(ator: Ator) {
  const { page, humano } = ator;
  const aviso = humano.acaso.um(AVISOS);
  await irPara(page, humano, /^Agenda/, '/agenda');
  await humano.clicar(page.getByRole('button', { name: 'Agendar ou avisar' }));
  await humano.clicar(page.getByRole('menuitem', { name: 'Enviar aviso' }));
  const dialogo = page.getByRole('dialog', { name: 'Enviar aviso' });
  await humano.digitar(dialogo.getByLabel('Assunto'), aviso.assunto);
  await humano.colar(dialogo.getByLabel('Mensagem'), aviso.mensagem);
  await humano.clicar(dialogo.getByRole('button', { name: 'Enviar aviso' }));
  await expect(dialogo).toBeHidden({ timeout: 30_000 });
  return aviso.assunto;
}

/** Coordenação: cria uma demanda para o laboratório. */
export async function criarDemanda(ator: Ator, hoje = new Date()) {
  const { page, humano } = ator;
  const titulo = humano.acaso.um(DEMANDAS);
  await irPara(page, humano, /^Agenda/, '/agenda');
  await humano.clicar(page.getByRole('button', { name: 'Nova demanda' }));
  const dialogo = page.getByRole('dialog', { name: 'Nova demanda' });
  await humano.digitar(dialogo.getByLabel('Título da demanda'), titulo);
  const prazo = new Date(hoje.getTime() + 7 * 86_400_000);
  await dialogo.getByLabel('Prazo').fill(iso(prazo));
  await humano.clicar(dialogo.getByRole('button', { name: 'Salvar demanda' }));
  await expect(dialogo).toBeHidden({ timeout: 30_000 });
  return titulo;
}

/** Coordenação: marca a reunião do grupo para a próxima sexta, às 14h. */
export async function marcarReuniao(ator: Ator, lab: Laboratorio, hoje = new Date()) {
  const { page, humano } = ator;
  await irPara(page, humano, /^Agenda/, '/agenda');
  await humano.clicar(page.getByRole('button', { name: 'Agendar ou avisar' }));
  await humano.clicar(page.getByRole('menuitem', { name: 'Marcar reunião ou apresentação' }));
  const dialogo = page.getByRole('dialog', { name: 'Marcar reunião ou apresentação' });
  const sexta = new Date(hoje);
  sexta.setDate(sexta.getDate() + ((5 - sexta.getDay() + 7) % 7 || 7));
  await humano.digitar(dialogo.getByLabel('Título'), `Reunião do grupo — ${lab.projeto.codigo}`);
  await dialogo.getByLabel('Data').fill(iso(sexta));
  await dialogo.getByLabel('Início').fill('14:00');
  await humano.clicar(dialogo.getByRole('button', { name: 'Agendar compromisso' }));
  await expect(dialogo).toBeHidden({ timeout: 30_000 });
  return `sexta ${iso(sexta)}, 14h`;
}

/** Coordenação: homologa os planos que voltaram dos ajustes. */
export async function homologarPendentes(palco: Palco, ator: Ator, lab: Laboratorio) {
  const feitos: string[] = [];
  // Só os planos que ainda não foram homologados (como a coordenação veria na fila).
  const jaFeitos = new Set(palco.cofre.homologados ?? []);
  for (const b of lab.bolsistas.filter((x) => !jaFeitos.has(x.slug))) {
    const r = await revisarPlano(palco, ator, b.slug, 'homologar').catch(() => 'falhou');
    if (r === 'homologou') feitos.push(b.nome);
    // Plano que não estava esperando decisão: não precisa abrir de novo amanhã.
    if (r === 'nada a revisar') {
      (palco.cofre.homologados ??= []).push(b.slug);
      guardarCofre(palco.cofre);
    }
  }
  return feitos.length ? `homologou: ${feitos.join(', ')}` : 'nenhum plano pendente';
}
