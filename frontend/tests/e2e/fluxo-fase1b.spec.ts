import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  ativarDuasEtapas,
  cadastrar,
  entrar,
  esperarSalvo,
  hasSupabaseEnvConfigured,
  sair,
  semViolacoesGraves,
} from './helpers';

// Fluxo completo da Fase 1B contra o Supabase local (supabase start).
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes da Fase 1B precisam do Supabase local (supabase start).',
);

const FIXTURE_FOTO = resolve(process.cwd(), 'tests/e2e/fixtures/foto.jpg');
const sufixo = `1b-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const coord = { nome: 'Coordenadora 1B', email: `coord-${sufixo}@teste.local` };
const pesq = { nome: 'Pesquisador 1B', email: `pesq-${sufixo}@teste.local` };
const estado: { planoId?: string; planoUrl?: string } = {};

function isoDiasOffset(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

async function abrirAba(page: Page, nome: RegExp) {
  await page.getByRole('tab', { name: nome }).click();
}

async function prepararPlanoAprovadoComPrazoAberto(page: Page) {
  // 1. Coordenadora cria conta, laboratório, projeto e convite
  await cadastrar(page, coord.nome, coord.email);
  await expect(page).toHaveURL(/\/comecar/);
  await ativarDuasEtapas(page, coord.email);
  await page.getByLabel('Nome do laboratório').fill('Laboratório Fase 1B');
  await page.getByLabel('Código do primeiro projeto (opcional)').fill('PRO-1B');
  await page.getByLabel('Título do primeiro projeto (opcional)').fill('Projeto Relatórios 1B');
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await expect(page).toHaveURL(/\/lab$/);
  await page.getByRole('link', { name: 'PRO-1B' }).click();
  const projetoUrl = page.url();
  await page.getByRole('tab', { name: 'Convites' }).click();
  await page.getByRole('button', { name: 'Gerar link' }).click();
  const codigo =
    (await page.locator('code.font-mono, span.font-mono').first().textContent())?.trim() ?? '';
  expect(codigo).toMatch(/^[A-Za-z0-9]{12}$/);
  await sair(page);

  // 2. Pesquisador entra pelo convite
  await page.goto(`/convite/${codigo}`);
  await expect(page).toHaveURL(/\/cadastro/);
  await cadastrar(page, pesq.nome, pesq.email);
  await expect(page.getByText(/Aguardando aprovação do coordenador/)).toBeVisible({
    timeout: 20_000,
  });
  await sair(page);

  // 3. Coordenadora aprova membro
  await entrar(page, coord.email);
  await page.goto(projetoUrl);
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText('Membros ativos (1)')).toBeVisible();
  await sair(page);

  // 4. Pesquisador cria plano com início 21 dias atrás (garante prazos já abertos!) e envia
  await entrar(page, pesq.email);
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/editar/);
  estado.planoUrl = page.url().replace(/\/editar$/, '');
  estado.planoId = estado.planoUrl.split('/').pop();

  await abrirAba(page, /1\. Dados institucionais/);
  await page.getByLabel('Início da vigência').fill(isoDiasOffset(-21));
  await page.getByLabel('Fim da vigência').fill(isoDiasOffset(60));

  await abrirAba(page, /2\. Fundamentação/);
  await page.getByLabel('Título do plano').fill('Plano de testes para relatórios 1B');
  await page.getByLabel('Resumo').fill('Avaliar fluxo de relatórios periódicos com imagens.');

  await abrirAba(page, /3\. Escopo e metas/);
  await page.getByLabel('Objetivo geral').fill('Validar entregas periódicas e revisão.');
  await page.getByRole('button', { name: 'Adicionar objetivo' }).click();
  await page.getByLabel('Objetivo 1', { exact: true }).fill('Executar experimentos iniciais');
  await page.getByRole('button', { name: 'Adicionar resultado' }).click();
  await page.getByLabel('Resultado 1', { exact: true }).fill('Relatório validado com imagem');

  await abrirAba(page, /4\. Metodologia/);
  await page.getByRole('button', { name: 'Adicionar etapa' }).click();
  await page.getByLabel('Título da etapa').fill('Execução experimental');
  await page.getByLabel('Objetivo específico atendido').selectOption({ index: 1 });

  await abrirAba(page, /5\. Cronograma/);
  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Coleta de evidências em bancada');
  await page.getByLabel('Mês de fim').selectOption('3');

  await abrirAba(page, /6\. Referências/);
  await page.getByRole('button', { name: 'Adicionar referência' }).click();
  await page
    .getByLabel('Referência 1', { exact: true })
    .fill('REFERENCIA, B. Metodologia experimental. 2025.');

  await esperarSalvo(page);
  await page.getByRole('button', { name: 'Enviar para homologação' }).click();
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // 5. Coordenadora homologa o plano (semanal, sexta-feira)
  await entrar(page, coord.email);
  await page.goto(`${estado.planoUrl}/revisar`);
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText(/Serão cobrados/)).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Confirmar homologação' }).click();
  await expect(page.getByText('Plano homologado (versão 1).')).toBeVisible({ timeout: 20_000 });
  await sair(page);
}

test('T-FE-1B-06, 07 e 09: fluxo completo do relatório com imagem, acessibilidade (axe) e tempo < 60s', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await prepararPlanoAprovadoComPrazoAberto(page);

  // Pesquisador abre "Relatório da vez" e cronometra do clique até o envio (T-FE-1B-09)
  await entrar(page, pesq.email);
  await expect(page.getByText('Relatório da vez')).toBeVisible({ timeout: 20_000 });

  const inicioMedicao = Date.now();
  await page.getByRole('link', { name: 'Escrever relatório' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/relatorios\/.+/);

  // T-FE-1B-07: acessibilidade no formulário do relatório
  await semViolacoesGraves(page, 'formulário do relatório');

  await page.getByLabel('O que fiz').fill('Executei os ensaios iniciais e registrei a foto.');
  await page.getByLabel('Progresso').first().selectOption('60');
  await page.getByLabel('Tirar foto ou escolher imagem').setInputFiles(FIXTURE_FOTO);
  await expect(page.getByText(/Enviada ·/)).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Enviar relatório' }).click();
  await expect(page.getByText('Relatório enviado com sucesso.')).toBeVisible({ timeout: 20_000 });
  const duracaoMs = Date.now() - inicioMedicao;
  expect(duracaoMs, 'T-FE-1B-09: preenchimento mínimo deve terminar em menos de 60 s').toBeLessThan(
    60_000,
  );
  await sair(page);

  // Coordenadora (supervisora) abre /revisoes, verifica acessibilidade, abre galeria e pede ajuste
  await entrar(page, coord.email);
  await page.getByRole('link', { name: /Fila de revisão/ }).click();
  await expect(page).toHaveURL(/\/revisoes$/);
  await semViolacoesGraves(page, 'fila de revisão (/revisoes)');

  await page
    .getByRole('list', { name: 'Relatórios aguardando revisão' })
    .getByRole('link')
    .first()
    .click();
  await expect(page).toHaveURL(/\/revisoes\/.+/);
  await expect(page.getByAltText(/Evidência 1/)).toBeVisible({ timeout: 20_000 });
  await semViolacoesGraves(page, 'tela de revisão do relatório');

  // Abre a galeria acessível e verifica axe com modal aberto + fechamento por Esc
  await page
    .getByRole('button', { name: /Ampliar imagem/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await semViolacoesGraves(page, 'galeria aberta (modal)');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.getByLabel('Comentário para o pesquisador').fill('Informe o percentual atualizado.');
  await page.getByRole('button', { name: 'Pedir ajuste' }).click();
  await expect(page.getByText('Fila vazia', { exact: true })).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Pesquisador vê comentário, edita para 70% e reenvia
  await entrar(page, pesq.email);
  await page.getByRole('link', { name: 'Corrigir e reenviar' }).click();
  await expect(page.getByText('Informe o percentual atualizado.')).toBeVisible({ timeout: 20_000 });
  await page
    .getByLabel('O que fiz')
    .fill('Executei os ensaios iniciais, registrei a foto e consolidei 70% da atividade.');
  await page.getByLabel('Progresso').first().selectOption('70');
  await page.getByRole('button', { name: 'Reenviar relatório' }).click();
  await expect(page.getByText('Relatório reenviado para revisão.')).toBeVisible({
    timeout: 20_000,
  });
  await sair(page);

  // Coordenadora vê selo "Reenviado" na fila e valida o relatório
  await entrar(page, coord.email);
  await page.goto('/revisoes');
  await expect(page.getByText('Reenviado', { exact: true })).toBeVisible({ timeout: 20_000 });
  await page
    .getByRole('list', { name: 'Relatórios aguardando revisão' })
    .getByRole('link')
    .first()
    .click();
  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByText('Fila vazia', { exact: true })).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Pesquisador confere "Validado" na lista de prazos e 70% de progresso validado no plano
  await entrar(page, pesq.email);
  await page.goto(`${estado.planoUrl}/relatorios`);
  await expect(page.getByText(/Validado/).first()).toBeVisible({
    timeout: 20_000,
  });

  await page.goto(estado.planoUrl as string);
  await expect(page.getByText('Progresso validado')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('70%')).toBeVisible({ timeout: 20_000 });

  // Fase 2A (Bloco D): relatório geral com o relatório validado, a imagem e as revisões
  await page.getByRole('link', { name: 'Relatório geral' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/relatorio-geral$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
  const linha = page.getByRole('article').first();
  await expect(
    linha.getByText(
      'Executei os ensaios iniciais, registrei a foto e consolidei 70% da atividade.',
    ),
  ).toBeVisible();
  await expect(linha.getByText(/Informe o percentual atualizado/)).toBeVisible();
  await expect(linha.getByRole('img')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Imprimir ou salvar PDF' })).toBeEnabled();
  await semViolacoesGraves(page, 'relatório geral do plano');
  // O relatório é um documento sem o shell: volta ao plano para sair da conta.
  await page.getByRole('link', { name: 'Voltar ao plano' }).click();

  // Fase 2A (Bloco C): o bolsista organiza o quadro do próprio plano
  await page.getByRole('link', { name: 'Tarefas', exact: true }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/tarefas$/);
  await expect(page.getByRole('heading', { name: 'A fazer' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Concluir uma tarefa não é entrega/)).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar tarefa em A fazer' }).click();
  await page.getByLabel('Nova tarefa em A fazer').fill('Pedir a cotação do reagente');
  await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  const cartao = page.getByRole('article', { name: 'Pedir a cotação do reagente' });
  await expect(cartao).toBeVisible({ timeout: 20_000 });
  await cartao.getByRole('button', { name: 'Concluir "Pedir a cotação do reagente"' }).click();
  await expect(
    cartao.getByRole('button', { name: 'Reabrir "Pedir a cotação do reagente"' }),
  ).toBeVisible({ timeout: 20_000 });
  await semViolacoesGraves(page, 'quadro de tarefas do plano');
  await sair(page);
});

test('T-FE-1B-08: formulário do relatório em 360×740 sem rolagem horizontal e ações >= 44 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrar(page, pesq.email);
  await page.goto(`${estado.planoUrl}/relatorios`);
  await page.getByRole('link', { name: 'Escrever relatório' }).first().click();
  await expect(page).toHaveURL(/\/planos\/.+\/relatorios\/.+/);

  const larguras = await page.evaluate(() => ({
    pagina: document.documentElement.scrollWidth,
    janela: document.documentElement.clientWidth,
  }));
  expect(larguras.pagina, 'rolagem horizontal no formulário em 360×740').toBeLessThanOrEqual(
    larguras.janela,
  );

  const botoesPrincipais = [
    page.locator('button', { hasText: 'Tirar foto ou escolher imagem' }),
    page.getByRole('button', { name: 'Atividade fora do plano' }),
    page.getByRole('button', { name: 'Enviar relatório' }),
  ];

  for (const botao of botoesPrincipais) {
    const box = await botao.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});
