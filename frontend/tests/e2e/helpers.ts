import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const SENHA = 'senha-teste-123';

export function hasSupabaseEnvConfigured(): boolean {
  if (process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim())
    return true;
  for (const nome of ['.env', '.env.local']) {
    const caminho = resolve(process.cwd(), nome);
    if (!existsSync(caminho)) continue;
    const conteudo = readFileSync(caminho, 'utf8');
    if (
      /^VITE_SUPABASE_URL\s*=\s*\S+/m.test(conteudo) &&
      /^VITE_SUPABASE_ANON_KEY\s*=\s*\S+/m.test(conteudo)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Fase 1D: "Sair" fica no menu da conta (barra lateral no desktop). O botão do menu é o
 * sinal de que a sessão abriu.
 */
export function menuDaConta(page: Page) {
  return page.getByRole('button', { name: 'Menu da conta' }).first();
}

export async function cadastrar(
  page: Page,
  nome: string,
  email: string,
  nivel: 'IC' | 'MESTRADO' | 'DOUTORADO' | 'POSDOC' | 'OUTRO' = 'MESTRADO',
) {
  if (!page.url().includes('/cadastro')) await page.goto('/cadastro');
  await page.getByLabel('Nome completo').fill(nome);
  await page.getByLabel('Seu nível atual').selectOption(nivel);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByLabel('Repita a senha').fill(SENHA);
  await page.getByLabel(/Li e aceito os/).check();
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await expect(menuDaConta(page)).toBeVisible({
    timeout: 20_000,
  });
}

// ------------------------------------------------------------ Fase 2A: verificação em duas etapas

/** Chave do aplicativo autenticador de cada conta criada nos testes (por e-mail). */
const chavesTotp = new Map<string, string>();

function base32(segredo: string): Buffer {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of segredo.replace(/[\s=]/g, '').toUpperCase()) {
    bits += alfabeto.indexOf(c).toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** Código TOTP (RFC 6238: SHA-1, 6 dígitos, 30 s), o mesmo que o aplicativo mostraria. */
export function codigoTotp(segredo: string, quando = Date.now()): string {
  const passo = Buffer.alloc(8);
  passo.writeBigUInt64BE(BigInt(Math.floor(quando / 30_000)));
  const hmac = createHmac('sha1', base32(segredo)).update(passo).digest();
  const inicio = hmac[hmac.length - 1]! & 0xf;
  const numero = (hmac.readUInt32BE(inicio) & 0x7fffffff) % 1_000_000;
  return String(numero).padStart(6, '0');
}

/** Última janela de 30 s usada por conta: o mesmo código não é enviado duas vezes. */
const ultimaJanela = new Map<string, number>();

/**
 * Código que ainda vale por pelo menos 5 s (evita a virada da janela no meio do envio) e que
 * esta conta ainda não usou.
 */
async function codigoAtual(page: Page, email: string): Promise<string> {
  const chave = chavesTotp.get(email);
  if (!chave) throw new Error(`Sem chave do aplicativo para ${email}.`);
  const restante = 30_000 - (Date.now() % 30_000);
  if (restante < 5_000 || ultimaJanela.get(email) === Math.floor(Date.now() / 30_000)) {
    await page.waitForTimeout(restante + 200);
  }
  ultimaJanela.set(email, Math.floor(Date.now() / 30_000));
  return codigoTotp(chave);
}

export function guardarChaveTotp(email: string, chave: string) {
  chavesTotp.set(email, chave.replace(/\s/g, ''));
}

/** Chave guardada de uma conta (os robôs a guardam em arquivo para as novas tentativas). */
export function chaveTotpDe(email: string): string | undefined {
  return chavesTotp.get(email);
}

/** Código de 6 dígitos que não vale agora nem nas janelas vizinhas. */
export function codigoErrado(email: string): string {
  const chave = chavesTotp.get(email) ?? '';
  const validos = [-30_000, 0, 30_000].map((d) => codigoTotp(chave, Date.now() + d));
  return ['000000', '111111', '222222', '333333'].find((c) => !validos.includes(c))!;
}

/** Depois de usar um código de recuperação, a conta fica sem o aplicativo. */
export function esquecerChaveTotp(email: string) {
  chavesTotp.delete(email);
}

/**
 * Cadastra o aplicativo autenticador na tela aberta (obrigatória da coordenação, /comecar ou
 * perfil) e devolve os códigos de recuperação mostrados.
 */
export async function ativarDuasEtapas(page: Page, email: string): Promise<string[]> {
  await page
    .getByRole('button', {
      name: /^(Começar o cadastro|Ativar a verificação para continuar|Ativar a verificação em duas etapas)$/,
    })
    .click();
  const chave = (await page.locator('#chave-totp').textContent({ timeout: 20_000 })) ?? '';
  guardarChaveTotp(email, chave);
  // Completar as 6 casas já envia (refinos visuais): sem clique em "Confirmar e ativar".
  await page.getByLabel('Código do aplicativo').fill(await codigoAtual(page, email));
  const lista = page.getByRole('list', { name: 'Códigos de recuperação' });
  await expect(lista).toBeVisible({ timeout: 20_000 });
  const codigos = (await lista.locator('li').allTextContents()).map((c) => c.trim());
  await page.getByLabel('Guardei os códigos em um lugar seguro').check();
  await page.getByRole('button', { name: 'Concluir' }).click();
  return codigos;
}

/**
 * Segunda etapa do login com o código do aplicativo. Fase 2B (H0): a caixa "Não pedir o código
 * neste aparelho" vem marcada; os testes a desmarcam, salvo quando testam o aparelho confiável.
 */
export async function confirmarSegundaEtapa(
  page: Page,
  email: string,
  { confiar = false }: { confiar?: boolean } = {},
) {
  await expect(page.getByRole('heading', { name: 'Verificação em duas etapas' })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByLabel('Não pedir o código neste aparelho por 30 dias').setChecked(confiar);
  // Completar as 6 casas já envia (refinos visuais).
  await page.getByLabel('Código do aplicativo').fill(await codigoAtual(page, email));
}

export async function entrar(page: Page, email: string, senha: string = SENHA) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  // Fase 2A: contas com o aplicativo cadastrado passam pela segunda etapa.
  if (chavesTotp.has(email)) await confirmarSegundaEtapa(page, email);
  await expect(menuDaConta(page)).toBeVisible({
    timeout: 20_000,
  });
}

export async function sair(page: Page) {
  await menuDaConta(page).click();
  // Desktop: menu suspenso; celular: folha que sobe de baixo.
  await page
    .getByRole('menuitem', { name: 'Sair' })
    .or(page.getByRole('dialog').getByRole('button', { name: 'Sair' }))
    .click();
  await expect(page).toHaveURL(/\/entrar/);
}

export async function semViolacoesGraves(page: Page, contexto: string) {
  // O contraste é medido com a tela parada: espera as animações finitas (a entrada de uma
  // parte do editor começa transparente). As infinitas (marca girando, cursor) não contam.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const graves = resultado.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    graves.map(
      (v) =>
        `${v.id}: ${v.help} (${v.nodes.length} elemento(s)) → ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')}`,
    ),
    `Violações de acessibilidade em ${contexto}`,
  ).toEqual([]);
}

export async function esperarSalvo(page: Page) {
  await expect(page.getByText(/salvo às/i)).toBeVisible({ timeout: 20_000 });
}
