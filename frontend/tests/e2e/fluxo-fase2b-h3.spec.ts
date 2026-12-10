import { expect, test } from '@playwright/test';
import {
  ativarDuasEtapas,
  hasSupabaseEnvConfigured,
  menuDaConta,
  semViolacoesGraves,
} from './helpers';

// Fase 2B — H3 contra o Supabase local (seed do H2): a coordenação do Lab H2 Um abre
// "Atividades do laboratório" e atribui uma tarefa (fora de qualquer plano) à Marina.
test.describe.configure({ mode: 'serial' });
test.skip(
  !hasSupabaseEnvConfigured(),
  'Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY: os testes de fluxo precisam do Supabase local (supabase start).',
);

const coordenacao = 'coord.h2.um@lab.local';
const LAB_UM = '10000000-0000-0000-0000-0000000000a1';

test('T-FE-2B-H3: atividade do laboratório atribuída a quem não tem plano no quadro', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(coordenacao);
  await page.getByLabel('Senha').fill('lab-local-123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(menuDaConta(page)).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole('heading', { name: 'Ative a verificação em duas etapas' }),
  ).toBeVisible({
    timeout: 20_000,
  });
  await ativarDuasEtapas(page, coordenacao);

  await page.goto(`/lab/${LAB_UM}/atividades`);
  await expect(
    page.getByRole('heading', { name: 'Atividades do laboratório', level: 1 }),
  ).toBeVisible({
    timeout: 20_000,
  });
  // O quadro do laboratório nasce com as três colunas.
  await expect(page.getByText('A fazer').first()).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Atribuir atividade' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Atribuir atividade' });
  await dialogo.getByRole('radio', { name: /^Tarefa/ }).check();
  await dialogo
    .getByLabel('Para quem')
    .selectOption({ label: 'Marina Três Laboratórios · Pesquisador(a)' });
  await dialogo.getByLabel('Título').fill('Organizar a reunião de boas-vindas');
  await dialogo.getByRole('button', { name: 'Atribuir', exact: true }).click();
  await expect(page.getByText(/Tarefa atribuída/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Organizar a reunião de boas-vindas').first()).toBeVisible({
    timeout: 20_000,
  });
  await semViolacoesGraves(page, '/lab/:id/atividades');
});
