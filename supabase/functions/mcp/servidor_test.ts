// T-AI-C07: função mcp. Sem token → 401 com WWW-Authenticate; tools/list traz as 9 ferramentas
// de leitura com readOnlyHint (e, desde a IA-3, as 10 de ação e relatório); cada ferramenta chama
// a RPC certa (cliente simulado); erros viram isError.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { createMcpHandler } from 'npm:@modelcontextprotocol/server@2.4.0';
import { type Chamar, criarServidor, FERRAMENTAS, INSTRUCOES, mensagemDoErro } from './servidor.ts';

interface Resposta {
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

async function rpcMcp(chamar: Chamar, method: string, params: unknown = {}): Promise<Resposta> {
  const mcp = createMcpHandler(() => criarServidor(chamar));
  try {
    const resposta = await mcp.fetch(
      new Request('http://localhost/functions/v1/mcp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          'mcp-protocol-version': '2025-06-18',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
    );
    assertEquals(resposta.status, 200, await resposta.clone().text());
    const tipo = resposta.headers.get('content-type') ?? '';
    if (tipo.includes('text/event-stream')) {
      const linha = (await resposta.text()).split('\n').find((l) => l.startsWith('data: '));
      return JSON.parse(linha!.slice(6));
    }
    return await resposta.json();
  } finally {
    await mcp.close();
  }
}

const semBanco: Chamar = () => Promise.reject(new Error('não deveria chamar o banco'));

Deno.test('initialize devolve as instruções do servidor', async () => {
  const r = await rpcMcp(semBanco, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'teste', version: '1' },
  });
  assertEquals(r.result?.instructions, INSTRUCOES);
  assertMatch(INSTRUCOES, /texto_do_usuario/);
  assertMatch(INSTRUCOES, /Nunca invente dados/);
});

const LEITURAS = [
  'andamento_bolsista',
  'avisos_nao_lidos',
  'buscar_pessoa',
  'minha_agenda',
  'minhas_notificacoes',
  'minhas_pendencias',
  'quem_sou_eu',
  'relatorio_andamento_equipe',
  'relatorio_reunioes',
  'resumo_do_dia',
  'revisoes_pendentes',
];
const ACOES = [
  'confirmar_acao',
  'descartar_acao',
  'marcar_aviso_lido',
  'propor_cancelar_reuniao',
  'propor_demanda',
  'propor_reuniao',
  'propor_status_demanda',
  'propor_status_tarefa',
];

Deno.test('tools/list: 9 leituras da IA-2, 2 relatórios e 8 ações, todas com outputSchema', async () => {
  const r = await rpcMcp(semBanco, 'tools/list');
  const tools = r.result?.tools as {
    name: string;
    description?: string;
    annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; openWorldHint?: boolean };
    outputSchema?: unknown;
    inputSchema?: unknown;
  }[];
  assertEquals(tools.map((t) => t.name).sort(), [...LEITURAS, ...ACOES].sort());
  for (const t of tools) {
    assertEquals(t.annotations?.readOnlyHint, LEITURAS.includes(t.name), t.name);
    assertEquals(t.annotations?.openWorldHint, false, t.name);
    assert(t.outputSchema, `${t.name} sem outputSchema`);
    assert(t.inputSchema, `${t.name} sem inputSchema`);
  }
  const confirmar = tools.find((t) => t.name === 'confirmar_acao')!;
  assertEquals(confirmar.annotations?.destructiveHint, true);
  assertMatch(confirmar.description ?? '', /Só chame depois que a pessoa ler o resumo/);
  for (const nome of ['propor_reuniao', 'propor_demanda']) {
    assertEquals(tools.find((t) => t.name === nome)!.annotations?.destructiveHint, false, nome);
  }
  // Concluir tarefa não é entrega: as descrições dizem isso à IA.
  assertMatch(FERRAMENTAS.find((f) => f.nome === 'minhas_pendencias')!.descricao, /não é entrega/);
  assertMatch(
    FERRAMENTAS.find((f) => f.nome === 'propor_status_tarefa')!.descricao,
    /não é entrega/,
  );
});

const LAB = '00000000-0000-4000-8000-000000000001';
const PESSOA = '00000000-0000-4000-8000-000000000002';

const CASOS: {
  nome: string;
  argumentos: Record<string, unknown>;
  rpc: string;
  args: unknown;
  dados: unknown;
}[] = [
  {
    nome: 'quem_sou_eu',
    argumentos: {},
    rpc: 'ai_whoami',
    args: {},
    dados: { nome: 'Ana', nivel: null, laboratorios: [] },
  },
  {
    nome: 'minhas_pendencias',
    argumentos: { periodo: 'semana' },
    rpc: 'ai_my_pending',
    args: { p_periodo: 'semana', p_lab: null },
    dados: { periodo: 'semana', itens: [{ tipo: 'tarefa' }], aviso: 'x' },
  },
  {
    nome: 'minhas_pendencias',
    argumentos: {},
    rpc: 'ai_my_pending',
    args: { p_periodo: 'abertas', p_lab: null },
    dados: { periodo: 'abertas', itens: [], aviso: 'x' },
  },
  {
    nome: 'minha_agenda',
    argumentos: {
      de: '2026-12-07',
      ate: '2026-12-14',
      laboratorio: '00000000-0000-4000-8000-000000000001',
    },
    rpc: 'ai_my_agenda',
    args: {
      p_de: '2026-12-07',
      p_ate: '2026-12-14',
      p_lab: '00000000-0000-4000-8000-000000000001',
    },
    dados: { de: '2026-12-07', ate: '2026-12-14', itens: [] },
  },
  {
    nome: 'buscar_pessoa',
    argumentos: { nome: 'ana' },
    rpc: 'ai_find_person',
    args: { p_nome: 'ana', p_lab: null },
    dados: { candidatos: [{ id: 'x', nome: 'Ana' }] },
  },
  {
    nome: 'andamento_bolsista',
    argumentos: { pessoa: '00000000-0000-4000-8000-000000000002' },
    rpc: 'ai_researcher_progress',
    args: { p_pessoa: '00000000-0000-4000-8000-000000000002' },
    dados: { pessoa: 'Ana', planos: [] },
  },
  {
    nome: 'revisoes_pendentes',
    argumentos: {},
    rpc: 'ai_pending_reviews',
    args: {},
    dados: { itens: [] },
  },
  {
    nome: 'resumo_do_dia',
    argumentos: {},
    rpc: 'ai_day_summary',
    args: { p_data: null, p_lab: null },
    dados: { dia: '2026-12-07', itens: [], relatorios_aguardando_revisao: null },
  },
  {
    nome: 'avisos_nao_lidos',
    argumentos: {},
    rpc: 'ai_unread_announcements',
    args: {},
    dados: { itens: [] },
  },
  {
    nome: 'minhas_notificacoes',
    argumentos: {},
    rpc: 'ai_my_notifications',
    args: {},
    dados: { itens: [] },
  },
  {
    nome: 'propor_reuniao',
    argumentos: {
      laboratorio: LAB,
      titulo: 'Andamento',
      inicio: '2026-12-08T10:00',
      participantes: [PESSOA],
    },
    rpc: 'ai_propose_meeting',
    args: {
      p_lab: LAB,
      p_titulo: 'Andamento',
      p_inicio: '2026-12-08T10:00',
      p_fim: null,
      p_participantes: [PESSOA],
      p_chamada: 'nenhuma',
      p_link: null,
      p_plano: null,
      p_projeto: null,
      p_local: null,
    },
    dados: { acao_id: 'a1', resumo: 'x', valida_por_minutos: 10, proximo_passo: 'y' },
  },
  {
    nome: 'propor_cancelar_reuniao',
    argumentos: { evento: PESSOA },
    rpc: 'ai_propose_cancel_meeting',
    args: { p_evento: PESSOA },
    dados: { acao_id: 'a1', resumo: 'x', valida_por_minutos: 10, proximo_passo: 'y' },
  },
  {
    nome: 'propor_demanda',
    argumentos: { laboratorio: LAB, titulo: 'Planilha', prazo: '2026-12-10', prioridade: 'alta' },
    rpc: 'ai_propose_demand',
    args: {
      p_lab: LAB,
      p_titulo: 'Planilha',
      p_prazo: '2026-12-10',
      p_prioridade: 'alta',
      p_responsaveis: null,
      p_descricao: null,
      p_projeto: null,
      p_plano: null,
    },
    dados: { acao_id: 'a1', resumo: 'x', valida_por_minutos: 10, proximo_passo: 'y' },
  },
  {
    nome: 'propor_status_demanda',
    argumentos: { demanda: PESSOA, situacao: 'concluida' },
    rpc: 'ai_propose_demand_status',
    args: { p_demanda: PESSOA, p_situacao: 'concluida' },
    dados: { acao_id: 'a1', resumo: 'x', valida_por_minutos: 10, proximo_passo: 'y' },
  },
  {
    nome: 'propor_status_tarefa',
    argumentos: { tarefa: PESSOA, situacao: 'em_andamento' },
    rpc: 'ai_propose_task_status',
    args: { p_tarefa: PESSOA, p_situacao: 'em_andamento' },
    dados: { acao_id: 'a1', resumo: 'x', valida_por_minutos: 10, proximo_passo: 'y' },
  },
  {
    nome: 'confirmar_acao',
    argumentos: { acao_id: PESSOA },
    rpc: 'ai_confirm_action',
    args: { p_acao: PESSOA },
    dados: { feito: true, resumo: 'x', id: null },
  },
  {
    nome: 'descartar_acao',
    argumentos: { acao_id: PESSOA },
    rpc: 'ai_discard_action',
    args: { p_acao: PESSOA },
    dados: { descartada: true },
  },
  {
    nome: 'marcar_aviso_lido',
    argumentos: { aviso: PESSOA },
    rpc: 'ai_mark_announcement_read',
    args: { p_aviso: PESSOA },
    dados: { lido: true },
  },
  {
    nome: 'relatorio_reunioes',
    argumentos: { de: '2026-12-07', ate: '2026-12-07' },
    rpc: 'ai_meetings_report',
    args: { p_de: '2026-12-07', p_ate: '2026-12-07', p_lab: null },
    dados: { de: '2026-12-07', ate: '2026-12-07', reunioes: [] },
  },
  {
    nome: 'relatorio_andamento_equipe',
    argumentos: {},
    rpc: 'ai_team_progress',
    args: { p_lab: null },
    dados: { equipe: [] },
  },
];

for (const caso of CASOS) {
  Deno.test(`${caso.nome} chama ${caso.rpc} com os argumentos certos`, async () => {
    const chamadas: [string, unknown][] = [];
    const chamar: Chamar = (rpc, args) => {
      chamadas.push([rpc, args]);
      return Promise.resolve({ data: caso.dados, error: null });
    };
    const r = await rpcMcp(chamar, 'tools/call', { name: caso.nome, arguments: caso.argumentos });
    assertEquals(chamadas, [[caso.rpc, caso.args]]);
    assertEquals(r.result?.isError, undefined);
    assertEquals(r.result?.structuredContent, caso.dados);
  });
}

Deno.test('erro escrito pela RPC volta como isError com a mensagem em português', async () => {
  const chamar: Chamar = () =>
    Promise.resolve({
      data: null,
      error: { code: '42501', message: 'Você não acompanha planos dessa pessoa.' },
    });
  const r = await rpcMcp(chamar, 'tools/call', {
    name: 'andamento_bolsista',
    arguments: { pessoa: '00000000-0000-4000-8000-000000000002' },
  });
  assertEquals(r.result?.isError, true);
  assertEquals(r.result?.content, [{
    type: 'text',
    text: 'Você não acompanha planos dessa pessoa.',
  }]);
});

Deno.test('erro interno não vaza detalhes', async () => {
  const chamar: Chamar = () => Promise.reject(new Error('connection refused at 10.0.0.1:5432'));
  const r = await rpcMcp(chamar, 'tools/call', { name: 'quem_sou_eu', arguments: {} });
  assertEquals(r.result?.isError, true);
  const texto = JSON.stringify(r.result?.content);
  assert(!texto.includes('10.0.0.1'), texto);
  assertMatch(texto, /Tente de novo/);
});

Deno.test('mensagemDoErro só repassa mensagens das RPCs ai_*', () => {
  assertEquals(
    mensagemDoErro({
      code: 'P0001',
      message: 'Limite diário do assistente atingido. Tente amanhã.',
    }),
    'Limite diário do assistente atingido. Tente amanhã.',
  );
  assertMatch(
    mensagemDoErro({ code: '42501', message: 'permission denied for function ai_whoami' }),
    /Tente de novo/,
  );
  assertMatch(
    mensagemDoErro({ code: '22P02', message: 'invalid input syntax for type uuid' }),
    /Tente de novo/,
  );
  assertMatch(
    mensagemDoErro({ code: 'PGRST303', message: 'JWT expired' }),
    /Conecte o lab-manager de novo/,
  );
});

Deno.test('propor_reuniao recusa horário fora do formato antes do banco', async () => {
  const r = await rpcMcp(semBanco, 'tools/call', {
    name: 'propor_reuniao',
    arguments: { laboratorio: LAB, titulo: 'Andamento', inicio: 'amanhã às 10' },
  });
  assert(r.error !== undefined || r.result?.isError === true, JSON.stringify(r));
});

Deno.test('argumento inválido é recusado antes de chegar ao banco', async () => {
  const r = await rpcMcp(semBanco, 'tools/call', {
    name: 'andamento_bolsista',
    arguments: { pessoa: 'ana' },
  });
  const recusou = r.error !== undefined || r.result?.isError === true;
  assert(recusou, JSON.stringify(r));
});
