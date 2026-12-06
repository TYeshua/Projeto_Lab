import { expect, test, type Page } from '@playwright/test';
import {
  ativarDuasEtapas,
  cadastrar,
  entrar,
  esperarSalvo,
  hasSupabaseEnvConfigured,
  menuDaConta,
  sair,
  semViolacoesGraves,
  SENHA,
} from './helpers';

// Fase 1C — Bloco A: dois laboratórios, níveis acadêmicos, auto-aprovação + QR code,
// homologação com Pyodide bloqueado (prévia por RPC), orientação e perfil no celular.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes do Bloco A precisam do Supabase local.',
);

const sufixo = `1ca-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const coordA = { nome: 'Coord Lab A', email: `coord-a-${sufixo}@teste.local` };
const coordB = { nome: 'Coord Lab B', email: `coord-b-${sufixo}@teste.local` };
const alunaIc = { nome: 'Aluna IC', email: `ic-${sufixo}@teste.local` };
const mestrando = { nome: 'Aluno Mestrado', email: `mest-${sufixo}@teste.local` };
const posdoc = { nome: 'Orientadora Posdoc', email: `posdoc-${sufixo}@teste.local` };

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

test('T-FE-1C-A3: dois laboratórios, todos os papéis, QR code e homologação sem Pyodide', async ({
  page,
}) => {
  test.setTimeout(300_000);

  // 1. Coordenador do Lab A cria Lab A + projeto PRO-A e gera convite com auto-aprovação + QR code
  await cadastrar(page, coordA.nome, coordA.email, 'POSDOC');
  await expect(page).toHaveURL(/\/comecar/);
  await ativarDuasEtapas(page, coordA.email);
  await page.getByLabel('Nome do laboratório').fill('Laboratório Alfa 1C');
  await page.getByLabel('Código do primeiro projeto (opcional)').fill('PRO-A1C');
  await page.getByLabel('Título do primeiro projeto (opcional)').fill('Projeto Alfa 1C');
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await expect(page).toHaveURL(/\/lab$/);
  await page.getByRole('link', { name: 'PRO-A1C' }).click();
  const projetoAUrl = page.url();

  await page.getByRole('tab', { name: 'Convites' }).click();
  await page.getByLabel(/Aprovação automática/).check();
  await page.getByRole('button', { name: 'Gerar link' }).click();

  const codigoA =
    (await page.locator('code.font-mono, span.font-mono').first().textContent())?.trim() ?? '';
  expect(codigoA).toMatch(/^[A-Za-z0-9]{12}$/);
  await expect(
    page.getByRole('img', { name: new RegExp(`QR code do convite ${codigoA}`) }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: 'Baixar QR code' })).toBeVisible();
  await sair(page);

  // 2. Três pessoas (IC, Mestrado e Pós-doc) entram direto pelo link com auto-aprovação
  for (const pessoa of [
    { ...alunaIc, nivel: 'IC' as const },
    { ...mestrando, nivel: 'MESTRADO' as const },
    { ...posdoc, nivel: 'POSDOC' as const },
  ]) {
    await page.goto(`/convite/${codigoA}`);
    await expect(page).toHaveURL(/\/cadastro/);
    await cadastrar(page, pessoa.nome, pessoa.email, pessoa.nivel);
    await expect(page.getByText(/Você já faz parte de/)).toBeVisible({ timeout: 20_000 });
    await sair(page);
  }

  // 3. Coordenador A designa Pós-doc como orientadora da IC
  await entrar(page, coordA.email);
  await page.goto(projetoAUrl);
  await page.getByRole('tab', { name: 'Orientações' }).click();
  await page
    .getByLabel('Orientando(a)')
    .selectOption({ label: `${alunaIc.nome} (Iniciação científica)` });
  await page
    .getByLabel('Orientador(a)')
    .selectOption({ label: `${posdoc.nome} (Pesquisador(a) · Pós-doutorado)` });
  await page.getByRole('button', { name: 'Designar' }).click();
  await expect(page.getByText('Orientações ativas (1)')).toBeVisible({ timeout: 15_000 });
  await sair(page);

  // 4. Aluna IC cria, preenche e envia o plano (início há 14 dias para ter prazo aberto)
  await entrar(page, alunaIc.email);
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/editar/);
  const planoIcUrl = page.url().replace(/\/editar$/, '');

  await abrirAba(page, /1\. Dados institucionais/);
  await page.getByLabel('Início da vigência').fill(isoDiasOffset(-14));
  await page.getByLabel('Fim da vigência').fill(isoDiasOffset(60));
  await abrirAba(page, /2\. Fundamentação/);
  await page.getByLabel('Título do plano').fill('Plano IC com homologação no servidor');
  await page.getByLabel('Resumo').fill('Testar homologação sem Pyodide e revisão por pós-doc.');
  await abrirAba(page, /3\. Escopo e metas/);
  await page.getByLabel('Objetivo geral').fill('Executar o fluxo completo de IC.');
  await page.getByRole('button', { name: 'Adicionar objetivo' }).click();
  await page.getByLabel('Objetivo 1', { exact: true }).fill('Realizar experimentos iniciais');
  await page.getByRole('button', { name: 'Adicionar resultado' }).click();
  await page.getByLabel('Resultado 1', { exact: true }).fill('Relatório validado pela orientadora');
  await abrirAba(page, /4\. Metodologia/);
  await page.getByRole('button', { name: 'Adicionar etapa' }).click();
  await page.getByLabel('Título da etapa').fill('Etapa única');
  await page.getByLabel('Objetivo específico atendido').selectOption({ index: 1 });
  await abrirAba(page, /5\. Cronograma/);
  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Ensaios em bancada');
  await page.getByLabel('Mês de fim').selectOption('3');
  await abrirAba(page, /6\. Referências/);
  await page.getByRole('button', { name: 'Adicionar referência' }).click();
  await page
    .getByLabel('Referência 1', { exact: true })
    .fill('AUTOR, C. Manual de laboratório. 2026.');
  await esperarSalvo(page);
  await page.getByRole('button', { name: 'Enviar para homologação' }).click();
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // 5. Coordenador A homologa COM O PYODIDE BLOQUEADO (cdn.jsdelivr.net abortado), usando prévia por RPC!
  await page.route('**/cdn.jsdelivr.net/**', (route) => route.abort());
  await entrar(page, coordA.email);
  await page.goto(`${planoIcUrl}/revisar`);
  await page.getByRole('button', { name: 'Aprovar' }).click();
  await expect(page.getByText(/Serão cobrados/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Confirmar homologação' }).click();
  await expect(page.getByText('Plano homologado (versão 1).')).toBeVisible({ timeout: 20_000 });
  await page.unroute('**/cdn.jsdelivr.net/**');
  await sair(page);

  // 6. Aluna IC envia o relatório da vez
  await entrar(page, alunaIc.email);
  await page.getByRole('link', { name: 'Escrever relatório' }).click();
  await page.getByLabel('O que fiz').fill('Executei os ensaios iniciais de bancada.');
  await page.getByRole('button', { name: 'Enviar relatório' }).click();
  await expect(page.getByText('Relatório enviado com sucesso.')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // 7. Pós-doc vê a IC em "Meus orientandos" com selo de nível e valida o relatório na fila
  await entrar(page, posdoc.email);
  await expect(page.getByText('Meus orientandos (1)')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(alunaIc.nome).first()).toBeVisible();
  await expect(page.getByText('Iniciação científica').first()).toBeVisible();
  await page.getByRole('link', { name: /Fila de revisão/ }).click();
  await expect(page).toHaveURL(/\/revisoes$/);
  await page
    .getByRole('list', { name: 'Relatórios aguardando revisão' })
    .getByRole('link')
    .first()
    .click();
  await page.getByRole('button', { name: 'Validar' }).click();
  await expect(page.getByText('Fila vazia', { exact: true })).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // 8. Mestrando NÃO vê o plano nem o relatório da IC
  await entrar(page, mestrando.email);
  await page.goto(planoIcUrl);
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await page.goto('/revisoes');
  await expect(page.getByText('Fila vazia', { exact: true })).toBeVisible({ timeout: 15_000 });
  await sair(page);

  // 8b. Fase 2A (Bloco F): a coordenação registra a saída do mestrando, com data e motivo, e ele
  // aparece no banco de egressos.
  await entrar(page, coordA.email);
  await page.goto(projetoAUrl);
  await page.getByRole('button', { name: `Ações para ${mestrando.nome}` }).click();
  await page.getByRole('menuitem', { name: 'Remover do projeto' }).click();
  const saida = page.getByRole('dialog', { name: 'Registrar a saída do projeto' });
  await saida.getByRole('button', { name: 'Registrar saída' }).click();
  await expect(saida.getByText('Escolha o motivo da saída.')).toBeVisible();
  await saida.getByLabel('Motivo').selectOption('TRANSFERENCIA');
  await saida.getByLabel('Observação (opcional)').fill('Foi para outro programa.');
  await saida.getByRole('button', { name: 'Registrar saída' }).click();
  await expect(page.getByText(/Saiu em .* · Transferência/)).toBeVisible({ timeout: 20_000 });
  await page.goto(projetoAUrl.replace(/\/projetos\/.*$/, '/egressos'));
  await expect(page.getByRole('heading', { name: 'Egressos', level: 1 })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole('button', { name: mestrando.nome }).click();
  await expect(page.getByText('Foi para outro programa.')).toBeVisible();
  await semViolacoesGraves(page, '/lab/:id/egressos (ficha)');
  await page.keyboard.press('Escape');
  await sair(page);

  // 9. Coordenador do Lab B também é doutorando no Lab A: vê os dois laboratórios na home, sem misturar
  await cadastrar(page, coordB.nome, coordB.email, 'DOUTORADO');
  await expect(page).toHaveURL(/\/comecar/);
  await ativarDuasEtapas(page, coordB.email);
  await page.getByLabel('Nome do laboratório').fill('Laboratório Beta 1C');
  await page.getByLabel('Código do primeiro projeto (opcional)').fill('PRO-B1C');
  await page.getByLabel('Título do primeiro projeto (opcional)').fill('Projeto Beta 1C');
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await expect(page).toHaveURL(/\/lab$/);

  await page.goto(`/convite/${codigoA}`);
  await expect(page.getByText(/Você já faz parte de/)).toBeVisible({ timeout: 20_000 });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Laboratório Alfa 1C' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('heading', { name: 'Laboratório Beta 1C' })).toBeVisible();
  // Só 1 botão "Gerenciar laboratório" (para o Lab B, não para o Lab A)
  await expect(page.getByRole('link', { name: 'Gerenciar laboratório' })).toHaveCount(1);
  // Tentar acessar projeto do Lab A como coordenação (não é coordenador do Lab A)
  await page.goto(projetoAUrl);
  await expect(page.getByRole('tab', { name: 'Convites' })).toBeVisible();
  await page.getByRole('tab', { name: 'Convites' }).click();
  await page.getByRole('button', { name: 'Gerar link' }).click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await sair(page);
});

test('T-FE-1C-A4: cadastro com nível, Meu perfil e troca de senha em 360×740 sem rolagem horizontal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const usuarioCel = { nome: 'Bolsista Celular', email: `cel-${sufixo}@teste.local` };
  const novaSenha = `${SENHA}-nova`;

  await page.goto('/cadastro');
  const overflowCadastro = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(overflowCadastro, 'sem rolagem horizontal em /cadastro (360×740)').toBe(true);

  await cadastrar(page, usuarioCel.nome, usuarioCel.email, 'IC');
  await page.goto('/perfil');
  await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible({ timeout: 15_000 });

  const overflowPerfil = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(overflowPerfil, 'sem rolagem horizontal em /perfil (360×740)').toBe(true);

  await page.getByLabel('Seu nível atual').selectOption('MESTRADO');
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(page.getByText('Perfil atualizado com sucesso.')).toBeVisible({ timeout: 15_000 });
  // Fase 2A: o Lattes saiu de "Dados pessoais" e virou um currículo do perfil.
  await page.getByLabel('Link', { exact: true }).fill('https://lattes.cnpq.br/1234567890123456');
  await page.getByRole('button', { name: 'Adicionar currículo' }).click();
  await expect(page.getByText('Currículo adicionado ao perfil.')).toBeVisible({ timeout: 15_000 });

  await page.getByLabel('Nova senha', { exact: true }).fill(novaSenha);
  await page.getByLabel('Confirmar nova senha').fill(novaSenha);
  await page.getByRole('button', { name: 'Alterar senha' }).click();
  await expect(page.getByText('Senha alterada com sucesso.')).toBeVisible({ timeout: 15_000 });

  await sair(page);
  await entrar(page, usuarioCel.email, novaSenha);
  await expect(menuDaConta(page)).toBeVisible();
});
