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

export const ELENCO: Laboratorio[] = [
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
