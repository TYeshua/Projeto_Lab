import { expect, test, type Page } from '@playwright/test';
import {
  SENHA,
  ativarDuasEtapas,
  cadastrar,
  entrar,
  esperarSalvo,
  hasSupabaseEnvConfigured,
  menuDaConta,
  sair,
  semViolacoesGraves,
} from './helpers';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SERVICE_ROLE_KEY = process.env.E2E_SERVICE_ROLE_KEY ?? '';

function isoDiasOffset(dias: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function adminCreateUserWithoutTerms(email: string, nome: string): Promise<string> {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password: SENHA,
      email_confirm: true,
      user_metadata: {
        full_name: nome,
        academic_level: 'IC',
      },
    }),
  });
  if (!resp.ok) {
    throw new Error(`Falha ao criar usuário sem termos (${resp.status}): ${await resp.text()}`);
  }
  const data = (await resp.json()) as { id: string };
  return data.id;
}

async function adminPromoteUserToPlatformAdmin(email: string): Promise<void> {
  const listResp = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=200`, {
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    },
  });
  if (!listResp.ok) {
    throw new Error(`Falha ao listar usuários (${listResp.status})`);
  }
  const listData = (await listResp.json()) as { users: Array<{ id: string; email?: string }> };
  const target = listData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (!target) {
    throw new Error(`Usuário ${email} não encontrado para promover a platform_admin.`);
  }
  const insResp = await fetch(`${SUPABASE_URL}/rest/v1/platform_admins`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ user_id: target.id }),
  });
  if (!insResp.ok) {
    throw new Error(
      `Falha ao promover platform_admin (${insResp.status}): ${await insResp.text()}`,
    );
  }
}

async function abrirAba(page: Page, nome: RegExp) {
  await page.getByRole('tab', { name: nome }).click();
}

async function preencherPlanoMinimo(page: Page) {
  await abrirAba(page, /1\. Dados institucionais/);
  await page.getByLabel('Início da vigência').fill(isoDiasOffset(-21));
  await page.getByLabel('Fim da vigência').fill(isoDiasOffset(60));

  await abrirAba(page, /2\. Fundamentação/);
  await page.getByLabel('Título do plano').fill('Plano de testes métricas do piloto');
  await page
    .getByLabel('Resumo')
    .fill(
      'Resumo descritivo do plano de trabalho com mais de cinquenta caracteres para validar o fluxo completo do piloto.',
    );

  await abrirAba(page, /3\. Escopo e metas/);
  await page.getByLabel('Objetivo geral').fill('Avaliar o acompanhamento periódico do piloto.');
  await page.getByRole('button', { name: 'Adicionar objetivo' }).click();
  await page
    .getByLabel('Objetivo 1', { exact: true })
    .fill('Registrar entregas no prazo e medir o tempo de preenchimento.');
  await page.getByRole('button', { name: 'Adicionar resultado' }).click();
  await page
    .getByLabel('Resultado 1', { exact: true })
    .fill('Relatórios validados e métricas calculadas.');

  await abrirAba(page, /4\. Metodologia/);
  await page.getByRole('button', { name: 'Adicionar etapa' }).click();
  await page.getByLabel('Título da etapa').fill('Execução piloto');
  await page.getByLabel('Objetivo específico atendido').selectOption({ index: 1 });

  await abrirAba(page, /5\. Cronograma/);
  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Atividade piloto 1');
  await page.getByLabel('Mês de fim').selectOption('3');

  await abrirAba(page, /6\. Referências/);
  await page.getByRole('button', { name: 'Adicionar referência' }).click();
  await page
    .getByLabel('Referência 1', { exact: true })
    .fill('REFERENCIA, P. Guia do piloto. 2026.');
}

test.describe('Fase 1C — Bloco B (termos, métricas do piloto, /admin e acessibilidade)', () => {
  test.skip(
    !hasSupabaseEnvConfigured() || !SERVICE_ROLE_KEY,
    'Requer Supabase local com VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY e E2E_SERVICE_ROLE_KEY.',
  );

  test('T-FE-1C-B4: usuário sem aceite fica bloqueado na tela de termos até aceitar', async ({
    page,
  }) => {
    const id = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `sem-termos.${id}@lab.local`;
    await adminCreateUserWithoutTerms(email, 'Pesquisadora Sem Aceite');

    await entrar(page, email);
    await expect(
      page.getByRole('heading', { name: 'Aceite os Termos de uso e a Privacidade' }),
    ).toBeVisible({ timeout: 20_000 });

    // Tentar acessar outra rota protegida mantém o bloqueio
    await page.goto('/perfil');
    await expect(
      page.getByRole('heading', { name: 'Aceite os Termos de uso e a Privacidade' }),
    ).toBeVisible();

    // Acessibilidade na tela de aceite (parte de T-FE-1C-B6)
    await semViolacoesGraves(page, 'tela de aceite de termos');

    // O menu da conta (com Sair) continua disponível
    await expect(menuDaConta(page)).toBeVisible();

    // Aceita os termos e entra no app
    await page.getByLabel(/Li e aceito os Termos de uso/).check();
    await page.getByRole('button', { name: 'Aceitar e continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible({
      timeout: 20_000,
    });
  });

  test('T-FE-1C-B5 e T-FE-1C-B6: métricas do piloto, /admin e axe em todas as telas novas', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const id = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const coord = { nome: 'Coord Piloto B', email: `coord.b.${id}@lab.local` };
    const ic = { nome: 'Bolsista IC Piloto', email: `ic.b.${id}@lab.local` };
    const admin = { nome: 'Admin Plataforma B', email: `admin.b.${id}@lab.local` };

    // 1. Páginas públicas /termos e /privacidade (axe)
    await page.goto('/termos');
    await expect(page.getByRole('heading', { name: 'Termos de uso' })).toBeVisible();
    await expect(
      page.getByText('Modelo inicial, a ser revisado pela coordenação do laboratório.'),
    ).toBeVisible();
    await semViolacoesGraves(page, '/termos');

    await page.goto('/privacidade');
    await expect(page.getByRole('heading', { name: 'Política de privacidade' })).toBeVisible();
    await semViolacoesGraves(page, '/privacidade');

    // 2. Coordenação cria laboratório, projeto e convite com auto-aprovação
    await cadastrar(page, coord.nome, coord.email, 'POSDOC');
    await ativarDuasEtapas(page, coord.email);
    await page.getByLabel('Nome do laboratório').fill(`Lab Piloto ${id}`);
    await page.getByRole('button', { name: 'Criar laboratório' }).click();
    await expect(page).toHaveURL(/\/lab$/);
    await page.getByRole('link', { name: 'Gerenciar laboratório' }).click();
    await expect(page).toHaveURL(/\/lab\/[0-9a-f-]+$/);
    const labId = page.url().split('/').pop() as string;

    // Fase 1D: "Adicionar projeto" abre um diálogo; o projeto abre pela linha da lista.
    await page.getByRole('button', { name: 'Adicionar projeto' }).click();
    const novoProjeto = page.getByRole('dialog', { name: 'Adicionar projeto' });
    await novoProjeto.getByLabel('Código').fill(`PIL-${id.slice(-4)}`);
    await novoProjeto.getByLabel('Título do projeto').fill('Projeto Piloto B');
    await novoProjeto.getByRole('button', { name: 'Adicionar projeto' }).click();
    await page.getByRole('link', { name: /Projeto Piloto B/ }).click();
    await page.getByRole('tab', { name: 'Convites' }).click();
    await page.getByLabel(/Aprovação automática/).check();
    await page.getByRole('button', { name: 'Gerar link' }).click();
    const codigo =
      (await page.locator('code.font-mono, span.font-mono').first().textContent())?.trim() ?? '';
    await sair(page);

    // 3. IC entra, cria plano e envia
    await page.goto(`/convite/${codigo}`);
    await expect(page).toHaveURL(/\/cadastro/);
    await cadastrar(page, ic.nome, ic.email, 'IC');
    await expect(page.getByText(/Você já faz parte de/)).toBeVisible({ timeout: 20_000 });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Novo plano' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Novo plano' }).click();
    await page.getByRole('button', { name: 'Criar plano' }).click();
    await expect(page).toHaveURL(/\/planos\/.+\/editar/);
    const planoUrl = page.url().replace(/\/editar$/, '');
    await preencherPlanoMinimo(page);
    await esperarSalvo(page);
    await page.getByRole('button', { name: 'Enviar para homologação' }).click();
    await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({
      timeout: 20_000,
    });
    await sair(page);

    // 4. Coordenação homologa plano
    await entrar(page, coord.email);
    await page.goto(`${planoUrl}/revisar`);
    await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
    await expect(page.getByText(/Serão cobrados/)).toBeVisible({ timeout: 120_000 });
    await page.getByRole('button', { name: 'Confirmar homologação' }).click();
    await expect(page.getByText('Plano homologado (versão 1).')).toBeVisible({ timeout: 20_000 });
    await sair(page);

    // 5. IC envia relatório, testa diálogo de opinião, tenta acessar /lab/:id/piloto e /admin
    await entrar(page, ic.email);
    await expect(page.getByText('Relatório da vez')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('link', { name: 'Escrever relatório' }).first().click();
    await page
      .getByLabel(/O que fiz/)
      .fill('Relatório real enviado pela bolsista de IC para popular as métricas do piloto.');
    await page.getByRole('button', { name: 'Enviar relatório' }).click();
    await expect(page.getByText('Relatório enviado com sucesso.')).toBeVisible({ timeout: 20_000 });

    // Diálogo de opinião + axe
    await page.getByRole('button', { name: 'Dar opinião' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await semViolacoesGraves(page, 'diálogo de opinião');
    await page.getByLabel('Sua mensagem').fill('Tudo funcionou bem no envio do relatório.');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect(page.getByText('Obrigado! Sua mensagem foi enviada.')).toBeVisible();
    await page.keyboard.press('Escape');

    // Pesquisador recebe "sem permissão" em /lab/:id/piloto
    await page.goto(`/lab/${labId}/piloto`);
    await expect(page.getByText(/Sem permissão/)).toBeVisible({ timeout: 20_000 });

    // Não administrador é redirecionado ao tentar abrir /admin
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);

    // /perfil (axe)
    await page.goto('/perfil');
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toBeVisible();
    await semViolacoesGraves(page, '/perfil');
    await sair(page);

    // 6. Coordenação vê /lab, /lab/:id/piloto com dados reais e filtra por nível (IC)
    await entrar(page, coord.email);
    await page.goto('/lab');
    await expect(page.getByRole('heading', { name: 'Seus laboratórios' })).toBeVisible();
    await semViolacoesGraves(page, '/lab');

    await page.goto(`/lab/${labId}/piloto`);
    await expect(page.getByRole('heading', { name: 'Métricas do piloto' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Entregues no prazo' })).toBeVisible({
      timeout: 120_000,
    });
    // Fase 1D: o nome também pode aparecer em "Opiniões recebidas"; confere na tabela.
    const tabelaPorPesquisador = page.getByRole('table', { name: 'Métricas por pesquisador' });
    await expect(tabelaPorPesquisador.getByText(ic.nome)).toBeVisible({ timeout: 30_000 });
    await page.getByLabel('Nível acadêmico').selectOption('IC');
    await expect(tabelaPorPesquisador.getByText(ic.nome)).toBeVisible({ timeout: 20_000 });
    await semViolacoesGraves(page, '/lab/:id/piloto');
    await sair(page);

    // 7. Administrador da plataforma abre /admin (axe) e tela de erro (axe)
    await cadastrar(page, admin.nome, admin.email, 'OUTRO');
    await adminPromoteUserToPlatformAdmin(admin.email);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Painel da plataforma' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(`Lab Piloto ${id}`).first()).toBeVisible();
    await expect(page.getByText('Tudo funcionou bem no envio do relatório.')).toBeVisible();
    await semViolacoesGraves(page, '/admin');

    // Tela de erro (ErrorBoundary) via evento local de prévia + axe
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent('lab-manager:preview-error', {
          detail: { message: 'Erro simulado de tela para auditoria axe' },
        }),
      );
    });
    await expect(page.getByRole('heading', { name: 'Algo deu errado nesta tela.' })).toBeVisible();
    await semViolacoesGraves(page, 'tela de erro (ErrorBoundary)');
  });
});
