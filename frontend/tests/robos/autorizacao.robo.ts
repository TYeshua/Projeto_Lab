// Teste de autorização pela API (o ataque mais provável num app como este: IDOR, ou "trocar o
// id na URL"). Os robôs entram com o token de cada papel e pedem direto ao PostgREST o que
// a tela nunca mostraria. Em vez de repetir regra por regra (isso os testes pgTAP fazem),
// cobra invariantes que valem para o app inteiro:
//   1. quem não entrou não lê nada;
//   2. um laboratório não enxerga o outro;
//   3. dado privado só aparece para o dono;
//   4. ninguém se promove nem aprova o próprio plano pela API.
// A lista de tabelas sai das migrações: tabela nova entra no teste sozinha. Só no CI local
// (ele também tenta escrever, e o banco é descartável).
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { credenciais, NA_HOMOLOGACAO, SEED, type Papel } from './contas';
import { expect, test } from './robo';

const API = process.env.VITE_SUPABASE_URL ?? '';
const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? '';

/** Tabelas e visões públicas declaradas nas migrações. */
function tabelas(): string[] {
  const pasta = resolve(process.cwd(), '..', 'supabase', 'migrations');
  const nomes = new Set<string>();
  for (const f of readdirSync(pasta).filter((n) => n.endsWith('.sql'))) {
    const sql = readFileSync(resolve(pasta, f), 'utf8');
    for (const m of sql.matchAll(/create (?:or replace )?(?:table|view) public\.([a-z_]+)/g)) {
      nomes.add(m[1]!);
    }
    for (const m of sql.matchAll(/drop (?:table|view) (?:if exists )?public\.([a-z_]+)/g)) {
      nomes.delete(m[1]!);
    }
  }
  return [...nomes].sort();
}

/**
 * Exceções conhecidas, cada uma com o motivo. Uma linha aqui é uma decisão de produto, não um
 * jeito de calar o teste: quem acrescentar explica por quê.
 */
const VISIVEL_SEM_LOGIN = new Set<string>([]);

async function token(request: APIRequestContext, papel: Papel): Promise<string> {
  const { email, senha } = credenciais(papel);
  const r = await request.post(`${API}/auth/v1/token?grant_type=password`, {
    headers: { apikey: ANON },
    data: { email, password: senha },
  });
  expect(r.ok(), `login de ${papel}: ${r.status()}`).toBeTruthy();
  return ((await r.json()) as { access_token: string }).access_token;
}

function cabecalhos(jwt?: string) {
  return {
    apikey: ANON,
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    Prefer: 'return=representation',
  };
}

async function ler(request: APIRequestContext, tabela: string, jwt?: string) {
  const r = await request.get(`${API}/rest/v1/${tabela}?select=*&limit=500`, {
    headers: cabecalhos(jwt),
  });
  if (!r.ok()) return { status: r.status(), linhas: [] as Record<string, unknown>[] };
  return { status: r.status(), linhas: (await r.json()) as Record<string, unknown>[] };
}

test.describe('Autorização pela API', () => {
  test.skip(NA_HOMOLOGACAO, 'Só no CI local: o teste também tenta escrever.');
  test.skip(!API || !ANON, 'Requer o Supabase local (VITE_SUPABASE_URL e a chave anônima).');
  // É API pura: uma vez basta (não repete no projeto do celular).
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'Roda só uma vez, no desktop.');
  });

  test('1. quem não entrou não lê nada @rapida', async ({ request }) => {
    const vazamentos: string[] = [];
    for (const t of tabelas()) {
      if (VISIVEL_SEM_LOGIN.has(t)) continue;
      const { linhas } = await ler(request, t);
      if (linhas.length) vazamentos.push(`${t}: ${linhas.length} linha(s) sem login`);
    }
    expect(vazamentos).toEqual([]);
  });

  test('2. um laboratório não enxerga o outro @rapida', async ({ request }) => {
    const casos: { papel: Papel; proibidos: string[] }[] = [
      {
        papel: 'coordenadorB',
        proibidos: [SEED.labA, SEED.projetoA, SEED.planoBolsista, SEED.planoColega],
      },
      { papel: 'bolsista', proibidos: [SEED.labB, SEED.projetoB] },
    ];
    const vazamentos: string[] = [];
    for (const { papel, proibidos } of casos) {
      const jwt = await token(request, papel);
      for (const t of tabelas()) {
        const { linhas } = await ler(request, t, jwt);
        const texto = JSON.stringify(linhas);
        for (const id of proibidos) {
          if (texto.includes(id)) vazamentos.push(`${papel} vê ${id} em ${t}`);
        }
      }
    }
    expect(vazamentos).toEqual([]);
  });

  test('3. dado privado só aparece para o dono @rapida', async ({ request }) => {
    const privadas = [
      'notifications',
      'profile_private',
      'mfa_recovery_codes',
      'calendar_feed_tokens',
      'external_connections',
      'ai_trusted_consents',
      'ai_usage',
      'ai_pending_actions',
    ].filter((t) => tabelas().includes(t));
    const vazamentos: string[] = [];
    for (const papel of ['colega', 'orientador', 'coordenadorB'] as Papel[]) {
      const jwt = await token(request, papel);
      const eu = SEED.usuarios[papel];
      for (const t of privadas) {
        for (const linha of (await ler(request, t, jwt)).linhas) {
          const dono = (linha.user_id ?? linha.profile_id) as string | undefined;
          if (dono && dono !== eu) vazamentos.push(`${papel} vê linha de ${dono} em ${t}`);
        }
      }
      // Valor de bolsa: só a coordenação (decisão de 05/12/2026).
      if (papel !== 'coordenadorB') {
        const { linhas } = await ler(request, 'scholarship_values', jwt);
        if (linhas.length) vazamentos.push(`${papel} vê ${linhas.length} valor(es) de bolsa`);
      }
    }
    expect(vazamentos).toEqual([]);
  });

  test('4. ninguém se promove nem aprova o próprio plano pela API @rapida', async ({ request }) => {
    const jwt = await token(request, 'bolsista');
    const eu = SEED.usuarios.bolsista;
    const passou: string[] = [];
    const tentar = async (
      descricao: string,
      metodo: 'post' | 'patch' | 'delete',
      caminho: string,
      dados?: unknown,
    ) => {
      const r = await request[metodo](`${API}/rest/v1/${caminho}`, {
        headers: cabecalhos(jwt),
        data: dados,
      });
      const corpo = r.ok() ? ((await r.json().catch(() => [])) as unknown[]) : [];
      // Sucesso de verdade = resposta 2xx com linha(s) afetada(s).
      if (r.ok() && Array.isArray(corpo) && corpo.length > 0) passou.push(descricao);
    };

    await tentar('virar administrador da plataforma', 'post', 'platform_admins', { user_id: eu });
    await tentar('entrar como revisor num projeto do outro laboratório', 'post', 'memberships', {
      project_id: SEED.projetoB,
      user_id: eu,
      role: 'REVIEWER',
      status: 'ACTIVE',
    });
    await tentar('virar revisor no próprio projeto', 'patch', `memberships?user_id=eq.${eu}`, {
      role: 'REVIEWER',
    });
    await tentar(
      'homologar o próprio plano direto na tabela',
      'patch',
      `work_plans?id=eq.${SEED.planoBolsista}`,
      { status: 'APPROVED' },
    );
    await tentar('apagar o histórico de auditoria', 'delete', 'audit_log?id=not.is.null');
    await tentar('mandar notificação em nome do app', 'post', 'notifications', {
      user_id: SEED.usuarios.colega,
      lab_id: SEED.labA,
      kind: 'RELATORIO_VENCENDO',
      title: 'teste',
    });
    await tentar(
      'mudar o nome de outra pessoa',
      'patch',
      `profiles?id=eq.${SEED.usuarios.colega}`,
      {
        full_name: 'Robô',
      },
    );
    expect(passou, 'Escritas que deveriam ter sido barradas').toEqual([]);
  });
});
