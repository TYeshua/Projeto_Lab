// O elenco da simulação: dois laboratórios, cada um com uma coordenação e sete bolsistas. Os
// nomes levam "(robô)" para ninguém confundir com gente de verdade na homologação. Cada
// bolsista tem um jeito de trabalhar, que decide o que ele faz (ou deixa de fazer) a cada dia.

export type Jeito =
  | 'pontual' // entrega no prazo, texto bom
  | 'caprichoso' // entrega no prazo, texto longo, foto e tarefas organizadas
  | 'sucinto' // entrega no prazo, texto curto
  | 'atrasado' // às vezes atrasa, às vezes esquece
  | 'sumido'; // raramente aparece

export interface Bolsista {
  slug: string;
  nome: string;
  nivel: 'IC' | 'MESTRADO' | 'DOUTORADO';
  jeito: Jeito;
  /** Usa o app pelo celular (tela estreita e toque). */
  celular: boolean;
  tema: {
    titulo: string;
    resumo: string;
    objetivo: string;
    especificos: string[];
    atividades: string[];
  };
}

export interface Laboratorio {
  slug: string;
  nome: string;
  projeto: { codigo: string; titulo: string };
  coordenacao: { slug: string; nome: string };
  bolsistas: Bolsista[];
}

const tema = (
  titulo: string,
  resumo: string,
  objetivo: string,
  especificos: string[],
  atividades: string[],
) => ({ titulo, resumo, objetivo, especificos, atividades });

const BASE: Laboratorio[] = [
  {
    slug: 'alfa',
    nome: 'Laboratório Robô Alfa — Perfuração',
    projeto: { codigo: 'ALFA-01', titulo: 'Perfuração direcional em águas profundas (robôs)' },
    coordenacao: { slug: 'coord-alfa', nome: 'Helena Prado (robô)' },
    bolsistas: [
      {
        slug: 'alfa-ana',
        nome: 'Ana Lúcia Moraes (robô)',
        nivel: 'IC',
        jeito: 'pontual',
        celular: false,
        tema: tema(
          'Simulador didático de trajetória de poço direcional',
          'Construir um simulador web para o ensino de trajetórias de poços direcionais.',
          'Desenvolver um simulador didático de trajetória de poço.',
          [
            'Revisar os métodos de cálculo de trajetória',
            'Implementar o método da mínima curvatura',
          ],
          ['Revisão bibliográfica', 'Implementação do simulador', 'Testes com estudantes'],
        ),
      },
      {
        slug: 'alfa-bruno',
        nome: 'Bruno Teixeira (robô)',
        nivel: 'MESTRADO',
        jeito: 'caprichoso',
        celular: false,
        tema: tema(
          'Modelagem de torque e arraste em poços de longo alcance',
          'Estimar torque e arraste em poços de longo alcance com dados de campo.',
          'Modelar torque e arraste em poços de longo alcance.',
          [
            'Levantar dados de campo',
            'Calibrar o modelo de atrito',
            'Comparar com casos publicados',
          ],
          ['Coleta de dados', 'Calibração do modelo', 'Validação', 'Escrita da dissertação'],
        ),
      },
      {
        slug: 'alfa-carla',
        nome: 'Carla Nogueira (robô)',
        nivel: 'IC',
        jeito: 'sucinto',
        celular: true,
        tema: tema(
          'Banco de dados de fluidos de perfuração',
          'Organizar um banco de propriedades de fluidos de perfuração usados no laboratório.',
          'Organizar o banco de dados de fluidos do laboratório.',
          ['Catalogar os ensaios existentes', 'Padronizar as unidades'],
          ['Catalogação', 'Padronização', 'Publicação interna'],
        ),
      },
      {
        slug: 'alfa-diego',
        nome: 'Diego Albuquerque (robô)',
        nivel: 'DOUTORADO',
        jeito: 'atrasado',
        celular: false,
        tema: tema(
          'Vibrações torsionais e stick-slip em colunas de perfuração',
          'Investigar o stick-slip em colunas de perfuração com modelos de parâmetros concentrados.',
          'Investigar o fenômeno de stick-slip em colunas de perfuração.',
          ['Implementar o modelo de parâmetros concentrados', 'Propor uma estratégia de mitigação'],
          ['Revisão', 'Modelo numérico', 'Ensaios virtuais', 'Artigo'],
        ),
      },
      {
        slug: 'alfa-eduarda',
        nome: 'Eduarda Fontes (robô)',
        nivel: 'IC',
        jeito: 'pontual',
        celular: true,
        tema: tema(
          'Visualização 3D de trajetórias de poços',
          'Criar uma visualização 3D interativa das trajetórias usadas nas aulas.',
          'Criar uma visualização 3D de trajetórias de poços.',
          ['Escolher a biblioteca gráfica', 'Integrar ao simulador'],
          ['Protótipo', 'Integração', 'Avaliação'],
        ),
      },
      {
        slug: 'alfa-fabio',
        nome: 'Fábio Rezende (robô)',
        nivel: 'MESTRADO',
        jeito: 'sumido',
        celular: false,
        tema: tema(
          'Hidráulica de perfuração em fluidos não newtonianos',
          'Comparar modelos reológicos na previsão de perdas de carga no anular.',
          'Comparar modelos reológicos na hidráulica de perfuração.',
          [
            'Implementar os modelos de Bingham e Herschel-Bulkley',
            'Comparar com dados de laboratório',
          ],
          ['Implementação', 'Ensaios', 'Comparação', 'Dissertação'],
        ),
      },
      {
        slug: 'alfa-gabriela',
        nome: 'Gabriela Lins (robô)',
        nivel: 'IC',
        jeito: 'caprichoso',
        celular: false,
        tema: tema(
          'Guia de boas práticas de segurança em sonda-escola',
          'Montar um guia ilustrado de segurança para as aulas práticas na sonda-escola.',
          'Montar um guia de segurança para a sonda-escola.',
          ['Levantar os riscos das aulas práticas', 'Ilustrar os procedimentos'],
          ['Levantamento', 'Redação', 'Ilustração', 'Revisão'],
        ),
      },
    ],
  },
  {
    slug: 'beta',
    nome: 'Laboratório Robô Beta — Reservatórios',
    projeto: { codigo: 'BETA-01', titulo: 'Caracterização de reservatórios carbonáticos (robôs)' },
    coordenacao: { slug: 'coord-beta', nome: 'Ricardo Amaral (robô)' },
    bolsistas: [
      {
        slug: 'beta-heitor',
        nome: 'Heitor Campos (robô)',
        nivel: 'MESTRADO',
        jeito: 'pontual',
        celular: false,
        tema: tema(
          'Porosidade de carbonatos por microtomografia',
          'Estimar a porosidade de amostras carbonáticas a partir de imagens de microtomografia.',
          'Estimar a porosidade de carbonatos por microtomografia.',
          ['Segmentar as imagens', 'Comparar com ensaios de laboratório'],
          ['Preparação das amostras', 'Segmentação', 'Comparação', 'Dissertação'],
        ),
      },
      {
        slug: 'beta-isabela',
        nome: 'Isabela Duarte (robô)',
        nivel: 'IC',
        jeito: 'atrasado',
        celular: true,
        tema: tema(
          'Catálogo de afloramentos análogos',
          'Organizar um catálogo de afloramentos análogos aos reservatórios estudados.',
          'Organizar um catálogo de afloramentos análogos.',
          ['Levantar as referências', 'Georreferenciar os afloramentos'],
          ['Levantamento', 'Georreferenciamento', 'Catálogo'],
        ),
      },
      {
        slug: 'beta-joao',
        nome: 'João Pedro Silveira (robô)',
        nivel: 'DOUTORADO',
        jeito: 'caprichoso',
        celular: false,
        tema: tema(
          'Permeabilidade em meios vugulares',
          'Modelar a permeabilidade de meios vugulares com simulação de escoamento em poros.',
          'Modelar a permeabilidade de meios vugulares.',
          ['Gerar os modelos digitais de rocha', 'Simular o escoamento', 'Propor uma correlação'],
          ['Modelos digitais', 'Simulação', 'Correlação', 'Tese'],
        ),
      },
      {
        slug: 'beta-karina',
        nome: 'Karina Mendes (robô)',
        nivel: 'IC',
        jeito: 'pontual',
        celular: false,
        tema: tema(
          'Análise de perfis de poço com Python',
          'Criar rotinas em Python para a leitura e a análise de perfis de poço.',
          'Criar rotinas em Python para perfis de poço.',
          ['Ler arquivos LAS', 'Calcular volume de argila e porosidade'],
          ['Leitura de LAS', 'Cálculos', 'Documentação'],
        ),
      },
      {
        slug: 'beta-lucas',
        nome: 'Lucas Barreto (robô)',
        nivel: 'MESTRADO',
        jeito: 'sucinto',
        celular: true,
        tema: tema(
          'Molhabilidade de rochas carbonáticas',
          'Medir o ângulo de contato em rochas carbonáticas tratadas com diferentes salmouras.',
          'Medir a molhabilidade de rochas carbonáticas.',
          ['Preparar as salmouras', 'Medir o ângulo de contato'],
          ['Preparação', 'Ensaios', 'Análise', 'Dissertação'],
        ),
      },
      {
        slug: 'beta-marina',
        nome: 'Marina Coelho (robô)',
        nivel: 'IC',
        jeito: 'sumido',
        celular: false,
        tema: tema(
          'Revisão sobre recuperação avançada em carbonatos',
          'Revisar os métodos de recuperação avançada aplicados a reservatórios carbonáticos.',
          'Revisar os métodos de recuperação avançada em carbonatos.',
          ['Levantar os métodos', 'Comparar os resultados de campo'],
          ['Levantamento', 'Comparação', 'Texto final'],
        ),
      },
      {
        slug: 'beta-nicolas',
        nome: 'Nicolas Prates (robô)',
        nivel: 'MESTRADO',
        jeito: 'pontual',
        celular: false,
        tema: tema(
          'Upscaling de propriedades petrofísicas',
          'Comparar métodos de upscaling de porosidade e permeabilidade para a simulação de fluxo.',
          'Comparar métodos de upscaling de propriedades petrofísicas.',
          ['Implementar os métodos de média', 'Comparar na simulação de fluxo'],
          ['Implementação', 'Simulação', 'Comparação', 'Dissertação'],
        ),
      },
    ],
  },
];

// ------------------------------------------------------------------ elenco ampliado
// Além de Alfa e Beta, laboratórios gerados (mesmos nomes a cada rodada: o gerador é
// determinístico). ROBO_LABS (padrão 7) e ROBO_BOLSISTAS (padrão 9 por laboratório) dão o
// tamanho: 7 × (1 + 9) = 70 robôs.

const PRENOMES = [
  'Alice',
  'Arthur',
  'Beatriz',
  'Caio',
  'Clara',
  'Davi',
  'Elisa',
  'Enzo',
  'Felipe',
  'Flávia',
  'Gustavo',
  'Helena',
  'Igor',
  'Júlia',
  'Laura',
  'Leonardo',
  'Lívia',
  'Mateus',
  'Manuela',
  'Otávio',
  'Paula',
  'Rafael',
  'Renata',
  'Samuel',
  'Sofia',
  'Tiago',
  'Valentina',
  'Vitor',
  'Yasmin',
  'Rodrigo',
  'Natália',
  'Henrique',
  'Larissa',
  'André',
  'Camila',
  'Pedro',
];
const SOBRENOMES = [
  'Araújo',
  'Barbosa',
  'Cardoso',
  'Castro',
  'Correia',
  'Cunha',
  'Dias',
  'Farias',
  'Freitas',
  'Gomes',
  'Lima',
  'Machado',
  'Martins',
  'Melo',
  'Monteiro',
  'Moreira',
  'Nunes',
  'Pereira',
  'Pinto',
  'Queiroz',
  'Ramos',
  'Rocha',
  'Santana',
  'Siqueira',
  'Souza',
  'Tavares',
  'Vieira',
];
const AREAS: { slug: string; nome: string; projeto: string; temas: string[] }[] = [
  {
    slug: 'gama',
    nome: 'Laboratório Robô Gama — Produção',
    projeto: 'Elevação artificial e garantia de escoamento (robôs)',
    temas: [
      'bombeio centrífugo submerso',
      'gas lift contínuo',
      'formação de hidratos',
      'deposição de parafina',
      'escoamento multifásico',
      'controle de golfadas',
      'medição multifásica',
      'corrosão em dutos',
      'otimização de produção',
    ],
  },
  {
    slug: 'delta',
    nome: 'Laboratório Robô Delta — Geofísica',
    projeto: 'Imageamento sísmico de reservatórios (robôs)',
    temas: [
      'inversão sísmica',
      'atributos sísmicos',
      'migração em profundidade',
      'modelagem de velocidades',
      'sísmica 4D',
      'análise de AVO',
      'interpretação estrutural',
      'atenuação de ruído',
      'tomografia de tempo de trânsito',
    ],
  },
  {
    slug: 'epsilon',
    nome: 'Laboratório Robô Épsilon — Refino',
    projeto: 'Processos de refino e combustíveis (robôs)',
    temas: [
      'craqueamento catalítico',
      'hidrotratamento',
      'destilação atmosférica',
      'blendagem de diesel',
      'controle avançado de colunas',
      'catalisadores',
      'biocombustíveis',
      'eficiência energética',
      'tratamento de efluentes',
    ],
  },
  {
    slug: 'zeta',
    nome: 'Laboratório Robô Zeta — Meio ambiente',
    projeto: 'Impactos ambientais da cadeia do petróleo (robôs)',
    temas: [
      'derramamento de óleo',
      'biorremediação',
      'água produzida',
      'emissões fugitivas',
      'monitoramento costeiro',
      'descomissionamento',
      'licenciamento ambiental',
      'captura de carbono',
      'resíduos de perfuração',
    ],
  },
  {
    slug: 'eta',
    nome: 'Laboratório Robô Eta — Automação',
    projeto: 'Automação e dados em operações de poço (robôs)',
    temas: [
      'aprendizado de máquina em perfuração',
      'gêmeo digital de sonda',
      'detecção de kicks',
      'visão computacional',
      'manutenção preditiva',
      'telemetria em tempo real',
      'otimização de ROP',
      'sensores de fundo',
      'painéis operacionais',
    ],
  },
];
const JEITOS: Jeito[] = [
  'pontual',
  'pontual',
  'pontual',
  'caprichoso',
  'caprichoso',
  'sucinto',
  'sucinto',
  'atrasado',
  'atrasado',
  'sumido',
];
const NIVEIS: Bolsista['nivel'][] = ['IC', 'IC', 'MESTRADO', 'MESTRADO', 'DOUTORADO'];

const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-');

function bolsistaGerado(labSlug: string, area: string, i: number, semente: number): Bolsista {
  const pre = PRENOMES[(semente * 7 + i * 5) % PRENOMES.length]!;
  const sob = SOBRENOMES[(semente * 11 + i * 3) % SOBRENOMES.length]!;
  const assunto = area;
  return {
    slug: `${labSlug}-${semAcento(pre)}-${i + 1}`,
    nome: `${pre} ${sob} (robô)`,
    nivel: NIVEIS[(semente + i) % NIVEIS.length]!,
    jeito: JEITOS[(semente * 3 + i) % JEITOS.length]!,
    celular: (semente + i) % 3 === 0,
    tema: tema(
      `Estudo sobre ${assunto}`,
      `Investigar ${assunto} com dados do laboratório e da literatura.`,
      `Avançar o conhecimento do grupo em ${assunto}.`,
      [
        `Revisar a literatura sobre ${assunto}`,
        `Aplicar o método escolhido a um caso do laboratório`,
      ],
      [
        'Revisão bibliográfica',
        'Coleta e preparação dos dados',
        'Análise dos resultados',
        'Escrita',
      ],
    ),
  };
}

function gerarElenco(labs: number, porLab: number): Laboratorio[] {
  const base = BASE.slice(0, Math.max(0, Math.min(labs, BASE.length))).map((lab, l) => ({
    ...lab,
    bolsistas: [
      ...lab.bolsistas.slice(0, porLab),
      ...Array.from({ length: Math.max(0, porLab - lab.bolsistas.length) }, (_, i) =>
        bolsistaGerado(
          lab.slug,
          lab.bolsistas[i % lab.bolsistas.length]!.tema.titulo.toLowerCase(),
          lab.bolsistas.length + i,
          l + 1,
        ),
      ),
    ],
  }));
  const extras = AREAS.slice(0, Math.max(0, labs - BASE.length)).map((a, k) => ({
    slug: a.slug,
    nome: a.nome,
    projeto: { codigo: `${a.slug.toUpperCase()}-01`, titulo: a.projeto },
    coordenacao: {
      slug: `coord-${a.slug}`,
      nome: `${PRENOMES[(k * 13 + 4) % PRENOMES.length]} ${SOBRENOMES[(k * 17 + 2) % SOBRENOMES.length]} (robô)`,
    },
    bolsistas: Array.from({ length: porLab }, (_, i) =>
      bolsistaGerado(a.slug, a.temas[i % a.temas.length]!, i, k + 3),
    ),
  }));
  return [...base, ...extras];
}

export const ELENCO: Laboratorio[] = gerarElenco(
  Number(process.env.ROBO_LABS ?? 7) || 7,
  Number(process.env.ROBO_BOLSISTAS ?? 9) || 9,
);

/** Todos os atores, com o laboratório de cada um. */
export function todosOsAtores() {
  return ELENCO.flatMap((lab) => [
    { slug: lab.coordenacao.slug, nome: lab.coordenacao.nome, lab, papel: 'coordenacao' as const },
    ...lab.bolsistas.map((b) => ({
      slug: b.slug,
      nome: b.nome,
      lab,
      papel: 'bolsista' as const,
      b,
    })),
  ]);
}
