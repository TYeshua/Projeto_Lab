/**
 * Modo demonstração: o app roda com dados sintéticos (as mesmas fixtures do banco de telas),
 * sem Supabase e sem salvar nada. Serve para ver como cada papel enxerga a informação antes de
 * criar uma conta real. Este módulo é pequeno e vai no pacote principal; o servidor simulado e
 * os dados ficam em src/demo/servidorDemo.ts, baixados só quando alguém entra na demonstração.
 */

export const CHAVE_DEMO = 'lab-manager:demonstracao';
/** URL fictícia: nenhuma requisição sai do navegador (o fetch do cliente é substituído). */
export const URL_DEMO = 'https://demonstracao.supabase.co';
export const CHAVE_SESSAO_DEMO = 'sb-demonstracao-auth-token';

export const PERFIS_DEMO = [
  {
    id: 'pesquisador-ic',
    rotulo: 'Bolsista de IC',
    descricao: 'Plano homologado, em dia, com o relatório da semana em aberto.',
  },
  {
    id: 'pesquisador-com-atraso',
    rotulo: 'Mestrando com atrasos',
    descricao: 'Dois relatórios atrasados, um ajuste pedido e um desvio de escopo.',
  },
  {
    id: 'orientador-posdoc',
    rotulo: 'Orientadora pós-doc',
    descricao: 'Orienta três bolsistas e tem o próprio plano devolvido para ajustes.',
  },
  {
    id: 'coordenacao-40-bolsistas',
    rotulo: 'Coordenação de laboratório',
    descricao: 'Três projetos, 40 bolsistas, fila de revisão e métricas do piloto.',
  },
  {
    id: 'pessoa-em-dois-labs',
    rotulo: 'Pessoa em dois laboratórios',
    descricao: 'Pesquisa num laboratório e é vice-coordenador em outro.',
  },
  {
    id: 'admin',
    rotulo: 'Administração da plataforma',
    descricao: 'Painel da plataforma, opiniões recebidas e erros de cliente.',
  },
] as const;

export type PerfilDemo = (typeof PERFIS_DEMO)[number]['id'];

function ehPerfil(valor: string | null): valor is PerfilDemo {
  return PERFIS_DEMO.some((p) => p.id === valor);
}

/** Perfil da demonstração em uso neste navegador, ou null fora dela. */
export function perfilDemoAtivo(): PerfilDemo | null {
  try {
    const valor = window.localStorage.getItem(CHAVE_DEMO);
    return ehPerfil(valor) ? valor : null;
  } catch {
    return null;
  }
}

export function rotuloDoPerfil(perfil: PerfilDemo): string {
  return PERFIS_DEMO.find((p) => p.id === perfil)?.rotulo ?? perfil;
}

/** Grava a sessão sintética do perfil e recarrega o app já dentro da demonstração. */
export async function entrarNaDemonstracao(perfil: PerfilDemo): Promise<void> {
  const { sessaoDemo } = await import('./servidorDemo');
  const sessao = await sessaoDemo(perfil);
  window.localStorage.setItem(CHAVE_SESSAO_DEMO, JSON.stringify(sessao));
  window.localStorage.setItem(CHAVE_DEMO, perfil);
  window.location.assign('/');
}

/** Sai da demonstração e volta para a tela de entrada, com o Supabase real. */
export function sairDaDemonstracao(): void {
  try {
    window.localStorage.removeItem(CHAVE_DEMO);
    window.localStorage.removeItem(CHAVE_SESSAO_DEMO);
  } catch {
    // Sem armazenamento: a recarga já devolve o app ao modo normal.
  }
  window.location.assign('/entrar');
}
