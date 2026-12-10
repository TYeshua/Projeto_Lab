// Quem os robôs são. No CI local: as contas do seed (supabase/seed.sql, senha só local). Na
// homologação: as contas de robô que o responsável criou, lidas dos segredos do GitHub (o
// código nunca tem senha da homologação).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import {
  ativarDuasEtapas,
  chaveTotpDe,
  confirmarSegundaEtapa,
  guardarChaveTotp,
  menuDaConta,
} from '../e2e/helpers';
import type { Humano } from './humano';
import { expect } from './robo';

export type Papel = 'bolsista' | 'colega' | 'orientador' | 'coordenador' | 'coordenadorB';

/** Na homologação (ROBO_BASE_URL aponta para o site); senão, o CI local. */
export const NA_HOMOLOGACAO = Boolean(process.env.ROBO_BASE_URL);

const SENHA_LOCAL = 'lab-local-123';
const LOCAL: Record<Papel, string> = {
  bolsista: 'pesq.a1@lab.local',
  colega: 'pesq.a2@lab.local',
  orientador: 'revisor.a@lab.local',
  coordenador: 'coord.a@lab.local',
  coordenadorB: 'coord.b@lab.local',
};

/** Ids do seed (só locais), para o teste de autorização. */
export const SEED = {
  usuarios: {
    coordenador: '00000000-0000-0000-0000-000000000001',
    coordenadorB: '00000000-0000-0000-0000-000000000002',
    orientador: '00000000-0000-0000-0000-000000000003',
    bolsista: '00000000-0000-0000-0000-000000000004',
    colega: '00000000-0000-0000-0000-000000000005',
  } satisfies Record<Papel, string>,
  labA: '10000000-0000-0000-0000-000000000001',
  labB: '10000000-0000-0000-0000-000000000002',
  projetoA: '20000000-0000-0000-0000-000000000001',
  projetoB: '20000000-0000-0000-0000-000000000002',
  planoBolsista: '40000000-0000-0000-0000-000000000001',
  planoColega: '40000000-0000-0000-0000-000000000002',
};

export function credenciais(papel: Papel): { email: string; senha: string; totp?: string } {
  if (!NA_HOMOLOGACAO) return { email: LOCAL[papel], senha: SENHA_LOCAL };
  const chave = { bolsista: 'BOLSISTA', orientador: 'ORIENTADOR', coordenador: 'COORDENADOR' }[
    papel as 'bolsista' | 'orientador' | 'coordenador'
  ];
  const email = chave ? process.env[`ROBO_${chave}_EMAIL`] : undefined;
  const senha = chave ? process.env[`ROBO_${chave}_SENHA`] : undefined;
  if (!email || !senha) throw new Error(`Sem conta de robô "${papel}" para a homologação.`);
  return { email, senha, totp: chave ? process.env[`ROBO_${chave}_TOTP`] : undefined };
}

/** Há conta deste papel no ambiente? (Na homologação só existem as três de robô.) */
export function temConta(papel: Papel): boolean {
  try {
    credenciais(papel);
    return true;
  } catch {
    return false;
  }
}

// Chaves do aplicativo autenticador ativadas pelos robôs no CI local, guardadas em arquivo:
// uma nova tentativa (outro processo) entra de novo sem perder a conta.
const ARQUIVO_CHAVES = resolve(process.cwd(), 'test-results', 'robos-chaves.json');
function carregarChaves() {
  if (NA_HOMOLOGACAO || !existsSync(ARQUIVO_CHAVES)) return;
  const salvas = JSON.parse(readFileSync(ARQUIVO_CHAVES, 'utf8')) as Record<string, string>;
  for (const [email, chave] of Object.entries(salvas)) guardarChaveTotp(email, chave);
}
function salvarChave(email: string) {
  const chave = chaveTotpDe(email);
  if (NA_HOMOLOGACAO || !chave) return;
  const salvas = existsSync(ARQUIVO_CHAVES)
    ? (JSON.parse(readFileSync(ARQUIVO_CHAVES, 'utf8')) as Record<string, string>)
    : {};
  salvas[email] = chave;
  mkdirSync(dirname(ARQUIVO_CHAVES), { recursive: true });
  writeFileSync(ARQUIVO_CHAVES, JSON.stringify(salvas));
}
carregarChaves();

/**
 * Entra como a pessoa: digita e-mail e senha e passa pelo que aparecer no caminho (aceite dos
 * termos, segunda etapa, cadastro do aplicativo exigido para coordenar) até a área logada.
 */
export async function entrarComo(page: Page, humano: Humano, papel: Papel) {
  const { email, senha, totp } = credenciais(papel);
  if (totp) guardarChaveTotp(email, totp);
  await page.goto('/entrar');
  await humano.ler(800);
  await humano.digitar(page.getByLabel('E-mail'), email);
  await humano.digitar(page.getByLabel('Senha', { exact: true }), senha);
  await humano.clicar(page.getByRole('button', { name: 'Entrar', exact: true }));

  const menu = menuDaConta(page);
  const verificacao = page.getByRole('heading', { name: 'Verificação em duas etapas' });
  const termos = page.getByLabel(/Li e aceito os Termos de uso/);
  const ativar = page.getByRole('button', {
    name: /^(Começar o cadastro|Ativar a verificação para continuar|Ativar a verificação em duas etapas)$/,
  });
  for (let volta = 0; volta < 6; volta++) {
    await expect(menu.or(verificacao).or(termos).or(ativar).first()).toBeVisible({
      timeout: 25_000,
    });
    if (await menu.isVisible()) return;
    if (await verificacao.isVisible()) {
      await confirmarSegundaEtapa(page, email);
    } else if (await termos.isVisible()) {
      await humano.ler(1500);
      await humano.clicar(termos);
      await humano.clicar(page.getByRole('button', { name: 'Aceitar e continuar' }));
    } else if (await ativar.isVisible()) {
      if (NA_HOMOLOGACAO) {
        throw new Error(`A conta de robô "${papel}" precisa do aplicativo cadastrado antes.`);
      }
      await ativarDuasEtapas(page, email);
      salvarChave(email);
    }
    await page.waitForTimeout(500);
  }
  throw new Error(`O robô "${papel}" não chegou à área logada.`);
}
