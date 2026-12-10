// Gera as fixtures do banco de telas simuladas (tests/visual/fixtures/*.json).
// Determinístico: mesma saída a cada execução. Rode com `node tests/visual/fixtures/gerar-fixtures.mjs`.
//
// "Hoje" das capturas é quarta-feira, 02/12/2026, 10:30 em Belém (ver tests/visual/mock.ts).
// Cada cenário descreve UMA pessoa logada e o que o banco devolveria para ela (RLS já aplicada).

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const HOJE = '2026-12-02';

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** PRNG determinístico (mulberry32). */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREFIXO = {
  usuario: 'a1000000',
  lab: 'b1000000',
  projeto: 'c1000000',
  plano: 'd1000000',
  prazo: 'e1000000',
  relatorio: 'f1000000',
  vinculo: '11000000',
  convite: '21000000',
  orientacao: '31000000',
  atividade: '41000000',
  objetivo: '51000000',
  etapa: '61000000',
  referencia: '71000000',
  evidencia: '81000000',
  revisao: '91000000',
  comentario: 'aa100000',
  opiniao: 'ab100000',
  erro: 'ac100000',
  relAtividade: 'ad100000',
  bolsa: 'ae100000',
  dependencia: 'af100000',
  coluna: 'b2000000',
  tarefa: 'b3000000',
  rotulo: 'b4000000',
};
const contadores = {};
function id(tipo, n) {
  const num = n ?? (contadores[tipo] = (contadores[tipo] ?? 0) + 1);
  return `${PREFIXO[tipo]}-0000-4000-8000-${num.toString(16).padStart(12, '0')}`;
}

const DIA_MS = 86_400_000;
const toDate = (iso) => new Date(`${iso}T12:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);
const addDias = (isoDia, n) => iso(new Date(toDate(isoDia).getTime() + n * DIA_MS));
/** Horário em Belém (UTC−3) convertido para ISO UTC. */
const emBelem = (isoDia, hh, mm = 0) =>
  new Date(Date.UTC(...isoDia.split('-').map((v, i) => Number(v) - (i === 1 ? 1 : 0)), hh + 3, mm))
    .toISOString()
    .replace('.000Z', '+00:00');

/** Prazos semanais: segunda a domingo, vencendo na sexta da mesma semana. */
function prazosSemanais(inicio, fim) {
  const lista = [];
  for (let s = inicio; s <= fim; s = addDias(s, 7)) {
    const fimPeriodo = addDias(s, 6) > fim ? fim : addDias(s, 6);
    const venc = addDias(s, 4) > fimPeriodo ? fimPeriodo : addDias(s, 4);
    lista.push({ period_start: s, period_end: fimPeriodo, due_date: venc });
  }
  return lista;
}

// ---------------------------------------------------------------------------
// Pessoas, laboratórios e projetos
// ---------------------------------------------------------------------------

const P = {
  helena: {
    id: id('usuario', 1),
    nome: 'Helena Duarte Vasconcelos',
    nivel: 'OUTRO',
    email: 'helena.vasconcelos@universidade.example',
  },
  rafael: {
    id: id('usuario', 2),
    nome: 'Rafael Tavares Monteiro',
    nivel: 'DOUTORADO',
    email: 'rafael.monteiro@universidade.example',
  },
  ana: {
    id: id('usuario', 3),
    nome: 'Ana Clara Ribeiro Lobato',
    nivel: 'IC',
    email: 'ana.lobato@discente.universidade.example',
  },
  joao: {
    id: id('usuario', 4),
    nome: 'João Victor Pantoja Ramos',
    nivel: 'MESTRADO',
    email: 'joao.pantoja@discente.universidade.example',
  },
  marina: {
    id: id('usuario', 5),
    nome: 'Marina Assunção Farias',
    nivel: 'POSDOC',
    email: 'marina.farias@universidade.example',
  },
  lucas: {
    id: id('usuario', 6),
    nome: 'Lucas Ferreira Sarmento',
    nivel: 'DOUTORADO',
    email: 'lucas.sarmento@universidade.example',
  },
  paulo: {
    id: id('usuario', 7),
    nome: 'Paulo Roberto Cardoso',
    nivel: 'OUTRO',
    email: 'paulo.cardoso@universidade.example',
  },
  beatriz: {
    id: id('usuario', 8),
    nome: 'Beatriz Nogueira Amaral',
    nivel: 'IC',
    email: 'beatriz.amaral@discente.universidade.example',
  },
  igor: {
    id: id('usuario', 9),
    nome: 'Igor Matheus Quaresma',
    nivel: 'IC',
    email: 'igor.quaresma@discente.universidade.example',
  },
  larissa: {
    id: id('usuario', 10),
    nome: 'Larissa Moraes Brito',
    nivel: 'IC',
    email: 'larissa.brito@discente.universidade.example',
  },
  tiago: {
    id: id('usuario', 11),
    nome: 'Tiago Henrique Corrêa',
    nivel: 'MESTRADO',
    email: 'tiago.correa@discente.universidade.example',
  },
  cecilia: {
    id: id('usuario', 12),
    nome: 'Cecília Batista Guedes',
    nivel: 'OUTRO',
    email: 'cecilia.guedes@outra-universidade.example',
  },
};

const PRIMEIROS = [
  'Gabriel',
  'Letícia',
  'Matheus',
  'Juliana',
  'Pedro Henrique',
  'Camila',
  'Felipe',
  'Yasmin',
  'Leonardo',
  'Bianca',
  'Arthur',
  'Raissa',
  'Eduardo',
  'Thaís',
  'Vinícius',
  'Isabela',
  'Daniel',
  'Lorena',
  'Samuel',
  'Natália',
  'Caio',
  'Fernanda',
  'Wesley',
  'Amanda',
  'Henrique',
  'Priscila',
  'Murilo',
  'Jéssica',
  'Kauã',
  'Rebeca',
  'Otávio',
  'Débora',
  'Renan',
  'Mirela',
  'Alan',
];
const SOBRENOMES = [
  'Barbosa',
  'Cardoso',
  'Pinheiro',
  'Sena',
  'Albuquerque',
  'Miranda',
  'Lima',
  'Rodrigues',
  'Teixeira',
  'Nascimento',
  'Paixão',
  'Cunha',
  'Siqueira',
  'Lobo',
  'Magno',
  'Pereira',
  'Coelho',
  'Amoras',
  'Bentes',
  'Sodré',
  'Leão',
  'Valente',
  'Furtado',
  'Melo',
  'Rocha',
  'Peixoto',
  'Brandão',
  'Neves',
];

const LAB_LASP = {
  id: id('lab', 1),
  name: 'Laboratório de Simulação de Poços',
  institution: 'Universidade Federal do Pará',
  coordinator_id: P.helena.id,
  vice_coordinator_id: P.rafael.id,
  timezone: 'America/Belem',
};
const LAB_GEOMEC = {
  id: id('lab', 2),
  name: 'Laboratório de Geomecânica Computacional',
  institution: 'Universidade Federal do Oeste do Pará',
  coordinator_id: P.cecilia.id,
  vice_coordinator_id: P.lucas.id,
  timezone: 'America/Santarem',
};
const LAB_ADMIN = {
  id: id('lab', 3),
  name: 'Laboratório de Fluidos de Perfuração',
  institution: 'Universidade Federal do Pará',
  coordinator_id: P.paulo.id,
  vice_coordinator_id: null,
  timezone: 'America/Belem',
};

const PROJ = {
  perf: {
    id: id('projeto', 1),
    lab_id: LAB_LASP.id,
    code: 'PERF-02',
    title: 'Perfuração direcional em águas profundas',
    active: true,
  },
  reserv: {
    id: id('projeto', 2),
    lab_id: LAB_LASP.id,
    code: 'RESERV-01',
    title: 'Caracterização de reservatórios carbonáticos',
    active: true,
  },
  hidra: {
    id: id('projeto', 3),
    lab_id: LAB_LASP.id,
    code: 'HIDRA-04',
    title: 'Hidráulica de poços e controle de kick',
    active: true,
  },
  geo: {
    id: id('projeto', 4),
    lab_id: LAB_GEOMEC.id,
    code: 'GEO-11',
    title: 'Estabilidade de poços em folhelhos',
    active: true,
  },
  fluid: {
    id: id('projeto', 5),
    lab_id: LAB_ADMIN.id,
    code: 'FLUID-03',
    title: 'Fluidos à base de ésteres vegetais',
    active: true,
  },
};
const projetoEmbed = (pr, lab) => ({
  id: pr.id,
  code: pr.code,
  title: pr.title,
  lab_id: lab.id,
  lab: { id: lab.id, name: lab.name, timezone: lab.timezone },
});
const LAB_DE = { [LAB_LASP.id]: LAB_LASP, [LAB_GEOMEC.id]: LAB_GEOMEC, [LAB_ADMIN.id]: LAB_ADMIN };
const PROJ_POR_ID = Object.fromEntries(Object.values(PROJ).map((p) => [p.id, p]));

// ---------------------------------------------------------------------------
// Conteúdo textual plausível
// ---------------------------------------------------------------------------

const TITULOS = {
  perf: [
    'Simulador didático de perfuração direcional',
    'Modelagem do torque e arraste em poços de longo afastamento',
    'Otimização da taxa de penetração com dados de sondagem',
    'Detecção de vibração torcional em colunas de perfuração',
    'Trajetórias tipo S em campos do pré-sal',
  ],
  reserv: [
    'Porosidade de carbonatos a partir de perfis de imagem',
    'Classificação de fácies com aprendizado de máquina',
    'Permeabilidade relativa em rochas microporosas',
    'Ajuste de histórico em modelo de dupla porosidade',
  ],
  hidra: [
    'Perda de carga em fluidos não newtonianos',
    'Simulação de kick em poços de alta pressão',
    'Janela operacional de peso de lama em águas profundas',
    'Limpeza de poço em trechos de alta inclinação',
  ],
  geo: ['Estabilidade de poços em folhelhos reativos', 'Calibração de modelo geomecânico 1D'],
  fluid: ['Reologia de fluidos à base de ésteres de babaçu'],
};

const RELATOS = [
  'Implementei o cálculo da pressão hidrostática por trecho do poço e comparei com a planilha do professor. A diferença ficou abaixo de 0,8% nos três casos de teste.',
  'Revisei quatro artigos sobre torque e arraste (Johancsik, 1984; Aadnøy, 2010 e dois do SPE Journal) e montei uma tabela comparando os coeficientes de atrito usados.',
  'Ajustei a malha do modelo de elementos finitos e rodei a análise de sensibilidade para o peso sobre a broca. Os gráficos estão na pasta compartilhada do projeto.',
  'Organizei os dados de sondagem do poço 7-BRSA e limpei 1.240 linhas com leituras duplicadas. Comecei a análise exploratória da taxa de penetração.',
  'Escrevi a seção de metodologia do resumo para o Seminário de Iniciação Científica e enviei para a orientadora revisar.',
  'Testei o modelo de Bingham contra o de lei de potência com os dados de reometria do laboratório. O de lei de potência teve erro médio de 6,2%.',
  'Participei da reunião do grupo e apresentei os resultados parciais da trajetória tipo J. Recebi sugestões para incluir o efeito da tortuosidade.',
  'Corrigi o cálculo do dogleg severity, que estava em graus por metro em vez de graus por 30 m. Atualizei os testes automatizados.',
  'Comecei a interface do simulador em Python com Streamlit: entrada da trajetória, gráfico 3D do poço e exportação em CSV.',
  'Fiz o levantamento bibliográfico sobre estabilidade de poços em folhelhos e separei 11 referências para a revisão.',
];
const BLOQUEIOS = [
  'O servidor do laboratório ficou fora do ar na terça e perdi meio dia de simulação.',
  'Ainda não recebi os dados de perfil do poço 3-RJS; pedi novamente ao técnico.',
  '',
  'Tive dúvida sobre a condição de contorno no fundo do poço; vou levar para a reunião.',
  '',
  '',
];
const PROXIMOS = [
  'Validar o modelo com o caso do poço de referência e escrever o resultado.',
  'Terminar o gráfico de sensibilidade e começar o rascunho do relatório parcial.',
  'Rodar os três cenários restantes e comparar com a literatura.',
  'Revisar o texto com as sugestões da orientadora.',
  'Implementar a exportação do relatório em PDF no simulador.',
];

function conteudoPlano(chaveProjeto, titulo, inicio, fim, sementes) {
  const r = prng(sementes);
  const objetivos = [
    {
      type: 'SPECIFIC_OBJECTIVE',
      description: 'Revisar a literatura sobre o tema e os modelos usados na indústria',
    },
    {
      type: 'SPECIFIC_OBJECTIVE',
      description: 'Implementar e validar o modelo numérico com dados de campo',
    },
    {
      type: 'SPECIFIC_OBJECTIVE',
      description: 'Documentar os resultados em relatório técnico e resumo para evento',
    },
    {
      type: 'EXPECTED_RESULT',
      description: 'Protótipo funcional do simulador com testes automatizados',
    },
    {
      type: 'EXPECTED_RESULT',
      description: 'Resumo aceito no Seminário de Iniciação Científica da UFPA',
    },
  ].map((o, i) => ({ id: id('objetivo'), ...o, position: i }));
  const etapas = [
    {
      title: 'Revisão bibliográfica',
      description: 'Levantamento em bases SPE OnePetro, Scopus e periódicos da CAPES.',
    },
    {
      title: 'Modelagem e implementação',
      description: 'Implementação em Python com testes de regressão.',
    },
    {
      title: 'Validação e escrita',
      description: 'Comparação com casos publicados e escrita do relatório final.',
    },
  ].map((e, i) => ({ id: id('etapa'), objective_id: objetivos[i].id, ...e, position: i }));
  const atividades = [
    {
      title: 'Levantamento bibliográfico',
      category: 'METHODOLOGY',
      start_month: 1,
      end_month: 3,
      step: 0,
    },
    {
      title: 'Implementação do modelo hidráulico',
      category: 'METHODOLOGY',
      start_month: 3,
      end_month: 7,
      step: 1,
    },
    {
      title: 'Testes com dados de campo',
      category: 'METHODOLOGY',
      start_month: 6,
      end_month: 9,
      step: 1,
    },
    {
      title: 'Registro do software no INPI',
      category: 'IP_SOFTWARE',
      start_month: 9,
      end_month: 10,
      step: 2,
    },
    {
      title: 'Resumo para o seminário de IC',
      category: 'PUBLICATION',
      start_month: 10,
      end_month: 11,
      step: 2,
    },
    {
      title: 'Relatório final',
      category: 'INSTITUTIONAL',
      start_month: 11,
      end_month: 12,
      step: 2,
    },
  ].map((a, i) => {
    // Fase 2A (Bloco B): datas a partir dos meses, com a mesma conta do banco.
    const ano = Number(inicio.slice(0, 4));
    const mes = Number(inicio.slice(5, 7)) - 1;
    const dia = (d) => d.toISOString().slice(0, 10);
    return {
      id: id('atividade'),
      step_id: etapas[a.step].id,
      title: a.title,
      category: a.category,
      start_month: a.start_month,
      end_month: a.end_month,
      position: i,
      parent_id: null,
      level: 'MACRO',
      // Presas à vigência, como no banco (schedule_dates_of_months).
      start_date: ((d) => (d < inicio ? inicio : d))(
        dia(new Date(Date.UTC(ano, mes + a.start_month - 1, 1))),
      ),
      end_date: ((d) => (d > fim ? fim : d))(dia(new Date(Date.UTC(ano, mes + a.end_month, 0)))),
      is_milestone: false,
      responsible_id: null,
    };
  });
  // O registro no INPI depende dos testes com dados de campo.
  const dependencias = [
    {
      id: id('dependencia'),
      predecessor_id: atividades[2].id,
      successor_id: atividades[3].id,
      kind: 'FS',
    },
  ];
  const referencias = [
    'BOURGOYNE, A. T. et al. Applied Drilling Engineering. Richardson: SPE, 1986.',
    'AADNØY, B. S. Modern Well Design. 2. ed. Boca Raton: CRC Press, 2010.',
    'MITCHELL, R. F.; MISKA, S. Z. Fundamentals of Drilling Engineering. Richardson: SPE, 2011.',
    'ROCHA, L. A. S.; AZEVEDO, C. T. Projetos de Poços de Petróleo. 3. ed. Rio de Janeiro: Interciência, 2019.',
  ].map((c, i) => ({ id: id('referencia'), citation: c, position: i }));
  void r;
  return {
    title: titulo,
    call_notice: 'Edital PIBIC/PROPESP 2026–2027',
    grant_type: chaveProjeto === 'reserv' ? 'Mestrado CAPES' : 'PIBIC/CNPq',
    grant_modality: chaveProjeto === 'reserv' ? 'MESTRADO' : 'IC_PIBIC',
    knowledge_area: 'Engenharias · Engenharia de Petróleo',
    start_date: inicio,
    end_date: fim,
    summary:
      'Este plano propõe desenvolver e validar um modelo computacional aplicado ao projeto, com foco em casos de poços da Margem Equatorial e no uso didático em disciplinas de graduação.',
    introduction:
      'A perfuração de poços em águas profundas exige previsões confiáveis de pressões, cargas e trajetórias. Ferramentas didáticas abertas ainda são raras no ensino de engenharia de petróleo no Norte do país.',
    justification:
      'O laboratório já dispõe de dados de sondagem cedidos por parceiros e de uma base de código inicial. O plano aproveita esse material para formar o bolsista em modelagem e programação científica.',
    general_objective:
      'Desenvolver e validar um modelo computacional de apoio ao projeto de poços.',
    objectives: objetivos,
    steps: etapas,
    activities: atividades,
    dependencies: dependencias,
    references: referencias,
  };
}

function linhaPlano({
  pessoa,
  chaveProjeto,
  titulo,
  status,
  inicio,
  fim,
  atualizado,
  semente,
  ultimaAba,
}) {
  const pr = PROJ[chaveProjeto];
  const lab = LAB_DE[pr.lab_id];
  const aprovado = ['APPROVED', 'COMPLETED', 'SUSPENDED'].includes(status);
  return {
    id: id('plano'),
    project_id: pr.id,
    researcher_id: pessoa.id,
    status,
    updated_at: atualizado,
    report_frequency: aprovado ? 'WEEKLY' : null,
    due_weekday: aprovado ? 5 : null,
    due_day_of_month: null,
    require_image: false,
    editor_last_tab: ultimaAba ?? null,
    project: projetoEmbed(pr, lab),
    researcher: { full_name: pessoa.nome, academic_level: pessoa.nivel },
    ...conteudoPlano(chaveProjeto, titulo, inicio, fim, semente),
  };
}

/**
 * Prazos de um plano com o estado dos relatórios. `estados` é uma função (índice, prazo) → status
 * ou null (sem relatório). Prazos futuros (período começa depois de hoje) ficam sempre sem relatório.
 */
function montarPrazos(plano, estados) {
  const lista = prazosSemanais(plano.start_date, plano.end_date);
  return lista.map((p, i) => {
    const futuro = p.period_start > HOJE;
    const status = futuro ? null : estados(i, p);
    const slotId = id('prazo');
    const reportId = status ? id('relatorio') : null;
    // Envio típico: entre quinta e sexta da semana, à noite.
    const enviado = status
      ? emBelem(addDias(p.period_start, 3 + (i % 2)), 19 + (i % 3), 10 + ((i * 7) % 50))
      : null;
    return {
      slot_id: slotId,
      period_start: p.period_start,
      period_end: p.period_end,
      due_date: p.due_date,
      report_id: reportId,
      report_status: status,
      submitted_at: enviado,
    };
  });
}

function detalheRelatorio(plano, prazo, i, revisor, extra = {}) {
  const pr = PROJ_POR_ID[plano.project_id];
  const lab = LAB_DE[pr.lab_id];
  const ativs = plano.activities.filter((a) => a.start_month <= 4 && a.end_month >= 3).slice(0, 2);
  const revisoes = [];
  const status = prazo.report_status;
  if (status && status !== 'SUBMITTED') {
    const acao =
      status === 'VALIDATED'
        ? 'VALIDATE'
        : status === 'NEEDS_ADJUSTMENT'
          ? 'REQUEST_ADJUSTMENT'
          : 'FLAG_SCOPE';
    revisoes.push({
      id: id('revisao'),
      report_id: prazo.report_id,
      reviewer_id: revisor.id,
      action: acao,
      comment:
        acao === 'VALIDATE'
          ? null
          : acao === 'REQUEST_ADJUSTMENT'
            ? 'Inclua o gráfico de sensibilidade que você comentou e diga qual caso de teste falhou.'
            : 'A análise de dados de reservatório não está no cronograma deste plano. Converse comigo antes de seguir.',
      created_at: emBelem(addDias(prazo.period_start, 6), 9, 40),
      reviewer: { full_name: revisor.nome },
    });
  }
  return {
    id: prazo.report_id,
    slot_id: prazo.slot_id,
    plan_id: plano.id,
    researcher_id: plano.researcher_id,
    did_text: RELATOS[i % RELATOS.length],
    blocked_text: BLOQUEIOS[i % BLOQUEIOS.length] || null,
    next_text: PROXIMOS[i % PROXIMOS.length],
    status,
    submitted_at: prazo.submitted_at,
    resubmitted_at: null,
    updated_at: prazo.submitted_at,
    slot: {
      id: prazo.slot_id,
      period_start: prazo.period_start,
      period_end: prazo.period_end,
      due_date: prazo.due_date,
    },
    plan: {
      id: plano.id,
      title: plano.title,
      start_date: plano.start_date,
      end_date: plano.end_date,
      require_image: plano.require_image,
      project_id: plano.project_id,
      project: {
        code: pr.code,
        title: pr.title,
        lab: { id: lab.id, name: lab.name, timezone: lab.timezone },
      },
    },
    researcher: plano.researcher,
    activities: ativs.map((a, k) => ({
      id: id('relAtividade'),
      report_id: prazo.report_id,
      activity_id: a.id,
      is_out_of_scope: false,
      out_of_scope_title: null,
      reported_progress: Math.min(100, 20 + i * 4 + k * 15),
      activity: { title: a.title },
    })),
    evidences: [],
    reviews: revisoes,
    ...extra,
  };
}

function progressoAtividades(plano, valores) {
  return plano.activities.map((a, i) => ({
    activity_id: a.id,
    plan_id: plano.id,
    validated_progress: valores[i] ?? 0,
    last_validated_at: valores[i] ? emBelem('2026-11-28', 9, 12) : null,
  }));
}

const PERM = {
  dono: {
    can_view: true,
    can_edit: true,
    can_supervise: false,
    is_owner: true,
    is_lab_admin: false,
  },
  supervisor: {
    can_view: true,
    can_edit: false,
    can_supervise: true,
    is_owner: false,
    is_lab_admin: false,
  },
  coordenacao: {
    can_view: true,
    can_edit: false,
    can_supervise: true,
    is_owner: false,
    is_lab_admin: true,
  },
};

function vinculo(pessoa, pr, role = 'RESEARCHER', status = 'ACTIVE', mentores = []) {
  const lab = LAB_DE[pr.lab_id];
  return {
    membership_id: id('vinculo'),
    project_id: pr.id,
    project_code: pr.code,
    project_title: pr.title,
    lab_id: lab.id,
    lab_name: lab.name,
    lab_timezone: lab.timezone,
    role,
    status,
    mentor_names: mentores,
  };
}

function perfil(pessoa) {
  return {
    id: pessoa.id,
    full_name: pessoa.nome,
    academic_level: pessoa.nivel,
    lattes_url:
      pessoa.nivel === 'IC'
        ? null
        : `http://lattes.cnpq.br/${(pessoa.id.replace(/\D/g, '') + '4172093361').slice(-16)}`,
    terms_version: '2027-02',
    terms_accepted_at: emBelem('2026-11-04', 14, 22),
  };
}

function itemFila(plano, prazo, extra = {}) {
  const pr = PROJ_POR_ID[plano.project_id];
  const lab = LAB_DE[pr.lab_id];
  return {
    id: prazo.report_id,
    slot_id: prazo.slot_id,
    plan_id: plano.id,
    researcher_id: plano.researcher_id,
    status: 'SUBMITTED',
    submitted_at: prazo.submitted_at,
    resubmitted_at: null,
    is_late: false,
    slot: {
      period_start: prazo.period_start,
      period_end: prazo.period_end,
      due_date: prazo.due_date,
    },
    plan: {
      id: plano.id,
      title: plano.title,
      project_id: pr.id,
      project_code: pr.code,
      project_title: pr.title,
      lab_id: lab.id,
      lab_name: lab.name,
      lab_timezone: lab.timezone,
    },
    researcher: plano.researcher,
    ...extra,
  };
}

/** Cenário vazio, com os campos esperados pelo mock. */
function novoCenario(pessoa, descricao) {
  return {
    descricao,
    usuario: { id: pessoa.id, email: pessoa.email, nome: pessoa.nome },
    tabelas: {
      profiles: [perfil(pessoa)],
      laboratories: [],
      umbrella_projects: [],
      memberships: [],
      invites: [],
      mentorships: [],
      work_plans: [],
      field_comments: [],
      activity_progress: [],
      periodic_reports: [],
    },
    rpc: {
      is_platform_admin: false,
      my_memberships: [],
      my_mentees: [],
      supervised_plan_ids: [],
      review_queue_page: { total: 0, items: [] },
      my_plan_permissions: { __porArg: 'p_plan', valores: {}, padrao: PERM.supervisor },
      my_report_slots: { __porArg: 'p_plan', valores: {}, padrao: [] },
    },
    rotas: {},
  };
}

/** Registra um plano aprovado com prazos, relatórios e progresso no cenário. */
function registrarPlano(c, plano, prazos, revisor, progresso, { detalhes = true } = {}) {
  c.tabelas.work_plans.push(plano);
  c.rpc.my_report_slots.valores[plano.id] = prazos;
  if (detalhes) {
    prazos.forEach((p, i) => {
      if (p.report_id) c.tabelas.periodic_reports.push(detalheRelatorio(plano, p, i, revisor));
    });
  }
  if (progresso) c.tabelas.activity_progress.push(...progressoAtividades(plano, progresso));
}

// Fase 2A (Bloco E): bolsas sintéticas. Valores e agências por nível, como num laboratório real.
const BOLSA_POR_NIVEL = {
  IC: { modality: 'IC_PIBIC', agency: 'CNPQ', valor: 70000 },
  MESTRADO: { modality: 'MESTRADO', agency: 'CAPES', valor: 210000 },
  DOUTORADO: { modality: 'DOUTORADO', agency: 'CAPES', valor: 310000 },
  POSDOC: { modality: 'POS_DOUTORADO', agency: 'FAP', valor: 520000 },
};

const mesesEntre = (inicio, fim) =>
  fim < inicio
    ? 0
    : Number(fim.slice(0, 4)) * 12 +
      Number(fim.slice(5, 7)) -
      (Number(inicio.slice(0, 4)) * 12 + Number(inicio.slice(5, 7))) +
      1;

/** Bolsa de um plano: linha da tabela scholarships e, para a coordenação, o valor. */
function bolsaDoPlano(plano, nivel, inicio, fim) {
  const base = BOLSA_POR_NIVEL[nivel] ?? BOLSA_POR_NIVEL.IC;
  return {
    linha: {
      id: id('bolsa'),
      plan_id: plano.id,
      profile_id: plano.researcher_id,
      agency: base.agency,
      agency_detail: base.agency === 'FAP' ? 'FAPESPA' : null,
      modality: base.modality,
      start_date: inicio,
      end_date: fim,
      status: 'ATIVA',
      notes: null,
    },
    valor: base.valor,
  };
}

const indiceHoje = (prazos) =>
  prazos.findIndex((p) => p.period_start <= HOJE && p.period_end >= HOJE);

// Fase 2A (Bloco D): relatório geral (plan_general_report) a partir do que o cenário já tem.
// Só relatórios validados entram na linha do tempo; o valor da bolsa só vai para a coordenação.
function relatorioGeral(c, plano, { comValor }) {
  const pr = PROJ_POR_ID[plano.project_id];
  const lab = LAB_DE[pr.lab_id];
  const prazos = c.rpc.my_report_slots.valores[plano.id] ?? [];
  const vencidos = prazos.filter((p) => p.due_date <= HOJE);
  const contar = (st) => prazos.filter((p) => p.report_status === st).length;
  const detalhados = c.tabelas.periodic_reports.filter(
    (r) => r.plan_id === plano.id && r.status === 'VALIDATED',
  );
  // Planos sem detalhe no cenário: relato curto a partir do prazo, sem gerar ids novos.
  const relatorios = (
    detalhados.length > 0
      ? detalhados
      : prazos
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => p.report_status === 'VALIDATED')
          .map(({ p, i }) => ({
            id: p.report_id,
            slot: { period_start: p.period_start, period_end: p.period_end },
            submitted_at: p.submitted_at,
            did_text: RELATOS[i % RELATOS.length],
            blocked_text: BLOQUEIOS[i % BLOQUEIOS.length] || null,
            next_text: PROXIMOS[i % PROXIMOS.length],
            activities: [],
            evidences: [],
            reviews: [
              {
                action: 'VALIDATE',
                comment: null,
                created_at: emBelem(addDias(p.period_start, 6), 9, 40),
                reviewer: { full_name: c.usuario.nome },
              },
            ],
          }))
  ).sort((a, b) => a.slot.period_start.localeCompare(b.slot.period_start));
  const progresso = new Map(
    c.tabelas.activity_progress
      .filter((a) => a.plan_id === plano.id)
      .map((a) => [a.activity_id, a.validated_progress]),
  );
  const bolsa = (c.tabelas.scholarships ?? []).find((b) => b.plan_id === plano.id);
  const valor = bolsa
    ? (c.tabelas.scholarship_values ?? []).find((v) => v.scholarship_id === bolsa.id)
    : null;
  const ultimoEnvio = prazos
    .map((p) => p.submitted_at)
    .filter(Boolean)
    .sort()
    .at(-1);
  const orientadores = [
    ...new Set(detalhados.flatMap((r) => r.reviews.map((v) => v.reviewer.full_name))),
  ];
  return {
    gerado_em: emBelem(HOJE, 10, 0),
    ate: HOJE,
    fuso: lab.timezone,
    plano: {
      id: plano.id,
      title: plano.title,
      status: plano.status,
      start_date: plano.start_date,
      end_date: plano.end_date,
      general_objective: plano.general_objective,
      grant_modality: plano.grant_modality,
      report_frequency: plano.report_frequency,
      versao_atual: 1,
      projeto: { code: pr.code, title: pr.title, lab: lab.name },
      pesquisador: plano.researcher,
    },
    orientadores,
    contagem: {
      prazos_vencidos: vencidos.length,
      validados: contar('VALIDATED'),
      pendentes: contar('SUBMITTED'),
      em_ajuste: contar('NEEDS_ADJUSTMENT'),
      sem_envio: vencidos.filter((p) => !p.report_status).length,
    },
    atividades: plano.activities.map((a) => ({
      id: a.id,
      parent_id: a.parent_id,
      title: a.title,
      level: a.level,
      start_month: a.start_month,
      end_month: a.end_month,
      start_date: a.start_date,
      end_date: a.end_date,
      is_milestone: a.is_milestone,
      position: a.position,
      progresso_validado: progresso.get(a.id) ?? 0,
    })),
    bolsa: bolsa
      ? {
          agency: bolsa.agency,
          agency_detail: bolsa.agency_detail,
          modality: bolsa.modality,
          start_date: bolsa.start_date,
          end_date: bolsa.end_date,
          status: bolsa.status,
          monthly_amount_cents: comValor && valor ? valor.monthly_amount_cents : null,
        }
      : null,
    silencio_dias: ultimoEnvio
      ? Math.round((toDate(HOJE) - toDate(ultimoEnvio.slice(0, 10))) / DIA_MS)
      : 0,
    pct_fora: 0,
    relatorios: relatorios.map((r) => ({
      id: r.id,
      period_start: r.slot.period_start,
      period_end: r.slot.period_end,
      submitted_at: r.submitted_at,
      did_text: r.did_text,
      blocked_text: r.blocked_text,
      next_text: r.next_text,
      versao: 1,
      atividades: r.activities.map((a) => ({
        title: a.activity.title,
        fora_do_plano: a.is_out_of_scope,
        progresso: a.reported_progress,
      })),
      evidencias: r.evidences.map((e) => ({
        type: e.type,
        storage_path: e.storage_path ?? null,
        url: e.url ?? null,
        caption: e.caption ?? null,
      })),
      revisoes: r.reviews.map((v) => ({
        action: v.action,
        comment: v.comment,
        created_at: v.created_at,
        reviewer: v.reviewer.full_name,
      })),
    })),
  };
}

/** Registra o relatório geral dos planos dados (por p_plan). */
function registrarRelatoriosGerais(c, planos, opcoes) {
  c.rpc.plan_general_report = {
    __porArg: 'p_plan',
    valores: Object.fromEntries(planos.map((pl) => [pl.id, relatorioGeral(c, pl, opcoes)])),
    padrao: null,
  };
}

// Fase 2A (Bloco C): tarefas sintéticas. Linhas já com os relacionamentos embutidos, como o
// PostgREST devolve; "eu.profile_id" simula o filtro de Minhas tarefas no mock.
const PERM_TAREFAS = {
  dono: { ver: true, criar: true, organizar: true, comentar: true, rotulos: false },
  coordenacao: { ver: true, criar: true, organizar: true, comentar: true, rotulos: true },
};

function colunasDoQuadro(projectId, planId) {
  return ['A fazer', 'Fazendo', 'Feito'].map((name, i) => ({
    id: id('coluna'),
    project_id: projectId,
    plan_id: planId,
    name,
    position: i + 1,
    created_at: emBelem('2026-09-01', 9, i),
  }));
}

function rotulosDoLab(labId) {
  return [
    ['Bancada', 'AZUL'],
    ['Campo', 'AMARELO'],
    ['Artigo', 'MAGENTA'],
    ['Equipamento', 'PETROLEO'],
  ].map(([name, color]) => ({ id: id('rotulo'), lab_id: labId, name, color }));
}

/**
 * Tarefas de um quadro. `modelos`: [título, índice da coluna, situação, prioridade, prazo (dias a
 * partir de HOJE ou null), responsáveis (pessoas), rótulos (índices), itens [feitos,total],
 * anexos, imagem?, comentários].
 */
function tarefasDoQuadro(projectId, planId, colunas, rotulos, modelos, criadoPor, eu) {
  return modelos.map(
    (
      [title, col, status, priority, prazo, pessoas, rots, itens, anexos, imagem, comentarios],
      i,
    ) => {
      const tarefaId = id('tarefa');
      const due = prazo === null ? null : addDias(HOJE, prazo);
      return {
        id: tarefaId,
        project_id: projectId,
        plan_id: planId,
        bucket_id: colunas[col].id,
        activity_id: null,
        title,
        notes: null,
        status,
        priority,
        start_date: due ? addDias(due, -7) : null,
        due_date: due,
        position: i + 1,
        created_by: criadoPor,
        created_at: emBelem('2026-11-10', 9, i),
        completed_at: status === 'CONCLUIDA' ? emBelem(addDias(HOJE, -2), 16, i) : null,
        pode_editar: true,
        pode_gerenciar: true,
        task_assignees: pessoas.map((p) => ({ profile: { id: p.id, full_name: p.nome } })),
        task_label_links: rots.map((r) => ({ label_id: rotulos[r].id })),
        task_checklist_items: Array.from({ length: itens[1] }, (_, k) => ({ done: k < itens[0] })),
        task_attachments: Array.from({ length: anexos }, (_, k) => ({
          mime_type: imagem && k === 0 ? 'image/png' : 'application/pdf',
          storage_path: `${tarefaId}/${id('evidencia')}.${imagem && k === 0 ? 'png' : 'pdf'}`,
          created_at: emBelem('2026-11-12', 10, k),
        })),
        task_comments: [{ count: comentarios }],
        'eu.profile_id': pessoas.some((p) => p.id === eu) ? eu : null,
      };
    },
  );
}

function registrarTarefas(
  c,
  { projeto, labId, plano, modelosPlano, modelosProjeto, criadoPor, perm },
) {
  const rotulos = rotulosDoLab(labId);
  const colunasProjeto = colunasDoQuadro(projeto.id, null);
  const colunasPlano = plano ? colunasDoQuadro(projeto.id, plano.id) : [];
  c.tabelas.lab_task_labels = rotulos;
  c.tabelas.tasks = [
    ...tarefasDoQuadro(
      projeto.id,
      null,
      colunasProjeto,
      rotulos,
      modelosProjeto,
      criadoPor,
      c.usuario.id,
    ),
    ...(plano
      ? tarefasDoQuadro(
          projeto.id,
          plano.id,
          colunasPlano,
          rotulos,
          modelosPlano,
          criadoPor,
          c.usuario.id,
        )
      : []),
  ].map((t) => ({
    ...t,
    projeto: { id: projeto.id, code: projeto.code, title: projeto.title, lab_id: labId },
    plano: t.plan_id && plano ? { id: plano.id, title: plano.title } : null,
  }));
  c.rpc.ensure_task_board = {
    __porArg: 'p_plan',
    valores: plano ? { [plano.id]: colunasPlano } : {},
    padrao: colunasProjeto,
  };
  c.rpc.my_task_board_permissions = { __porArg: 'p_plan', valores: {}, padrao: perm };
}

// ---------------------------------------------------------------------------
// Cenário: pesquisador-ic
// ---------------------------------------------------------------------------

function cenarioPesquisadorIc() {
  const c = novoCenario(
    P.ana,
    'Bolsista de IC com plano homologado, em dia, e o relatório da semana em aberto.',
  );
  const plano = linhaPlano({
    pessoa: P.ana,
    chaveProjeto: 'perf',
    titulo: TITULOS.perf[0],
    status: 'APPROVED',
    inicio: '2026-08-10',
    fim: '2027-07-30',
    atualizado: emBelem('2026-08-07', 16, 5),
    semente: 11,
  });
  const prazos = montarPrazos(plano, (i, p) => {
    if (p.period_end >= HOJE) return null; // semana atual em aberto
    if (p.period_end >= '2026-11-23') return 'SUBMITTED'; // semana passada aguardando
    return 'VALIDATED';
  });
  registrarPlano(c, plano, prazos, P.marina, [100, 64, 22, 0, 0, 0]);
  c.tabelas.scholarships = [bolsaDoPlano(plano, 'IC', '2026-08-01', '2027-07-31').linha];
  c.rpc.my_memberships = [vinculo(P.ana, PROJ.perf, 'RESEARCHER', 'ACTIVE', [P.marina.nome])];
  c.rpc.my_plan_permissions.padrao = PERM.dono;
  const atual = prazos[indiceHoje(prazos)];
  const passado = prazos.find((p) => p.report_status === 'SUBMITTED');
  c.rotas = {
    plano: `/planos/${plano.id}`,
    prazos: `/planos/${plano.id}/relatorios`,
    formulario: `/planos/${plano.id}/relatorios/${atual.slot_id}`,
    relatorioEnviado: `/planos/${plano.id}/relatorios/${passado.slot_id}`,
    relatorioGeral: `/planos/${plano.id}/relatorio-geral`,
  };
  registrarRelatoriosGerais(c, [plano], { comValor: false });
  const urgente = 'URGENTE';
  registrarTarefas(c, {
    projeto: PROJ.perf,
    labId: LAB_LASP.id,
    plano,
    criadoPor: P.ana.id,
    perm: PERM_TAREFAS.dono,
    modelosPlano: [
      [
        'Pedir a planilha de sondagem do poço 3-RJS',
        0,
        'NAO_INICIADA',
        urgente,
        -2,
        [P.ana],
        [1],
        [0, 0],
        0,
        false,
        2,
      ],
      [
        'Revisar a seção de métodos com a orientadora',
        0,
        'NAO_INICIADA',
        'MEDIA',
        6,
        [P.ana, P.marina],
        [2],
        [1, 3],
        0,
        false,
        0,
      ],
      [
        'Rodar o caso de teste com malha refinada',
        1,
        'EM_ANDAMENTO',
        'IMPORTANTE',
        0,
        [P.ana],
        [0],
        [2, 4],
        1,
        true,
        1,
      ],
      [
        'Calibrar o modelo com os dados de campo',
        1,
        'EM_ANDAMENTO',
        'MEDIA',
        12,
        [P.ana],
        [0, 1],
        [0, 0],
        0,
        false,
        0,
      ],
      [
        'Montar a tabela de coeficientes de atrito',
        2,
        'CONCLUIDA',
        'BAIXA',
        -6,
        [P.ana],
        [2],
        [3, 3],
        1,
        false,
        0,
      ],
      [
        'Instalar o ambiente Python no laboratório',
        2,
        'CONCLUIDA',
        'MEDIA',
        null,
        [P.ana],
        [3],
        [0, 0],
        0,
        false,
        0,
      ],
    ],
    modelosProjeto: [
      [
        'Reservar o servidor de simulação para dezembro',
        0,
        'NAO_INICIADA',
        'IMPORTANTE',
        3,
        [P.ana],
        [3],
        [0, 0],
        0,
        false,
        0,
      ],
    ],
  });
  c.rotas.tarefasPlano = `/planos/${plano.id}/tarefas`;
  c.rotas.minhasTarefas = '/tarefas';
  // Fase 2A (G2): notificações do app e um aviso do mural.
  const tarefaComMencao = c.tabelas.tasks.find((t) => t.plan_id === plano.id);
  c.rpc.my_notifications = [
    {
      id: 'c9000000-0000-4000-8000-000000000001',
      kind: 'RELATORIO_VENCENDO',
      title: 'O relatório vence em 2 dia(s)',
      body: `Plano: ${plano.title}. Prazo: 04/12/2026.`,
      created_at: emBelem(HOJE, 7, 17),
      read_at: null,
      lab_id: LAB_LASP.id,
      link: `/planos/${plano.id}/relatorios`,
    },
    {
      id: 'c9000000-0000-4000-8000-000000000002',
      kind: 'MENCAO',
      title: `${P.marina.nome} mencionou você`,
      body: `Na tarefa "${tarefaComMencao.title}".`,
      created_at: emBelem(addDias(HOJE, -1), 16, 40),
      read_at: null,
      lab_id: LAB_LASP.id,
      link: `/planos/${plano.id}/tarefas?tarefa=${tarefaComMencao.id}`,
    },
    {
      id: 'c9000000-0000-4000-8000-000000000003',
      kind: 'BOLSA_VENCENDO',
      title: 'Bolsa termina em 60 dia(s)',
      body: `Bolsa de ${P.ana.nome}, até 31/07/2027.`,
      created_at: emBelem(addDias(HOJE, -4), 7, 17),
      read_at: emBelem(addDias(HOJE, -3), 9, 0),
      lab_id: LAB_LASP.id,
      link: `/planos/${plano.id}`,
    },
  ];
  c.rpc.my_unread_notifications_count = 3;
  c.rpc.list_my_announcements = [
    {
      id: 'c9100000-0000-4000-8000-000000000001',
      lab_id: LAB_LASP.id,
      lab_name: LAB_LASP.name,
      lab_timezone: LAB_LASP.timezone,
      project_id: null,
      project_code: null,
      project_title: null,
      created_by: P.helena.id,
      creator_name: P.helena.nome,
      title: 'Seminário do laboratório na sexta',
      body: 'Cada bolsista apresenta 10 minutos sobre o andamento do plano.',
      severity: 'IMPORTANT',
      reference_date: addDias(HOJE, 2),
      created_at: emBelem(addDias(HOJE, -2), 10, 0),
      is_read: false,
    },
  ];
  c.rotas.notificacoes = '/notificacoes';
  // Fase 2B (H4): mensagens diretas com a orientadora e com a coordenação.
  const CONVERSA_MARINA = 'c9200000-0000-4000-8000-000000000001';
  const CONVERSA_HELENA = 'c9200000-0000-4000-8000-000000000002';
  c.rpc.my_unread_messages_count = 1;
  c.rpc.my_conversations = [
    {
      id: CONVERSA_MARINA,
      lab_id: LAB_LASP.id,
      lab_name: LAB_LASP.name,
      outra_id: P.marina.id,
      outra_nome: P.marina.nome,
      quando: emBelem(HOJE, 9, 12),
      ultima_texto: 'Pode mandar o rascunho até amanhã?',
      ultima_anexo: null,
      ultima_apagada: false,
      ultima_minha: false,
      nao_lidas: 1,
      pode_enviar: true,
    },
    {
      id: CONVERSA_HELENA,
      lab_id: LAB_LASP.id,
      lab_name: LAB_LASP.name,
      outra_id: P.helena.id,
      outra_nome: P.helena.nome,
      quando: emBelem(addDias(HOJE, -2), 15, 30),
      ultima_texto: 'Obrigada, professora!',
      ultima_anexo: null,
      ultima_apagada: false,
      ultima_minha: true,
      nao_lidas: 0,
      pode_enviar: true,
    },
  ];
  c.rpc.conversation_messages = {
    id: CONVERSA_MARINA,
    lab_id: LAB_LASP.id,
    lab_nome: LAB_LASP.name,
    outra_id: P.marina.id,
    outra_nome: P.marina.nome,
    outra_papel: 'Orientação e revisão',
    outra_leu_em: emBelem(addDias(HOJE, -1), 18, 5),
    pode_enviar: true,
    mensagens: [
      {
        id: 'c9300000-0000-4000-8000-000000000001',
        minha: true,
        autor: P.ana.nome,
        texto: 'Professora, terminei a revisão da literatura.\nSegue o cronograma atualizado.',
        criada_em: emBelem(addDias(HOJE, -1), 17, 40),
        editada_em: null,
        apagada: false,
        anexo: null,
      },
      {
        id: 'c9300000-0000-4000-8000-000000000002',
        minha: true,
        autor: P.ana.nome,
        texto: '',
        criada_em: emBelem(addDias(HOJE, -1), 17, 41),
        editada_em: null,
        apagada: false,
        anexo: {
          caminho: `${CONVERSA_MARINA}/${P.ana.id}/c9400000-0000-4000-8000-000000000001.pdf`,
          nome: 'cronograma-dezembro.pdf',
          tipo: 'application/pdf',
          tamanho: 184320,
        },
      },
      {
        id: 'c9300000-0000-4000-8000-000000000003',
        minha: false,
        autor: P.marina.nome,
        texto: 'Ótimo! Li o cronograma. Pode mandar o rascunho até amanhã?',
        criada_em: emBelem(HOJE, 9, 12),
        editada_em: null,
        apagada: false,
        anexo: null,
      },
    ],
  };
  c.rotas.mensagens = `/mensagens/${CONVERSA_MARINA}`;
  return c;
}

// ---------------------------------------------------------------------------
// Cenário: pesquisador-com-atraso
// ---------------------------------------------------------------------------

function cenarioPesquisadorComAtraso() {
  const c = novoCenario(
    P.joao,
    'Mestrando com dois relatórios atrasados, um ajuste pedido e um desvio de escopo.',
  );
  const plano = linhaPlano({
    pessoa: P.joao,
    chaveProjeto: 'hidra',
    titulo: TITULOS.hidra[1],
    status: 'APPROVED',
    inicio: '2026-08-03',
    fim: '2027-02-26',
    atualizado: emBelem('2026-07-30', 11, 48),
    semente: 23,
  });
  const prazos = montarPrazos(plano, (i, p) => {
    if (p.period_end >= HOJE) return null;
    if (p.period_start === '2026-11-16' || p.period_start === '2026-11-23') return null; // atrasados
    if (p.period_start === '2026-11-09') return 'NEEDS_ADJUSTMENT';
    if (p.period_start === '2026-10-12') return 'SCOPE_ALERT';
    if (p.period_start === '2026-11-02') return 'SUBMITTED';
    return 'VALIDATED';
  });
  registrarPlano(c, plano, prazos, P.helena, [100, 41, 8, 0, 0, 0]);
  c.rpc.my_memberships = [vinculo(P.joao, PROJ.hidra, 'RESEARCHER', 'ACTIVE', [P.helena.nome])];
  c.rpc.my_plan_permissions.padrao = PERM.dono;
  const ajuste = prazos.find((p) => p.report_status === 'NEEDS_ADJUSTMENT');
  c.rotas = {
    plano: `/planos/${plano.id}`,
    prazos: `/planos/${plano.id}/relatorios`,
    ajuste: `/planos/${plano.id}/relatorios/${ajuste.slot_id}`,
  };
  return c;
}

// ---------------------------------------------------------------------------
// Cenário: coordenacao-40-bolsistas
// ---------------------------------------------------------------------------

function cenarioCoordenacao() {
  const c = novoCenario(P.helena, 'Coordenadora de um laboratório com 3 projetos e 40 bolsistas.');
  const r = prng(4040);
  // Helena também é vice no GEOMEC: o seletor de laboratório aparece na barra lateral.
  c.tabelas.laboratories.push(LAB_LASP, { ...LAB_GEOMEC, vice_coordinator_id: P.helena.id });
  c.tabelas.umbrella_projects.push(
    { ...PROJ.perf },
    { ...PROJ.reserv },
    { ...PROJ.hidra },
    { ...PROJ.geo },
  );
  c.rpc.my_plan_permissions.padrao = PERM.coordenacao;

  const chaves = ['perf', 'reserv', 'hidra'];
  const niveis = [
    'IC',
    'IC',
    'IC',
    'MESTRADO',
    'IC',
    'DOUTORADO',
    'IC',
    'MESTRADO',
    'IC',
    'POSDOC',
  ];
  const pessoas = [P.ana, P.joao, P.marina, P.lucas, P.igor, P.larissa, P.tiago];
  const usados = new Set(pessoas.map((p) => p.nome));
  let k = 0;
  while (pessoas.length < 40) {
    const nome = `${PRIMEIROS[k % PRIMEIROS.length]} ${SOBRENOMES[(k * 7 + 3) % SOBRENOMES.length]} ${SOBRENOMES[(k * 11 + 5) % SOBRENOMES.length]}`;
    k++;
    if (usados.has(nome)) continue;
    usados.add(nome);
    pessoas.push({
      id: id('usuario', 100 + pessoas.length),
      nome,
      nivel: niveis[pessoas.length % niveis.length],
      email: `${nome.split(' ')[0].toLowerCase()}@discente.universidade.example`,
    });
  }

  const fila = [];
  const planosAprovados = [];
  pessoas.forEach((pessoa, idx) => {
    const chave = idx === 0 ? 'perf' : idx === 1 ? 'hidra' : chaves[idx % 3];
    const titulos = TITULOS[chave];
    let status = 'APPROVED';
    if (idx === 2 || idx === 17 || idx === 29) status = 'SUBMITTED';
    else if (idx === 8) status = 'NEEDS_REVISION';
    else if (idx === 23 || idx === 35) status = 'DRAFT';
    else if (idx === 38) status = 'SUSPENDED';
    const inicio = ['2026-08-03', '2026-08-10', '2026-09-07', '2026-08-17'][idx % 4];
    const plano = linhaPlano({
      pessoa,
      chaveProjeto: chave,
      titulo: titulos[idx % titulos.length],
      status,
      inicio,
      fim: addDias(inicio, 7 * 52 - 3),
      atualizado: emBelem(
        addDias('2026-11-30', -Math.floor(r() * 40)),
        8 + Math.floor(r() * 12),
        Math.floor(r() * 59),
      ),
      semente: 100 + idx,
      ultimaAba: status === 'DRAFT' ? 3 + (idx % 3) : null,
    });
    c.tabelas.memberships.push({
      id: id('vinculo'),
      project_id: PROJ[chave].id,
      role: 'RESEARCHER',
      status: 'ACTIVE',
      created_at: emBelem(addDias(inicio, -20), 10, 3),
      user_id: pessoa.id,
      user: { full_name: pessoa.nome, academic_level: pessoa.nivel },
    });
    if (status !== 'APPROVED') {
      c.tabelas.work_plans.push(plano);
      return;
    }
    planosAprovados.push(plano);
    // Sorteio estável do estado de cada semana: maioria validada, alguns na fila.
    const pendenteNaFila = r() < 0.55;
    const atrasada = r() < 0.18;
    const prazos = montarPrazos(plano, (i, p) => {
      if (p.period_end >= HOJE) return null;
      const semanasAtras = Math.round((toDate(HOJE) - toDate(p.period_end)) / (7 * DIA_MS));
      if (semanasAtras === 0 && atrasada) return null;
      if (semanasAtras === 0 && pendenteNaFila) return 'SUBMITTED';
      if (semanasAtras === 1 && pendenteNaFila && r() < 0.3) return 'SUBMITTED';
      if (r() < 0.04) return 'NEEDS_ADJUSTMENT';
      return 'VALIDATED';
    });
    registrarPlano(
      c,
      plano,
      prazos,
      P.helena,
      [100, Math.round(30 + r() * 50), Math.round(r() * 30), 0, 0, 0],
      {
        detalhes: idx < 3,
      },
    );
    for (const p of prazos) {
      if (p.report_status !== 'SUBMITTED') continue;
      const reenviado = idx % 9 === 4;
      fila.push(
        itemFila(plano, p, {
          is_late: p.submitted_at.slice(0, 10) > p.due_date,
          resubmitted_at: reenviado ? emBelem(addDias(p.period_end, 2), 21, 4) : null,
        }),
      );
      if (idx >= 3) c.tabelas.periodic_reports.push(detalheRelatorio(plano, p, idx, P.helena));
    }
  });

  // Membros pendentes (pedido de entrada pelo convite).
  [
    'Nicolas Pimentel Vale',
    'Sofia Lameira Costa',
    'Enzo Gabriel Freitas',
    'Lívia Maués Santana',
  ].forEach((nome, i) => {
    c.tabelas.memberships.push({
      id: id('vinculo'),
      project_id: [PROJ.perf, PROJ.perf, PROJ.reserv, PROJ.hidra][i].id,
      role: 'RESEARCHER',
      status: 'PENDING',
      created_at: emBelem(addDias(HOJE, -i - 1), 15, 12),
      user_id: id('usuario', 300 + i),
      user: { full_name: nome, academic_level: i === 2 ? 'MESTRADO' : 'IC' },
    });
  });
  // Revisor do projeto e vice-coordenador.
  c.tabelas.memberships.push({
    id: id('vinculo'),
    project_id: PROJ.perf.id,
    role: 'REVIEWER',
    status: 'ACTIVE',
    created_at: emBelem('2026-07-20', 9, 0),
    user_id: P.rafael.id,
    user: { full_name: P.rafael.nome, academic_level: P.rafael.nivel },
  });

  c.tabelas.invites.push(
    {
      id: id('convite'),
      project_id: PROJ.perf.id,
      code: 'K7QF-2M9X',
      role: 'RESEARCHER',
      expires_at: emBelem('2026-12-16', 23, 59),
      max_uses: 60,
      uses: 23,
      auto_approve: true,
      created_at: emBelem('2026-11-18', 10, 2),
    },
    {
      id: id('convite'),
      project_id: PROJ.perf.id,
      code: 'R3TD-8WPA',
      role: 'REVIEWER',
      expires_at: emBelem('2026-12-09', 23, 59),
      max_uses: 2,
      uses: 1,
      auto_approve: false,
      created_at: emBelem('2026-11-25', 16, 40),
    },
  );
  c.tabelas.mentorships.push(
    {
      id: id('orientacao'),
      project_id: PROJ.perf.id,
      mentor_id: P.marina.id,
      mentee_id: P.ana.id,
      created_at: emBelem('2026-08-01', 9, 0),
      mentor: { full_name: P.marina.nome, academic_level: P.marina.nivel },
      mentee: { full_name: P.ana.nome, academic_level: P.ana.nivel },
    },
    {
      id: id('orientacao'),
      project_id: PROJ.perf.id,
      mentor_id: P.marina.id,
      mentee_id: P.igor.id,
      created_at: emBelem('2026-08-01', 9, 5),
      mentor: { full_name: P.marina.nome, academic_level: P.marina.nivel },
      mentee: { full_name: P.igor.nome, academic_level: P.igor.nivel },
    },
    {
      id: id('orientacao'),
      project_id: PROJ.perf.id,
      mentor_id: P.rafael.id,
      mentee_id: P.tiago.id,
      created_at: emBelem('2026-08-12', 14, 30),
      mentor: { full_name: P.rafael.nome, academic_level: P.rafael.nivel },
      mentee: { full_name: P.tiago.nome, academic_level: P.tiago.nivel },
    },
  );

  fila.sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
  c.rpc.review_queue_page = { total: fila.length, items: fila };
  c.rpc.supervised_plan_ids = c.tabelas.work_plans.map((p) => p.id);
  c.rpc.my_memberships = [];
  c.rpc.pilot_facts = fatosPiloto(c, pessoas);
  // Fase 2A (Bloco F): egressos do LASP. Ids com número fixo, para não mudar os contadores
  // dos outros cenários.
  const egresso = (n, nome, nivel, pr, entrada, saida, motivo, extras = {}) => ({
    membership_id: id('vinculo', 900 + n),
    profile_id: id('usuario', 900 + n),
    full_name: nome,
    academic_level: nivel,
    avatar_updated_at: null,
    project_id: pr.id,
    project_code: pr.code,
    project_title: pr.title,
    role: 'RESEARCHER',
    joined_at: emBelem(entrada, 10, 0),
    left_at: saida,
    left_reason: motivo,
    left_notes: null,
    mentor_names: [],
    plan_titles: [],
    plans_completed: 0,
    validated_reports: 0,
    last_validated_at: null,
    previous_exits: 0,
    contact_email: null,
    ...extras,
  });
  c.rpc.lab_alumni = {
    __porArg: 'p_lab',
    valores: {
      [LAB_LASP.id]: [
        egresso(
          1,
          'Beatriz Nunes Tavares',
          'MESTRADO',
          PROJ.perf,
          '2024-03-04',
          '2026-08-29',
          'CONCLUSAO',
          {
            mentor_names: [P.rafael.nome],
            plan_titles: ['Modelo de torque e arraste para poços direcionais'],
            plans_completed: 1,
            validated_reports: 41,
            last_validated_at: emBelem('2026-08-22', 16, 40),
            left_notes: 'Defendeu a dissertação em agosto; segue no doutorado na USP.',
            contact_email: 'beatriz.tavares@universidade.example',
          },
        ),
        egresso(2, 'Caio Pereira Lobo', 'IC', PROJ.hidra, '2025-08-11', '2026-07-31', 'CONCLUSAO', {
          mentor_names: [P.marina.nome],
          plan_titles: ['Simulação de influxo em poços rasos'],
          plans_completed: 1,
          validated_reports: 38,
          last_validated_at: emBelem('2026-07-24', 18, 5),
        }),
        egresso(
          3,
          'Diego Farias Montenegro',
          'IC',
          PROJ.reserv,
          '2025-08-11',
          '2026-02-13',
          'DESLIGAMENTO',
          {
            plan_titles: ['Porosidade a partir de perfis de imagem'],
            validated_reports: 9,
            last_validated_at: emBelem('2026-01-30', 17, 12),
          },
        ),
        egresso(
          4,
          'Elisa Rocha Andrade',
          'DOUTORADO',
          PROJ.perf,
          '2023-03-06',
          '2025-11-28',
          'TRANSFERENCIA',
          {
            mentor_names: [P.rafael.nome],
            plan_titles: ['Vibração torcional em colunas longas'],
            validated_reports: 87,
            last_validated_at: emBelem('2025-11-21', 15, 30),
            previous_exits: 1,
            contact_email: 'elisa.andrade@outra-universidade.example',
          },
        ),
      ],
    },
    padrao: [],
  };

  // Fase 2A (Bloco E): bolsas do LASP, com vencimentos nas faixas de 30, 60 e 90 dias.
  const fins = ['2026-12-20', '2027-01-22', '2027-02-26', '2027-02-28', '2027-07-31', '2027-07-31'];
  const comBolsa = c.tabelas.work_plans
    .filter((p) => p.status === 'APPROVED' && p.project.lab_id === LAB_LASP.id)
    .slice(0, fins.length)
    .map((plano, i) => {
      const fim = fins[i];
      // 12 meses: começa no mês seguinte ao do fim, um ano antes.
      const ano = Number(fim.slice(0, 4));
      const mes = Number(fim.slice(5, 7));
      const inicio =
        mes === 12 ? `${ano}-01-01` : `${ano - 1}-${String(mes + 1).padStart(2, '0')}-01`;
      return { plano, ...bolsaDoPlano(plano, plano.researcher.academic_level, inicio, fim) };
    });
  c.tabelas.scholarships = comBolsa.map((b) => b.linha);
  c.tabelas.scholarship_values = comBolsa.map((b) => ({
    scholarship_id: b.linha.id,
    monthly_amount_cents: b.valor,
  }));
  c.rpc.lab_scholarships = {
    __porArg: 'p_lab',
    valores: {
      [LAB_LASP.id]: comBolsa.map(({ plano, linha, valor }) => {
        const dias = Math.round((toDate(linha.end_date) - toDate(HOJE)) / DIA_MS);
        return {
          scholarship_id: linha.id,
          plan_id: plano.id,
          plan_title: plano.title,
          project_code: plano.project.code,
          profile_id: plano.researcher_id,
          full_name: plano.researcher.full_name,
          agency: linha.agency,
          agency_detail: linha.agency_detail,
          modality: linha.modality,
          start_date: linha.start_date,
          end_date: linha.end_date,
          status: linha.status,
          days_left: dias,
          months_left: mesesEntre(HOJE, linha.end_date),
          alert_band: dias <= 30 ? 30 : dias <= 60 ? 60 : dias <= 90 ? 90 : null,
          monthly_amount_cents: valor,
          total_amount_cents: valor * mesesEntre(linha.start_date, linha.end_date),
        };
      }),
    },
    padrao: [],
  };
  // Opiniões do laboratório: a coordenação lê app_feedback do próprio lab (RLS da Fase 1C).
  c.tabelas.app_feedback = [
    [
      'Larissa Moraes Brito',
      'OPINIAO',
      '/',
      'Consegui mandar o relatório pelo celular no ônibus. Só achei pequeno o botão de anexar foto.',
      1,
    ],
    [
      'Igor Matheus Quaresma',
      'PROBLEMA',
      '/planos/…/relatorios/…',
      'A foto da lousa ficou de lado depois do envio.',
      3,
    ],
    [
      'Tiago Henrique Corrêa',
      'OPINIAO',
      '/planos/…/editar',
      'O cronograma por arraste ajudou muito a montar o plano.',
      9,
    ],
  ].map(([nome, kind, page, message, dias], i) => ({
    id: id('opiniao-lab', i),
    user_id: id('usuario', 700 + i),
    user: { full_name: nome },
    lab_id: LAB_LASP.id,
    kind,
    page,
    message,
    created_at: emBelem(addDias(HOJE, -dias), 10 + i, 42),
  }));

  const projeto = PROJ.perf;
  const planoSubmetido = c.tabelas.work_plans.find((p) => p.status === 'SUBMITTED');
  c.rotas = {
    fila: '/revisoes',
    revisao: `/revisoes/${fila[0].id}`,
    laboratorios: '/lab',
    laboratorio: `/lab/${LAB_LASP.id}`,
    projeto: `/lab/${LAB_LASP.id}/projetos/${projeto.id}`,
    metricas: `/lab/${LAB_LASP.id}/piloto`,
    egressos: `/lab/${LAB_LASP.id}/egressos`,
    planoRevisar: `/planos/${planoSubmetido.id}/revisar`,
    planoDeOutro: `/planos/${planosAprovados[0].id}`,
    relatorioProjeto: `/lab/${LAB_LASP.id}/projetos/${projeto.id}/relatorio-geral`,
    tarefasProjeto: `/lab/${LAB_LASP.id}/projetos/${projeto.id}/tarefas`,
  };
  registrarTarefas(c, {
    projeto,
    labId: LAB_LASP.id,
    plano: null,
    criadoPor: P.helena.id,
    perm: PERM_TAREFAS.coordenacao,
    modelosPlano: [],
    modelosProjeto: [
      [
        'Agendar a manutenção do reômetro',
        0,
        'NAO_INICIADA',
        'URGENTE',
        -1,
        [P.rafael],
        [3],
        [0, 2],
        0,
        false,
        1,
      ],
      [
        'Preparar a apresentação do seminário de dezembro',
        0,
        'NAO_INICIADA',
        'IMPORTANTE',
        8,
        [P.ana, P.lucas],
        [2],
        [1, 5],
        0,
        false,
        0,
      ],
      [
        'Atualizar o inventário de reagentes',
        0,
        'NAO_INICIADA',
        'BAIXA',
        null,
        [],
        [0],
        [0, 0],
        0,
        false,
        0,
      ],
      [
        'Campanha de coleta na bacia do Pará',
        1,
        'EM_ANDAMENTO',
        'IMPORTANTE',
        4,
        [P.joao, P.igor],
        [1],
        [4, 7],
        2,
        true,
        3,
      ],
      [
        'Revisar o artigo para a SPE',
        1,
        'EM_ANDAMENTO',
        'MEDIA',
        15,
        [P.rafael, P.ana],
        [2],
        [0, 0],
        1,
        false,
        2,
      ],
      [
        'Configurar o backup do servidor de simulação',
        1,
        'EM_ANDAMENTO',
        'MEDIA',
        -3,
        [P.paulo],
        [3],
        [1, 2],
        0,
        false,
        0,
      ],
      [
        'Treinar novos bolsistas no simulador',
        2,
        'CONCLUIDA',
        'MEDIA',
        -5,
        [P.lucas],
        [],
        [3, 3],
        0,
        false,
        1,
      ],
      [
        'Enviar o relatório parcial à agência',
        2,
        'CONCLUIDA',
        'URGENTE',
        -9,
        [P.helena],
        [2],
        [0, 0],
        1,
        false,
        0,
      ],
    ],
  });
  registrarRelatoriosGerais(
    c,
    c.tabelas.work_plans.filter(
      (pl) =>
        pl.project_id === projeto.id && ['APPROVED', 'SUSPENDED', 'COMPLETED'].includes(pl.status),
    ),
    { comValor: true },
  );
  return c;
}

function fatosPiloto(c, pessoas) {
  const r = prng(77);
  const prazos = [];
  const de = addDias(HOJE, -28);
  for (const plano of c.tabelas.work_plans) {
    const slots = c.rpc.my_report_slots.valores[plano.id];
    if (!slots) continue;
    const pessoa = pessoas.find((p) => p.id === plano.researcher_id);
    for (const s of slots) {
      if (s.due_date < de || s.due_date > HOJE) continue;
      const enviado = s.submitted_at;
      prazos.push({
        pesquisador_id: plano.researcher_id,
        pesquisador_nome: pessoa?.nome ?? plano.researcher.full_name,
        nivel: plano.researcher.academic_level,
        projeto_id: plano.project_id,
        projeto_codigo: plano.project.code,
        plano_id: plano.id,
        slot_id: s.slot_id,
        vencimento: s.due_date,
        status: s.report_status,
        enviado_em: enviado,
        enviado_data_local: enviado ? enviado.slice(0, 10) : null,
        primeira_revisao_em:
          s.report_status && s.report_status !== 'SUBMITTED'
            ? emBelem(addDias(s.due_date, 1 + Math.floor(r() * 3)), 10, 15)
            : null,
        tempo_preenchimento_s: enviado ? Math.round(95 + r() * 260) : null,
      });
    }
  }
  return {
    fuso: 'America/Belem',
    hoje: HOJE,
    agora: emBelem(HOJE, 10, 30),
    prazos,
    planos: c.tabelas.work_plans.map((p) => ({
      plano_id: p.id,
      pesquisador_id: p.researcher_id,
      nivel: p.researcher.academic_level,
      projeto_id: p.project_id,
      status: p.status,
      ultima_aba: p.editor_last_tab ?? null,
      criado_em: emBelem(addDias(p.start_date, -30), 10, 0),
      atualizado_em: p.updated_at,
    })),
  };
}

// ---------------------------------------------------------------------------
// Cenário: orientador-posdoc
// ---------------------------------------------------------------------------

function cenarioOrientadorPosdoc() {
  const c = novoCenario(
    P.marina,
    'Pós-doutoranda que orienta três bolsistas e tem o próprio plano devolvido para ajustes.',
  );
  const proprio = linhaPlano({
    pessoa: P.marina,
    chaveProjeto: 'perf',
    titulo: 'Gêmeo digital da coluna de perfuração para ensino',
    status: 'NEEDS_REVISION',
    inicio: '2027-01-04',
    fim: '2027-12-17',
    atualizado: emBelem('2026-11-27', 17, 41),
    semente: 51,
    ultimaAba: 3,
  });
  proprio.references = proprio.references.slice(0, 2);
  c.tabelas.work_plans.push(proprio);
  c.tabelas.field_comments.push(
    {
      id: id('comentario'),
      plan_id: proprio.id,
      tab: 2,
      field: 'summary',
      author_id: P.helena.id,
      body: 'O resumo está bom, mas diga em uma frase qual problema do ensino o gêmeo digital resolve.',
      resolved: false,
      resolved_at: null,
      created_at: emBelem('2026-11-26', 10, 12),
      author: { full_name: P.helena.nome },
    },
    {
      id: id('comentario'),
      plan_id: proprio.id,
      tab: 5,
      field: 'activities',
      author_id: P.helena.id,
      body: 'A atividade de validação começa antes da implementação terminar. Confira os meses 5 e 6.',
      resolved: false,
      resolved_at: null,
      created_at: emBelem('2026-11-26', 10, 19),
      author: { full_name: P.helena.nome },
    },
  );

  const orientandos = [P.ana, P.igor, P.larissa];
  const titulos = [TITULOS.perf[0], TITULOS.perf[2], TITULOS.perf[3]];
  const fila = [];
  const mentees = [];
  orientandos.forEach((pessoa, i) => {
    const plano = linhaPlano({
      pessoa,
      chaveProjeto: 'perf',
      titulo: titulos[i],
      status: i === 2 ? 'SUBMITTED' : 'APPROVED',
      inicio: '2026-08-10',
      fim: '2027-07-30',
      atualizado: emBelem('2026-11-20', 9 + i, 5),
      semente: 60 + i,
    });
    if (i < 2) {
      const prazos = montarPrazos(plano, (k, p) => {
        if (p.period_end >= HOJE) return null;
        if (i === 1 && p.period_start === '2026-11-23') return null; // Igor atrasado
        if (p.period_start >= '2026-11-16') return 'SUBMITTED';
        if (i === 1 && p.period_start === '2026-10-05') return 'NEEDS_ADJUSTMENT';
        return 'VALIDATED';
      });
      registrarPlano(c, plano, prazos, P.marina, [100, 50 + i * 10, 10, 0, 0, 0]);
      for (const p of prazos) if (p.report_status === 'SUBMITTED') fila.push(itemFila(plano, p));
    } else {
      c.tabelas.work_plans.push(plano);
    }
    mentees.push({
      mentorship_id: id('orientacao'),
      project_id: PROJ.perf.id,
      project_code: PROJ.perf.code,
      project_title: PROJ.perf.title,
      lab_id: LAB_LASP.id,
      lab_name: LAB_LASP.name,
      lab_timezone: LAB_LASP.timezone,
      mentee_id: pessoa.id,
      mentee_name: pessoa.nome,
      mentee_level: pessoa.nivel,
      plan: { id: plano.id, title: plano.title, status: plano.status },
    });
  });
  c.rpc.my_mentees = mentees;
  c.rpc.my_memberships = [vinculo(P.marina, PROJ.perf, 'RESEARCHER', 'ACTIVE', [P.helena.nome])];
  c.rpc.supervised_plan_ids = c.tabelas.work_plans
    .filter((p) => p.researcher_id !== P.marina.id)
    .map((p) => p.id);
  fila.sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
  c.rpc.review_queue_page = { total: fila.length, items: fila };
  c.rpc.my_plan_permissions.valores[proprio.id] = PERM.dono;
  c.rotas = {
    editor: `/planos/${proprio.id}/editar`,
    fila: '/revisoes',
    revisao: `/revisoes/${fila[0].id}`,
  };
  return c;
}

// ---------------------------------------------------------------------------
// Cenário: pessoa-em-dois-labs
// ---------------------------------------------------------------------------

function cenarioDoisLabs() {
  const c = novoCenario(
    P.lucas,
    'Doutorando que pesquisa num laboratório e é vice-coordenador em outro.',
  );
  c.tabelas.laboratories.push(LAB_GEOMEC, LAB_LASP);
  c.tabelas.umbrella_projects.push({ ...PROJ.geo }, { ...PROJ.perf });
  const proprio = linhaPlano({
    pessoa: P.lucas,
    chaveProjeto: 'reserv',
    titulo: TITULOS.reserv[1],
    status: 'APPROVED',
    inicio: '2026-09-07',
    fim: '2027-08-27',
    atualizado: emBelem('2026-09-02', 15, 30),
    semente: 71,
  });
  const prazos = montarPrazos(proprio, (i, p) => {
    if (p.period_end >= HOJE) return null;
    if (p.period_start === '2026-11-23') return 'NEEDS_ADJUSTMENT';
    return 'VALIDATED';
  });
  registrarPlano(c, proprio, prazos, P.helena, [100, 35, 0, 0, 0, 0]);

  const geoPessoas = [
    { id: id('usuario', 400), nome: 'Ítalo Ribeiro Gama', nivel: 'IC' },
    { id: id('usuario', 401), nome: 'Manuela Siqueira Paes', nivel: 'MESTRADO' },
    { id: id('usuario', 402), nome: 'Davi Lucena Moura', nivel: 'IC' },
  ];
  const fila = [];
  geoPessoas.forEach((pessoa, i) => {
    const plano = linhaPlano({
      pessoa,
      chaveProjeto: 'geo',
      titulo: TITULOS.geo[i % 2],
      status: i === 2 ? 'SUBMITTED' : 'APPROVED',
      inicio: '2026-09-07',
      fim: '2027-08-27',
      atualizado: emBelem('2026-11-29', 10 + i, 0),
      semente: 80 + i,
    });
    if (i < 2) {
      const ps = montarPrazos(plano, (k, p) =>
        p.period_end >= HOJE ? null : p.period_start === '2026-11-23' ? 'SUBMITTED' : 'VALIDATED',
      );
      registrarPlano(c, plano, ps, P.lucas, [100, 20, 0, 0, 0, 0], { detalhes: false });
      for (const p of ps) if (p.report_status === 'SUBMITTED') fila.push(itemFila(plano, p));
    } else {
      c.tabelas.work_plans.push(plano);
    }
  });
  c.rpc.my_memberships = [vinculo(P.lucas, PROJ.reserv, 'RESEARCHER', 'ACTIVE', [P.helena.nome])];
  c.rpc.supervised_plan_ids = c.tabelas.work_plans
    .filter((p) => p.researcher_id !== P.lucas.id)
    .map((p) => p.id);
  c.rpc.review_queue_page = { total: fila.length, items: fila };
  c.rpc.my_plan_permissions.valores[proprio.id] = PERM.dono;
  c.rpc.my_plan_permissions.padrao = PERM.coordenacao;
  // useMyLabs filtra laboratories por coordenação/vice: só o GEOMEC entra (o LASP fica visível pelo vínculo).
  c.tabelas.laboratories = [LAB_GEOMEC, LAB_LASP];
  const ajuste = prazos.find((p) => p.report_status === 'NEEDS_ADJUSTMENT');
  c.rotas = {
    ajuste: `/planos/${proprio.id}/relatorios/${ajuste.slot_id}`,
    laboratorio: `/lab/${LAB_GEOMEC.id}`,
  };
  return c;
}

// ---------------------------------------------------------------------------
// Cenário: admin
// ---------------------------------------------------------------------------

function cenarioAdmin() {
  const c = novoCenario(
    P.paulo,
    'Administrador da plataforma que também coordena um laboratório pequeno.',
  );
  c.tabelas.laboratories.push(LAB_ADMIN);
  c.tabelas.umbrella_projects.push({ ...PROJ.fluid });
  c.rpc.is_platform_admin = true;
  c.rpc.my_plan_permissions.padrao = PERM.coordenacao;
  const pessoa = { id: id('usuario', 500), nome: 'Raimundo Nonato Saraiva', nivel: 'MESTRADO' };
  const plano = linhaPlano({
    pessoa,
    chaveProjeto: 'fluid',
    titulo: TITULOS.fluid[0],
    status: 'SUBMITTED',
    inicio: '2027-01-04',
    fim: '2027-12-17',
    atualizado: emBelem('2026-12-01', 18, 22),
    semente: 91,
  });
  c.tabelas.work_plans.push(plano);
  c.rpc.supervised_plan_ids = [plano.id];
  const MB = 1024 * 1024;
  c.rpc.platform_overview = {
    limites: { banco_bytes: 500 * MB, bucket_bytes: 1024 * MB },
    totais: {
      usuarios: 187,
      laboratorios: 4,
      banco_bytes: Math.round(61.4 * MB),
      banco_mb: 61.4,
      banco_pct: 12.3,
      bucket_bytes: Math.round(742.8 * MB),
      bucket_mb: 742.8,
      bucket_pct: 72.5,
    },
    ultimo_heartbeat: { origem: 'robo-diario', criado_em: emBelem(HOJE, 6, 12) },
    laboratorios: [
      {
        id: LAB_LASP.id,
        nome: LAB_LASP.name,
        fuso: 'America/Belem',
        membros_por_nivel: { IC: 23, MESTRADO: 8, DOUTORADO: 5, POSDOC: 4 },
        membros_por_papel: { RESEARCHER: 40, REVIEWER: 1 },
        planos_por_status: {
          APPROVED: 33,
          SUBMITTED: 3,
          NEEDS_REVISION: 1,
          DRAFT: 2,
          SUSPENDED: 1,
        },
        prazos_4s_vencidos: 11,
        prazos_4s_no_prazo: 121,
        pendentes_revisao_72h: 6,
        bucket_mb: 488.1,
      },
      {
        id: LAB_GEOMEC.id,
        nome: LAB_GEOMEC.name,
        fuso: 'America/Santarem',
        membros_por_nivel: { IC: 9, MESTRADO: 3, DOUTORADO: 2 },
        membros_por_papel: { RESEARCHER: 14 },
        planos_por_status: { APPROVED: 11, SUBMITTED: 1, DRAFT: 2 },
        prazos_4s_vencidos: 4,
        prazos_4s_no_prazo: 39,
        pendentes_revisao_72h: 1,
        bucket_mb: 132.6,
      },
      {
        id: LAB_ADMIN.id,
        nome: LAB_ADMIN.name,
        fuso: 'America/Belem',
        membros_por_nivel: { MESTRADO: 1 },
        membros_por_papel: { RESEARCHER: 1 },
        planos_por_status: { SUBMITTED: 1 },
        prazos_4s_vencidos: 0,
        prazos_4s_no_prazo: 0,
        pendentes_revisao_72h: 0,
        bucket_mb: 0,
      },
      {
        id: id('lab', 4),
        nome: 'Grupo de Automação de Sondas',
        fuso: 'America/Manaus',
        membros_por_nivel: { IC: 6, DOUTORADO: 1 },
        membros_por_papel: { RESEARCHER: 7 },
        planos_por_status: { APPROVED: 5, DRAFT: 2 },
        prazos_4s_vencidos: 7,
        prazos_4s_no_prazo: 13,
        pendentes_revisao_72h: 3,
        bucket_mb: 122.1,
      },
    ],
  };
  const opinioes = [
    [
      'Larissa Moraes Brito',
      LAB_LASP,
      'OPINIAO',
      '/',
      'Consegui mandar o relatório pelo celular no ônibus. Só achei pequeno o botão de anexar foto.',
    ],
    [
      'Igor Matheus Quaresma',
      LAB_LASP,
      'PROBLEMA',
      '/planos/…/relatorios/…',
      'A foto da lousa ficou de lado depois do envio.',
    ],
    [
      'Manuela Siqueira Paes',
      LAB_GEOMEC,
      'OPINIAO',
      '/revisoes',
      'Seria bom filtrar a fila por projeto direto no topo.',
    ],
    [
      'Davi Lucena Moura',
      LAB_GEOMEC,
      'EXCLUSAO',
      '/perfil',
      'Terminei a bolsa em novembro e gostaria de excluir minha conta.',
    ],
    [
      'Tiago Henrique Corrêa',
      LAB_LASP,
      'OPINIAO',
      '/planos/…/editar',
      'O cronograma por arraste ajudou muito a montar o plano.',
    ],
  ];
  const feedback = opinioes.map(([nome, lab, kind, page, message], i) => ({
    id: id('opiniao'),
    user_id: id('usuario', 600 + i),
    user_name: nome,
    lab_id: lab.id,
    lab_name: lab.name,
    kind,
    page,
    message,
    created_at: emBelem(addDias(HOJE, -i * 2 - 1), 9 + i * 2, 17),
  }));
  c.rpc.platform_feedback = { total: 17, limit: 10, offset: 0, items: feedback };
  c.rpc.platform_errors = {
    total: 4,
    limit: 10,
    offset: 0,
    items: [
      {
        id: id('erro'),
        user_id: id('usuario', 601),
        page: '/planos/…/relatorios/…',
        message: 'Falha ao comprimir imagem: arquivo HEIC sem permissão de leitura',
        app_version: '0.1.0',
        user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)',
        created_at: emBelem('2026-11-30', 20, 44),
      },
      {
        id: id('erro'),
        user_id: id('usuario', 602),
        page: '/revisoes',
        message: 'TypeError: Failed to fetch',
        app_version: '0.1.0',
        user_agent: 'Mozilla/5.0 (Linux; Android 14; moto g54 5G)',
        created_at: emBelem('2026-11-29', 7, 2),
      },
    ],
  };
  c.rotas = { admin: '/admin', diagnostico: '/diagnostico' };
  return c;
}

// ---------------------------------------------------------------------------
// Cenário: vazio
// ---------------------------------------------------------------------------

function cenarioVazio() {
  return novoCenario(P.beatriz, 'Conta nova, sem laboratório nem convite.');
}

// Fase 2B (H7): a mesma bolsista, com a paleta pessoal "Floresta e areia".
function cenarioPaletaFloresta() {
  const c = cenarioPesquisadorIc();
  c.descricao = 'Bolsista de IC com a paleta pessoal Floresta e areia.';
  c.tabelas.profiles[0].palette = { tipo: 'pronta', id: 'floresta' };
  c.tabelas.profiles[0].theme = null;
  return c;
}

// ---------------------------------------------------------------------------

const CENARIOS = {
  'pesquisador-ic': cenarioPesquisadorIc,
  'pesquisador-com-atraso': cenarioPesquisadorComAtraso,
  'coordenacao-40-bolsistas': cenarioCoordenacao,
  'orientador-posdoc': cenarioOrientadorPosdoc,
  'pessoa-em-dois-labs': cenarioDoisLabs,
  admin: cenarioAdmin,
  vazio: cenarioVazio,
  'paleta-floresta': cenarioPaletaFloresta,
};

for (const [nome, fn] of Object.entries(CENARIOS)) {
  const dados = fn();
  writeFileSync(join(AQUI, `${nome}.json`), `${JSON.stringify(dados)}\n`, 'utf8');
  console.log(
    `${nome}.json · ${dados.tabelas.work_plans.length} planos · fila ${dados.rpc.review_queue_page.total}`,
  );
}
