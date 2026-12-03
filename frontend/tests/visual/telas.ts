// Matriz de telas da seção 7 da Fase 1D: cada rota com os cenários relevantes.
import { expect, type Page } from '@playwright/test';
import { carregarCenario, instalarMock, type Cenario } from './mock';

export interface Tela {
  /** Nome do arquivo (sem extensão). */
  nome: string;
  cenario: Cenario;
  /** Rota fixa ou chave em `rotas` da fixture. */
  rota: string;
  anonimo?: boolean;
  /** Uma das 12 telas-chave guardadas em docs/design/antes e depois. */
  chave?: boolean;
  /** Tela de trabalho: entra na medição da proporção 60/30/10. */
  trabalho?: boolean;
}

export const TELAS: Tela[] = [
  // Entrada e páginas públicas
  { nome: 'entrar', cenario: 'vazio', rota: '/entrar', anonimo: true, chave: true },
  { nome: 'cadastro', cenario: 'vazio', rota: '/cadastro', anonimo: true },
  { nome: 'recuperar-senha', cenario: 'vazio', rota: '/recuperar-senha', anonimo: true },
  { nome: 'convite', cenario: 'vazio', rota: '/convite/K7QF-2M9X', anonimo: true },
  { nome: 'termos', cenario: 'vazio', rota: '/termos', anonimo: true },
  { nome: 'privacidade', cenario: 'vazio', rota: '/privacidade', anonimo: true },
  { nome: 'comecar', cenario: 'vazio', rota: '/' },
  { nome: 'pagina-inexistente', cenario: 'pesquisador-ic', rota: '/pagina-que-nao-existe' },

  // Início por papel
  { nome: 'inicio-pesquisador', cenario: 'pesquisador-ic', rota: '/', chave: true, trabalho: true },
  {
    nome: 'inicio-pesquisador-atraso',
    cenario: 'pesquisador-com-atraso',
    rota: '/',
    trabalho: true,
  },
  { nome: 'inicio-supervisor', cenario: 'orientador-posdoc', rota: '/', trabalho: true },
  {
    nome: 'inicio-coordenacao',
    cenario: 'coordenacao-40-bolsistas',
    rota: '/',
    chave: true,
    trabalho: true,
  },
  { nome: 'inicio-dois-labs', cenario: 'pessoa-em-dois-labs', rota: '/' },

  // Pesquisador
  { nome: 'plano', cenario: 'pesquisador-ic', rota: 'plano' },
  { nome: 'prazos', cenario: 'pesquisador-com-atraso', rota: 'prazos' },
  {
    nome: 'formulario-relatorio',
    cenario: 'pesquisador-ic',
    rota: 'formulario',
    chave: true,
    trabalho: true,
  },
  { nome: 'relatorio-enviado', cenario: 'pesquisador-ic', rota: 'relatorioEnviado' },
  { nome: 'relatorio-ajuste', cenario: 'pesquisador-com-atraso', rota: 'ajuste' },
  {
    nome: 'editor-plano',
    cenario: 'orientador-posdoc',
    rota: 'editor',
    chave: true,
    trabalho: true,
  },

  // Supervisão e coordenação
  { nome: 'fila', cenario: 'coordenacao-40-bolsistas', rota: 'fila', chave: true, trabalho: true },
  {
    nome: 'revisao',
    cenario: 'coordenacao-40-bolsistas',
    rota: 'revisao',
    chave: true,
    trabalho: true,
  },
  { nome: 'revisar-plano', cenario: 'coordenacao-40-bolsistas', rota: 'planoRevisar' },
  { nome: 'laboratorios', cenario: 'coordenacao-40-bolsistas', rota: 'laboratorios' },
  {
    nome: 'laboratorio',
    cenario: 'coordenacao-40-bolsistas',
    rota: 'laboratorio',
    chave: true,
    trabalho: true,
  },
  {
    nome: 'projeto',
    cenario: 'coordenacao-40-bolsistas',
    rota: 'projeto',
    chave: true,
    trabalho: true,
  },
  {
    nome: 'metricas',
    cenario: 'coordenacao-40-bolsistas',
    rota: 'metricas',
    chave: true,
    trabalho: true,
  },
  { nome: 'admin', cenario: 'admin', rota: 'admin', chave: true },
  { nome: 'diagnostico', cenario: 'admin', rota: 'diagnostico' },
  { nome: 'perfil', cenario: 'pesquisador-ic', rota: '/perfil', chave: true, trabalho: true },
];

export function resolverRota(tela: Tela): string {
  if (tela.rota.startsWith('/')) return tela.rota;
  const rota = carregarCenario(tela.cenario).rotas[tela.rota];
  if (!rota) throw new Error(`Rota "${tela.rota}" não existe no cenário ${tela.cenario}`);
  return rota;
}

/** Abre a tela com o mock e espera os dados e as fontes carregarem. */
export async function abrirTela(page: Page, tela: Tela) {
  await instalarMock(page, tela.cenario, { anonimo: tela.anonimo });
  await page.goto(resolverRota(tela));
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(/^Carregando|^Verificando seus termos/)).toHaveCount(0, {
    timeout: 15_000,
  });
  await page.evaluate(() => document.fonts.ready);
  // Mais um ciclo para consultas encadeadas (ex.: prazos depois do plano).
  await page.waitForLoadState('networkidle');
}
