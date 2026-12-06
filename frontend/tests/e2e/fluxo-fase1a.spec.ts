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

// Fluxo completo da Fase 1A contra o Supabase local (supabase start).
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const sufixo = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const coord = { nome: 'Coordenadora Teste', email: `coord-${sufixo}@teste.local` };
const pesq = { nome: 'Pesquisador Teste', email: `pesq-${sufixo}@teste.local` };
const estado: { projetoUrl?: string; planoUrl?: string; codigo?: string } = {};

async function abrirAba(page: Page, nome: RegExp) {
  await page.getByRole('tab', { name: nome }).click();
}

async function preencherPlanoMinimo(page: Page) {
  await abrirAba(page, /1\. Dados institucionais/);
  await page.getByLabel('Início da vigência').fill('2026-09-01');
  await page.getByLabel('Fim da vigência').fill('2027-08-31');

  await abrirAba(page, /2\. Fundamentação/);
  await page.getByLabel('Título do plano').fill('Simulador de perfuração para ensino');
  await page.getByLabel('Resumo').fill('Construir um simulador web simples.');

  await abrirAba(page, /3\. Escopo e metas/);
  await page.getByLabel('Objetivo geral').fill('Desenvolver um simulador web de perfuração.');
  await page.getByRole('button', { name: 'Adicionar objetivo' }).click();
  await page.getByLabel('Objetivo 1', { exact: true }).fill('Revisar a literatura de hidráulica');
  await page.getByRole('button', { name: 'Adicionar resultado' }).click();
  await page.getByLabel('Resultado 1', { exact: true }).fill('Protótipo funcional');

  await abrirAba(page, /4\. Metodologia/);
  await page.getByRole('button', { name: 'Adicionar etapa' }).click();
  await page.getByLabel('Título da etapa').fill('Levantamento bibliográfico');
  await page.getByLabel('Objetivo específico atendido').selectOption({ index: 1 });

  await abrirAba(page, /5\. Cronograma/);
  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Leitura dirigida');
  await page.getByLabel('Mês de fim').selectOption('12');

  // Fase 2A (Bloco B): no Gantt, um marco pelo formulário, movido uma semana pelo teclado.
  await page.getByRole('tab', { name: 'Gantt' }).click();
  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  const novaAtividade = page.getByRole('dialog', { name: 'Nova atividade' });
  await novaAtividade.getByLabel('Título').fill('Seminário de meio de vigência');
  await novaAtividade.getByLabel(/É um marco/).check();
  await novaAtividade.getByLabel('Data do marco').fill('2027-03-15');
  await novaAtividade.getByRole('button', { name: 'Adicionar atividade' }).click();
  const marco = page.getByRole('button', {
    name: /Seminário de meio de vigência, Macro: marco em/,
  });
  await expect(marco).toHaveAccessibleName(/marco em 15 mar\./);
  await marco.press('ArrowRight');
  await expect(marco).toHaveAccessibleName(/marco em 22 mar\./);
  await semViolacoesGraves(page, 'Gantt do cronograma no editor');
  await page.getByRole('tab', { name: 'Grade' }).click();

  await abrirAba(page, /6\. Referências/);
  await page.getByRole('button', { name: 'Adicionar referência' }).click();
  await page
    .getByLabel('Referência 1', { exact: true })
    .fill('AUTOR, A. Hidráulica de perfuração. 2020.');
}

test('T-FE-1A-05: fluxo completo do convite à homologação', async ({ page }) => {
  test.setTimeout(240_000);

  // Coordenadora cria conta, laboratório e projeto, e gera um convite
  await cadastrar(page, coord.nome, coord.email);
  await expect(page).toHaveURL(/\/comecar/);
  await ativarDuasEtapas(page, coord.email);
  await page.getByLabel('Nome do laboratório').fill('Laboratório de Testes');
  await page.getByLabel('Código do primeiro projeto (opcional)').fill('PRO-E2E');
  await page.getByLabel('Título do primeiro projeto (opcional)').fill('Projeto de ponta a ponta');
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await expect(page).toHaveURL(/\/lab$/);
  await page.getByRole('link', { name: 'PRO-E2E' }).click();
  estado.projetoUrl = page.url();
  await page.getByRole('tab', { name: 'Convites' }).click();
  await page.getByRole('button', { name: 'Gerar link' }).click();
  const codigo =
    (await page.locator('code.font-mono, span.font-mono').first().textContent())?.trim() ?? '';
  expect(codigo).toMatch(/^[A-Za-z0-9]{12}$/);
  estado.codigo = codigo;
  await sair(page);

  // Pesquisador entra pelo link e se cadastra; o convite é aceito sozinho
  await page.goto(`/convite/${codigo}`);
  await expect(page).toHaveURL(/\/cadastro/);
  await cadastrar(page, pesq.nome, pesq.email);
  await expect(page.getByText(/Aguardando aprovação do coordenador/)).toBeVisible({
    timeout: 20_000,
  });
  await sair(page);

  // Coordenadora aprova o pedido
  await entrar(page, coord.email);
  await page.goto(estado.projetoUrl);
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText('Membros ativos (1)')).toBeVisible();
  await sair(page);

  // Pesquisador cria e preenche o plano, e envia
  await entrar(page, pesq.email);
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/editar/);
  estado.planoUrl = page.url().replace(/\/editar$/, '');
  await preencherPlanoMinimo(page);
  await esperarSalvo(page);
  await page.getByRole('button', { name: 'Enviar para homologação' }).click();
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Coordenadora pede ajustes
  await entrar(page, coord.email);
  await page.goto(`${estado.planoUrl}/revisar`);
  await page.getByRole('button', { name: 'Pedir ajustes' }).click();
  await page.getByLabel('O que precisa ser ajustado').fill('Detalhe melhor o resumo.');
  await page.getByRole('button', { name: 'Enviar pedido de ajustes' }).click();
  await expect(page.getByText('Ajustes pedidos ao pesquisador.')).toBeVisible();
  await sair(page);

  // Pesquisador corrige e reenvia
  await entrar(page, pesq.email);
  await page.getByRole('link', { name: 'Fazer ajustes' }).click();
  await expect(page.getByText('Detalhe melhor o resumo.')).toBeVisible();
  await abrirAba(page, /2\. Fundamentação/);
  await page
    .getByLabel('Resumo')
    .fill('Construir um simulador web simples para o ensino de hidráulica de poço.');
  await esperarSalvo(page);
  await page.getByRole('button', { name: 'Enviar para homologação' }).click();
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // Coordenadora homologa: semanal, sexta-feira
  await entrar(page, coord.email);
  await page.goto(`${estado.planoUrl}/revisar`);
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText(/Serão cobrados/)).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Confirmar homologação' }).click();
  await expect(page.getByText('Plano homologado (versão 1).')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/relatórios previstos/)).toBeVisible();
  await semViolacoesGraves(page, 'página do plano homologado');

  // Fase 2A (Bloco E): a coordenação cadastra a bolsa com valor mensal.
  await page.goto(estado.planoUrl!);
  await page.getByRole('button', { name: 'Cadastrar bolsa' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Cadastrar bolsa' });
  await dialogo.getByLabel('Início').fill('2026-09-01');
  await dialogo.getByLabel('Fim').fill('2027-08-31');
  await dialogo.getByLabel('Valor mensal em R$ (opcional)').fill('700,00');
  await dialogo.getByRole('button', { name: 'Salvar bolsa' }).click();
  await expect(page.getByText(/total previsto/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('R$ 8.400,00')).toBeVisible();
  await semViolacoesGraves(page, 'bolsa no plano (coordenação)');

  await page.goto(estado.projetoUrl);
  await semViolacoesGraves(page, '/lab/projetos/:id');
  await sair(page);

  // O bolsista vê a própria bolsa, sem o valor.
  await entrar(page, pesq.email);
  await page.goto(estado.planoUrl!);
  await expect(page.getByRole('heading', { name: 'Bolsa' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('12 meses', { exact: false })).toBeVisible();
  await expect(page.getByText(/R\$/)).toHaveCount(0);
  await sair(page);
});

test('T-FE-1A-06: o editor continua editável enquanto o motor Python carrega', async ({ page }) => {
  await page.route('**/pyodide/**', async (route) => {
    await new Promise((r) => setTimeout(r, 15_000));
    await route.continue();
  });
  await entrar(page, pesq.email);
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page).toHaveURL(/\/editar$/);
  await expect(page.getByText(/Verificando…/)).toBeVisible();
  await abrirAba(page, /2\. Fundamentação/);
  await page.getByLabel('Título do plano').fill('Plano editado sem o motor');
  await expect(page.getByLabel('Título do plano')).toHaveValue('Plano editado sem o motor');
  await esperarSalvo(page);
  await expect(page.getByText(/Verificando…/)).toBeVisible();
});

test('T-FE-1A-07b e 08: editor acessível e sem rolagem horizontal em 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrar(page, pesq.email);
  await semViolacoesGraves(page, 'início do pesquisador');
  await page.getByRole('link', { name: 'Continuar' }).first().click();
  await expect(page).toHaveURL(/\/editar$/);
  for (const aba of [/1\./, /2\./, /3\./, /4\./, /5\./, /6\./]) {
    await page.getByRole('tab', { name: aba }).click();
    const larguras = await page.evaluate(() => ({
      pagina: document.documentElement.scrollWidth,
      janela: document.documentElement.clientWidth,
    }));
    expect(larguras.pagina, `rolagem horizontal na aba ${aba.source}`).toBeLessThanOrEqual(
      larguras.janela,
    );
    await semViolacoesGraves(page, `editor, aba ${aba.source}`);
  }
});
