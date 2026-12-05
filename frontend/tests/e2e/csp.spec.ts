import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ativarDuasEtapas,
  cadastrar,
  entrar,
  esperarSalvo,
  hasSupabaseEnvConfigured,
  sair,
} from './helpers';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SERVICE_ROLE_KEY = process.env.E2E_SERVICE_ROLE_KEY ?? '';
const FIXTURE_FOTO = resolve(process.cwd(), 'tests/e2e/fixtures/foto.jpg');

function isoDiasOffset(dias: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function promoverAdmin(email: string): Promise<void> {
  const listResp = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=200`, {
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    },
  });
  const listData = (await listResp.json()) as { users: Array<{ id: string; email?: string }> };
  const target = listData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (!target) throw new Error(`Usuário ${email} não encontrado.`);
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/platform_admins`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ user_id: target.id }),
  });
  if (!resp.ok) throw new Error(`Erro ao promover admin: ${resp.status}`);
}

test('T-FE-1C-C2: cabeçalhos de segurança e zero erros de CSP em /, /diagnostico, formulário com upload e /admin', async ({
  page,
}) => {
  test.skip(
    !hasSupabaseEnvConfigured() || !SERVICE_ROLE_KEY,
    'Requer Supabase local configurado com E2E_SERVICE_ROLE_KEY.',
  );
  test.setTimeout(180_000);

  const cspErrors: string[] = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (/Content Security Policy|CSP|Refused to (load|execute|connect)/i.test(text)) {
      cspErrors.push(text);
    }
  });
  page.on('pageerror', (err) => {
    if (/Content Security Policy|CSP/i.test(err.message)) {
      cspErrors.push(err.message);
    }
  });

  // 1. Verifica cabeçalhos de segurança e /diagnostico (com Pyodide carregando)
  const diagResp = await page.goto('/diagnostico');
  expect(diagResp).not.toBeNull();
  const headers = diagResp!.headers();
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toContain('camera=(self)');
  expect(headers['content-security-policy']).toContain("'wasm-unsafe-eval'");

  await expect(page.getByText('Pronto', { exact: true })).toBeVisible({ timeout: 90_000 });

  // 2. Fluxo mínimo até formulário do relatório com upload de imagem
  const id = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const coordEmail = `csp.coord.${id}@lab.local`;
  const pesqEmail = `csp.pesq.${id}@lab.local`;

  await cadastrar(page, 'Coord CSP', coordEmail, 'POSDOC');
  await ativarDuasEtapas(page, coordEmail);
  await page.getByLabel('Nome do laboratório').fill(`Lab CSP ${id}`);
  await page.getByRole('button', { name: 'Criar laboratório' }).click();
  await page.getByRole('link', { name: 'Gerenciar laboratório' }).click();
  // Fase 1D: "Adicionar projeto" abre um diálogo; o projeto abre pela linha da lista.
  await page.getByRole('button', { name: 'Adicionar projeto' }).click();
  const novoProjeto = page.getByRole('dialog', { name: 'Adicionar projeto' });
  await novoProjeto.getByLabel('Código').fill(`CSP-${id.slice(-4)}`);
  await novoProjeto.getByLabel('Título do projeto').fill('Projeto CSP');
  await novoProjeto.getByRole('button', { name: 'Adicionar projeto' }).click();
  await page.getByRole('link', { name: /Projeto CSP/ }).click();
  await page.getByRole('tab', { name: 'Convites' }).click();
  await page.getByLabel(/Aprovação automática/).check();
  await page.getByRole('button', { name: 'Gerar link' }).click();
  const codigo =
    (await page.locator('code.font-mono, span.font-mono').first().textContent())?.trim() ?? '';
  await sair(page);

  await page.goto(`/convite/${codigo}`);
  await expect(page).toHaveURL(/\/cadastro/);
  await cadastrar(page, 'Pesq CSP', pesqEmail, 'IC');
  await expect(page.getByText(/Você já faz parte de/)).toBeVisible({ timeout: 20_000 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Novo plano' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Novo plano' }).click();
  await page.getByRole('button', { name: 'Criar plano' }).click();
  await expect(page).toHaveURL(/\/planos\/.+\/editar/);
  const planoUrl = page.url().replace(/\/editar$/, '');

  await page.getByRole('tab', { name: /1\. Dados institucionais/ }).click();
  await page.getByLabel('Início da vigência').fill(isoDiasOffset(-14));
  await page.getByLabel('Fim da vigência').fill(isoDiasOffset(45));
  await page.getByRole('tab', { name: /2\. Fundamentação/ }).click();
  await page.getByLabel('Título do plano').fill('Plano de trabalho validação CSP');
  await page
    .getByLabel('Resumo')
    .fill('Resumo mínimo para verificar CSP durante o upload de evidência.');
  await page.getByRole('tab', { name: /3\. Escopo e metas/ }).click();
  await page.getByLabel('Objetivo geral').fill('Garantir CSP sem erros durante o piloto.');
  await page.getByRole('button', { name: 'Adicionar objetivo' }).click();
  await page.getByLabel('Objetivo 1', { exact: true }).fill('Testar upload de imagem sob CSP');
  await page.getByRole('button', { name: 'Adicionar resultado' }).click();
  await page.getByLabel('Resultado 1', { exact: true }).fill('Upload concluído sem violação');
  await page.getByRole('tab', { name: /4\. Metodologia/ }).click();
  await page.getByRole('button', { name: 'Adicionar etapa' }).click();
  await page.getByLabel('Título da etapa').fill('Etapa experimental CSP');
  await page.getByLabel('Objetivo específico atendido').selectOption({ index: 1 });
  await page.getByRole('tab', { name: /5\. Cronograma/ }).click();
  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  await page.getByLabel('Título', { exact: true }).fill('Atividade de upload CSP');
  await page.getByLabel('Mês de fim').selectOption('2');
  await page.getByRole('tab', { name: /6\. Referências/ }).click();
  await page.getByRole('button', { name: 'Adicionar referência' }).click();
  await page
    .getByLabel('Referência 1', { exact: true })
    .fill('REFERENCIA, C. Política de segurança de conteúdo. 2026.');
  await esperarSalvo(page);
  await page.getByRole('button', { name: 'Enviar para homologação' }).click();
  await expect(page.getByText('Plano enviado para homologação.')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  await entrar(page, coordEmail);
  await page.goto(`${planoUrl}/revisar`);
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText(/Serão cobrados/)).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Confirmar homologação' }).click();
  await expect(page.getByText('Plano homologado (versão 1).')).toBeVisible({ timeout: 20_000 });
  await sair(page);

  // 3. Home (/) e formulário de relatório com upload de imagem
  await entrar(page, pesqEmail);
  await expect(page.getByText('Relatório da vez')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('link', { name: 'Escrever relatório' }).click();
  await page.getByLabel('Tirar foto ou escolher imagem').setInputFiles(FIXTURE_FOTO);
  await expect(page.getByText(/Enviada ·/)).toBeVisible({ timeout: 30_000 });
  await sair(page);

  // 4. /admin como administrador
  await promoverAdmin(coordEmail);
  await entrar(page, coordEmail);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Painel da plataforma' })).toBeVisible({
    timeout: 20_000,
  });

  expect(cspErrors, 'Nenhum erro de CSP permitido').toEqual([]);
});
