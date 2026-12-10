import { expect, test, type Page } from '@playwright/test';
import { entrar, hasSupabaseEnvConfigured, sair, semViolacoesGraves } from './helpers';

// Fase 2B — H4 contra o Supabase local (seed do H4): o pesquisador do Lab H4 manda mensagem à
// orientadora (o colega pesquisador não aparece, porque o interruptor vem desligado); ela vê o
// contador, lê, responde e recebe o aviso no app.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const SENHA_SEED = 'lab-local-123';
/** As mensagens da conversa aberta (o texto também aparece na prévia da lista). */
const conversa = (page: Page) => page.getByRole('list', { name: /^Mensagens com / });
const pesquisador = 'pesq.h4@lab.local';
const orientadora = 'orient.h4@lab.local';

test('T-FE-2B-H4: conversa entre pesquisador e orientadora, com contador e resposta', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await entrar(page, pesquisador, SENHA_SEED);
  await page.goto('/mensagens');
  await expect(page.getByRole('heading', { name: 'Mensagens', level: 1 })).toBeVisible({
    timeout: 20_000,
  });

  await page.getByRole('button', { name: 'Nova conversa' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Nova conversa' });
  const pessoa = dialogo.getByLabel('Com quem');
  await expect(pessoa.locator('option', { hasText: 'Profa. Orientação H4' })).toHaveCount(1, {
    timeout: 20_000,
  });
  await expect(pessoa.locator('option', { hasText: 'Prof. Coordenação H4' })).toHaveCount(1);
  // Pesquisador com pesquisador: desligado por padrão.
  await expect(pessoa.locator('option', { hasText: 'Lia Pesquisadora H4' })).toHaveCount(0);
  await pessoa.selectOption({ label: 'Profa. Orientação H4 · Orientação e revisão' });
  await dialogo.getByRole('button', { name: 'Abrir conversa' }).click();
  await expect(page).toHaveURL(/\/mensagens\/[0-9a-f-]{36}$/, { timeout: 20_000 });

  await page
    .getByLabel('Mensagem', { exact: true })
    .fill('Professora, <b>posso</b> marcar a conversa?');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  // Texto puro: as marcas aparecem como texto.
  await expect(conversa(page).getByText('Professora, <b>posso</b> marcar a conversa?')).toBeVisible(
    {
      timeout: 20_000,
    },
  );
  await semViolacoesGraves(page, '/mensagens/:id');
  await sair(page);

  await entrar(page, orientadora, SENHA_SEED);
  await expect(page.getByText('1 mensagem não lida').first()).toBeAttached({ timeout: 20_000 });
  // O aviso (sem o texto da mensagem) leva à conversa.
  await page.goto('/notificacoes');
  const aviso = page.getByRole('link', { name: 'Mensagem de Caio Pesquisador H4' });
  await expect(aviso).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/posso/)).toHaveCount(0);
  await aviso.click();
  await expect(page).toHaveURL(/\/mensagens\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(conversa(page).getByText('Professora, <b>posso</b> marcar a conversa?')).toBeVisible(
    {
      timeout: 20_000,
    },
  );
  await page.getByLabel('Mensagem', { exact: true }).fill('Pode sim. Amanhã às 10h.');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(conversa(page).getByText('Pode sim. Amanhã às 10h.')).toBeVisible({
    timeout: 20_000,
  });
  // Abrir a conversa zera o contador.
  await expect(page.getByText('1 mensagem não lida')).toHaveCount(0, { timeout: 20_000 });
});
