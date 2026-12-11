// Fase 2B (H8): textos do botão "?" de ajuda, num só arquivo para revisar e traduzir num lugar.
// Carregado só quando alguém abre a ajuda (não pesa no pacote inicial nem em /entrar).
// Cada texto: o que é, como usar (2 a 4 passos) e a seção do manual (título exato do cabeçalho
// em features/ajuda/manuais). "coordenacao" troca partes do texto para coordenação e vice.

export type IdDoManual = 'bolsista' | 'coordenacao';

export interface TextoDeAjuda {
  oQueE: string;
  comoUsar: string[];
  manual: { id: IdDoManual; secao: string };
}

export interface EntradaDeAjuda extends TextoDeAjuda {
  coordenacao?: Partial<TextoDeAjuda>;
}

export const TEXTOS_DE_AJUDA: Record<string, EntradaDeAjuda> = {
  inicio: {
    oQueE:
      'O resumo do que é seu agora: o relatório da vez, os prazos do plano e o que está aguardando você.',
    comoUsar: [
      'O painel de cima mostra o próximo relatório e o botão para escrever.',
      'A grade de prazos pinta cada relatório pela situação; toque em um quadrado para abrir.',
      'Mais abaixo ficam seus planos e laboratórios.',
    ],
    manual: { id: 'bolsista', secao: 'A tela inicial' },
    coordenacao: {
      oQueE:
        'O resumo do laboratório: relatórios esperando revisão, planos para homologar e quem está atrasado.',
      comoUsar: [
        'O primeiro item é o próximo da fila de revisão.',
        'Os números levam às listas filtradas.',
        'Troque o laboratório no seletor do menu, se tiver mais de um.',
      ],
      manual: { id: 'coordenacao', secao: 'A tela inicial' },
    },
  },
  'plano-dados': {
    oQueE: 'Edital, modalidade da bolsa, grande área e as datas de vigência do plano.',
    comoUsar: [
      'Preencha o edital e a modalidade como estão no documento da bolsa.',
      'Sem as datas de início e fim da vigência o plano não pode ser homologado.',
      'O texto é salvo sozinho enquanto você escreve.',
    ],
    manual: { id: 'bolsista', secao: 'O que vai em cada parte' },
  },
  'plano-fundamentacao': {
    oQueE: 'Título, resumo, introdução e justificativa: o porquê do trabalho.',
    comoUsar: [
      'Comece pelo título e pelo resumo, em poucas linhas.',
      'Na justificativa, diga que problema o trabalho resolve.',
    ],
    manual: { id: 'bolsista', secao: 'O que vai em cada parte' },
  },
  'plano-escopo': {
    oQueE: 'O objetivo geral, os objetivos específicos e os resultados esperados.',
    comoUsar: [
      'Escreva um objetivo específico por item, com "Adicionar objetivo".',
      'As setas mudam a ordem e "Remover" apaga o item.',
      'Os objetivos específicos aparecem depois na metodologia.',
    ],
    manual: { id: 'bolsista', secao: 'O que vai em cada parte' },
  },
  'plano-metodologia': {
    oQueE: 'As etapas do trabalho, cada uma ligada a um objetivo específico.',
    comoUsar: [
      'Adicione uma etapa por fase do trabalho, com título e como será feita.',
      'Escolha o objetivo específico que a etapa atende.',
    ],
    manual: { id: 'bolsista', secao: 'O que vai em cada parte' },
  },
  'plano-cronograma': {
    oQueE:
      'As atividades no tempo, em grade (lista) ou em Gantt (barras numa linha do tempo). Os relatórios acompanham estas atividades.',
    comoUsar: [
      'Troque entre Grade e Gantt no topo da parte.',
      'Na grade, "Adicionar atividade" pede título, categoria, etapa e os meses de início e fim.',
      'No Gantt, arraste a barra para mover e as bordas para mudar o início e o fim.',
      '"Depende de" liga uma atividade às anteriores; "É um marco" marca um dia só.',
    ],
    manual: { id: 'bolsista', secao: 'O cronograma em grade ou em Gantt' },
  },
  'plano-referencias': {
    oQueE: 'As referências do plano, no formato que o edital pede.',
    comoUsar: [
      'Uma referência por item, com "Adicionar referência".',
      'Use o formato do edital (ABNT, por exemplo).',
    ],
    manual: { id: 'bolsista', secao: 'O que vai em cada parte' },
  },
  homologacao: {
    oQueE: 'A revisão do plano pela coordenação: comentar campos, pedir ajustes ou homologar.',
    comoUsar: [
      'Leia parte por parte; "Comentar" deixa uma observação num campo.',
      '"Pedir ajustes" devolve o plano ao bolsista com os comentários.',
      '"Homologar" aprova; a partir daí os prazos de relatório começam a valer.',
    ],
    manual: { id: 'coordenacao', secao: 'Homologar' },
  },
  'relatorio-periodico': {
    oQueE:
      'O relatório do período: o que você fez em cada atividade do cronograma, com evidências.',
    comoUsar: [
      'Para cada atividade, diga o andamento e o que foi feito.',
      'Anexe uma imagem ou link como evidência, quando o plano pedir.',
      'Toque em "Enviar relatório"; depois disso a revisão decide.',
    ],
    manual: { id: 'bolsista', secao: 'Escrever o relatório' },
  },
  'fila-de-revisao': {
    oQueE: 'Os relatórios esperando a sua revisão, do mais antigo para o mais novo.',
    comoUsar: [
      'Filtre por projeto, nível ou só os atrasados.',
      'Abra um relatório para validar ou pedir ajuste.',
      'A meta do piloto é revisar em até 72 horas.',
    ],
    manual: { id: 'coordenacao', secao: 'A fila de revisão' },
  },
  'relatorio-geral': {
    oQueE:
      'Um documento com o plano e os relatórios validados até uma data, pronto para imprimir ou salvar em PDF.',
    comoUsar: [
      'Escolha a data final.',
      'Toque em "Imprimir ou salvar em PDF".',
      'A geração fica registrada; o PDF salvo fica com você.',
    ],
    manual: { id: 'bolsista', secao: 'Relatório geral em PDF' },
    coordenacao: {
      manual: { id: 'coordenacao', secao: 'Relatório geral para imprimir ou salvar em PDF' },
    },
  },
  'quadro-de-tarefas': {
    oQueE:
      'As tarefas em colunas. Organiza o trabalho, mas concluir tarefa não é entrega: o plano avança com relatório validado.',
    comoUsar: [
      'Crie a tarefa na coluna e abra o cartão para os detalhes.',
      'Atribua responsáveis, datas, lista de verificação e anexos.',
      'Arraste o cartão (ou use "Mover para…" no celular) para mudar de coluna.',
    ],
    manual: { id: 'bolsista', secao: 'Tarefas' },
    coordenacao: { manual: { id: 'coordenacao', secao: 'Montar o quadro' } },
  },
  demandas: {
    oQueE: 'Pedidos com prazo para uma ou mais pessoas.',
    comoUsar: [
      'Marque "Em andamento" quando começar.',
      '"Concluir demanda" encerra, com uma observação opcional.',
    ],
    manual: { id: 'bolsista', secao: 'Agenda, avisos e demandas' },
    coordenacao: {
      comoUsar: [
        'Crie a demanda com título, prazo e as pessoas encarregadas.',
        'Acompanhe quem já começou e quem concluiu.',
      ],
      manual: { id: 'coordenacao', secao: 'Criar uma demanda' },
    },
  },
  agenda: {
    oQueE: 'Reuniões, apresentações, prazos de relatório e demandas num calendário só.',
    comoUsar: [
      'Troque entre mês, semana e lista.',
      'Toque num compromisso para ver o local, o link da chamada e quem participa.',
      'Em Meu perfil → Conexões dá para assinar a agenda no celular.',
    ],
    manual: { id: 'bolsista', secao: 'Agenda, avisos e demandas' },
    coordenacao: {
      comoUsar: [
        '"Marcar reunião" convida as pessoas e pode ir para o seu Google Agenda.',
        'Troque entre mês, semana e lista.',
        'Cancelar uma reunião avisa quem foi convidado.',
      ],
      manual: { id: 'coordenacao', secao: 'Marcar reunião ou apresentação' },
    },
  },
  avisos: {
    oQueE: 'Comunicados da coordenação ou da orientação para o laboratório ou um projeto.',
    comoUsar: ['Leia o aviso e toque em "Confirmar ciência".', 'Os importantes aparecem primeiro.'],
    manual: { id: 'bolsista', secao: 'Agenda, avisos e demandas' },
    coordenacao: {
      comoUsar: [
        '"Enviar aviso" escolhe o público (laboratório ou projeto) e a importância.',
        'Veja quem já confirmou ciência.',
      ],
      manual: { id: 'coordenacao', secao: 'Enviar aviso' },
    },
  },
  notificacoes: {
    oQueE:
      'Os avisos automáticos do app: prazos, revisões, tarefas, menções, mensagens e mudanças no seu plano.',
    comoUsar: [
      'Alterne entre "Não lidas" e "Todas".',
      'Toque no título para ir ao lugar do aviso.',
      'Em Meu perfil → Notificações por e-mail, escolha o que chega por e-mail.',
    ],
    manual: { id: 'bolsista', secao: 'Notificações' },
    coordenacao: { manual: { id: 'coordenacao', secao: 'Notificações' } },
  },
  mensagens: {
    oQueE:
      'Conversas de duas pessoas dentro do laboratório. Só as duas leem; a coordenação não lê a dos outros e o assistente de IA não tem acesso.',
    comoUsar: [
      '"Nova conversa" mostra as pessoas com quem você pode falar.',
      'Ctrl+Enter envia; dá para anexar PDF ou imagem de até 5 MB.',
      'Nas suas mensagens, "Editar" e "Apagar".',
    ],
    manual: { id: 'bolsista', secao: 'Mensagens' },
    coordenacao: {
      comoUsar: [
        '"Nova conversa" ou "Mandar mensagem" na ficha da pessoa.',
        'Em "Conversa entre pesquisadores", ligue ou desligue a conversa entre bolsistas.',
        'Aviso e e-mail de mensagem nova dizem só quem escreveu.',
      ],
      manual: { id: 'coordenacao', secao: 'Mensagens' },
    },
  },
  bolsas: {
    oQueE:
      'As bolsas de todos os planos, por vencimento. O valor só aparece para a coordenação e a vice.',
    comoUsar: [
      'As que vencem em até 90 dias aparecem em destaque.',
      'Cadastre ou mude a bolsa na página do plano.',
      '"Permitir acumular bolsas" libera duas bolsas ativas para a mesma pessoa.',
    ],
    manual: { id: 'coordenacao', secao: 'Cadastrar a bolsa' },
  },
  egressos: {
    oQueE:
      'Quem já saiu do laboratório: período, motivo, planos e relatórios validados. O e-mail só aparece com autorização da pessoa.',
    comoUsar: [
      'A saída é registrada em "Registrar saída" no projeto.',
      'Filtre por período ou motivo.',
    ],
    manual: { id: 'coordenacao', secao: 'Egressos' },
  },
  pessoas: {
    oQueE: 'A ficha da pessoa: foto, nível, currículos e os planos que você pode ver.',
    comoUsar: [
      '"Mandar mensagem" abre a conversa com ela.',
      '"Atribuir atividade" cria uma tarefa ou demanda para ela.',
    ],
    manual: { id: 'coordenacao', secao: 'Meus orientandos e a ficha da pessoa' },
  },
  laboratorio: {
    oQueE:
      'A visão geral do laboratório: projetos, bolsas, vice-coordenação, configurações, logo, banner e paleta.',
    comoUsar: [
      '"Adicionar projeto" cria um projeto guarda-chuva.',
      'Abra um projeto para ver membros, orientações e convites.',
      'Mais abaixo: vice-coordenação, fuso, logo, banner e paleta.',
    ],
    manual: { id: 'coordenacao', secao: 'A página do laboratório' },
  },
  convites: {
    oQueE: 'Códigos e QR codes para as pessoas pedirem entrada no projeto.',
    comoUsar: [
      'Gere o convite com o papel e a validade.',
      'Compartilhe o link, o código ou o QR code.',
      'Aprove ou recuse os pedidos de entrada que chegarem.',
    ],
    manual: { id: 'coordenacao', secao: 'Gerar um convite' },
  },
  'perfil-curriculos': {
    oQueE:
      'Seus currículos (Lattes, ORCID e outros), por link ou em PDF. Quem é do laboratório vê.',
    comoUsar: [
      '"Adicionar currículo" e escolha por link ou por arquivo PDF.',
      'Remova o que não vale mais.',
    ],
    manual: { id: 'bolsista', secao: '7. Perfil, segurança, conexões e celular' },
    coordenacao: { manual: { id: 'coordenacao', secao: '12. Seu perfil e a segurança da conta' } },
  },
  'perfil-seguranca': {
    oQueE: 'A verificação em duas etapas, os códigos de recuperação e os aparelhos confiáveis.',
    comoUsar: [
      'Ative a verificação com um aplicativo autenticador e guarde os códigos de recuperação.',
      'Em "Aparelhos confiáveis", remova um aparelho que você não usa mais.',
    ],
    manual: { id: 'bolsista', secao: 'Verificação em duas etapas (opcional, recomendada)' },
    coordenacao: {
      oQueE:
        'A verificação em duas etapas (obrigatória para a coordenação), os códigos de recuperação e os aparelhos confiáveis.',
      manual: { id: 'coordenacao', secao: 'Ativar a verificação em duas etapas' },
    },
  },
  'perfil-aparencia': {
    oQueE: 'O tema (claro, escuro ou do sistema) e a paleta de cores, guardados no seu perfil.',
    comoUsar: [
      'Toque numa paleta: o app muda na hora.',
      '"Salvar paleta" guarda; sair da página desfaz.',
      '"Sugerir paleta a partir da foto" propõe cores da sua foto.',
    ],
    manual: { id: 'bolsista', secao: 'Aparência: tema e paleta de cores' },
  },
  'perfil-notificacoes': {
    oQueE: 'Quais avisos chegam por e-mail: na hora, no resumo diário das 7h ou só no app.',
    comoUsar: [
      'Escolha o modo de cada tipo de aviso.',
      'Todo e-mail tem um link para deixar de receber aquele tipo.',
    ],
    manual: { id: 'bolsista', secao: 'Notificações' },
    coordenacao: { manual: { id: 'coordenacao', secao: 'Notificações' } },
  },
  'perfil-conexoes': {
    oQueE: 'A agenda do lab-manager no seu calendário e a conexão com o Google Agenda.',
    comoUsar: [
      '"Gerar link" e adicione ao Google Agenda, ao Outlook ou ao celular.',
      'Conectar o Google leva as reuniões que você marcar para o seu Google Agenda.',
      'O link funciona como uma senha: troque se vazar.',
    ],
    manual: { id: 'bolsista', secao: 'Conexões e assistente de IA' },
    coordenacao: {
      manual: { id: 'coordenacao', secao: 'Assinar a agenda (Google, Outlook ou celular)' },
    },
  },
  'perfil-assistentes': {
    oQueE: 'Os assistentes de IA (Claude, ChatGPT) que você autorizou a consultar o app como você.',
    comoUsar: [
      'O assistente vê só o que você vê e não envia relatórios nem planos.',
      'Ações só acontecem depois de você confirmar.',
      '"Revogar" tira o acesso na hora.',
    ],
    manual: { id: 'bolsista', secao: 'Conexões e assistente de IA' },
    coordenacao: {
      manual: { id: 'coordenacao', secao: 'Ligar o assistente de IA no laboratório' },
    },
  },
  'modo-teste': {
    oQueE:
      'Um laboratório de teste com duas contas prontas (Coordenação de teste e Bolsista de teste) para experimentar o app sem criar contas. Tudo é real e é apagado sozinho no prazo.',
    comoUsar: [
      'Em Meu perfil → Modo teste, escolha o prazo e toque em "Ligar o modo teste" (pede a senha do Modo teste).',
      'No topo, "Ver como" troca entre você, a Coordenação de teste e a Bolsista de teste.',
      'Os e-mails das contas de teste chegam no seu e-mail, com [Teste] no assunto.',
      '"Voltar para minha conta" não pede login. "Sair do modo teste" apaga os dados de teste na hora; depois dá para ligar de novo normalmente.',
    ],
    manual: { id: 'bolsista', secao: 'Modo teste' },
    coordenacao: { manual: { id: 'coordenacao', secao: 'Modo teste' } },
  },
  metricas: {
    oQueE:
      'Como o laboratório está usando o app: entregas no prazo, tempo de preenchimento, tempo de revisão e desistência no cadastro.',
    comoUsar: [
      'Filtre por projeto, nível e período.',
      'Cada indicador mostra a meta e se foi atingida.',
      '"Copiar tabela" ou "Baixar CSV" leva os fatos do período.',
    ],
    manual: { id: 'coordenacao', secao: 'Métricas do piloto' },
  },
};

/** O texto para quem vê: a versão da coordenação, quando houver e a pessoa coordenar. */
export function textoPara(chave: string, coordena: boolean): TextoDeAjuda | null {
  const e = TEXTOS_DE_AJUDA[chave];
  if (!e) return null;
  return coordena && e.coordenacao ? { ...e, ...e.coordenacao } : e;
}
