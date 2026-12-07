# Análise do Microsoft Planner para o lab-manager (Fase 2A, Bloco C1)

**Data:** 06/12/2026 · **Objetivo:** entender por inteiro como o Planner organiza trabalho em equipe e decidir o que recriar, adaptar ou descartar no lab-manager. A análise não fica restrita às tarefas: inclui o que pode melhorar o aplicativo todo em autonomia, acessibilidade, utilidade e experiência visual.

> **Regra desta análise:** descrevemos o comportamento e a estrutura do produto para aprender com eles. Não copiamos marca, textos de interface, ícones nem identidade visual. Tudo o que for recriado usa a linguagem do lab-manager (gelo, petróleo e pêssego, IBM Plex, componentes próprios).

---

## 0. Método e limites

- **Acesso ao produto: não houve.**
  - O Planner (planner.cloud.microsoft) exige uma conta Microsoft 365 com login.
  - Nenhum navegador com sessão aberta estava conectado a esta sessão, e as ferramentas de engenharia reversa (REA) inspecionam páginas por uma sessão de navegador já autenticada.
  - Entrar com credenciais de alguém está fora do que posso fazer.
  - Por isso, como o prompt prevê, a análise usa **fontes públicas**:
    - páginas de suporte e de acessibilidade da Microsoft;
    - a referência da API Microsoft Graph, que revela o modelo de dados;
    - os limites publicados;
    - o blog oficial do produto (dezembro de 2024 a novembro de 2026);
    - descrições e capítulos de vídeos tutoriais;
    - artigos de terceiros e comparativos com Trello e Asana.
- **O que isso deixa de fora.** Detalhes finos de desenho que as fontes não descrevem, como a cor exata das barras do cronograma, o desenho das setas de dependência e a linha de "hoje", ficam marcados como "não documentado". Não foram inventados.
- **Vídeos.** Não houve acesso a transcrições. Os vídeos entraram pelas descrições e capítulos, e por um artigo que reproduz passo a passo um tutorial em vídeo.
- **Conflitos entre fontes.** A divisão entre plano "básico" e "premium" mudou várias vezes. Em 2026 a Microsoft passou a falar em "planos unificados". Quando as fontes discordam, anotamos.
- **Fontes:** lista completa no fim (seção 13).

---

## 1. Estrutura geral do produto

O Planner tem quatro áreas na barra lateral e, dentro de cada plano, um cabeçalho com abas de visão.

| Área | O que reúne | Observação |
|---|---|---|
| **Meu dia** | As tarefas que vencem hoje, mais as que a pessoa escolhe para hoje | Esvazia sozinho toda noite; o que não foi feito continua no plano de origem |
| **Minhas tarefas** | Tudo o que está atribuído à pessoa, de qualquer plano, mais tarefas privadas e e-mails sinalizados | Agrega sem obrigar a abrir plano por plano. Tem visão em grade e em quadro |
| **Meus planos** | Planos da pessoa, com fixados no topo | Cada plano pertence a um "contêiner" (um grupo), que define quem pode o quê |
| **Portfólios** | Vários planos lado a lado, com situação manual (no rumo, em risco, fora do rumo) e um roteiro com datas-chave | Só para planos avançados |

- **Dentro do plano**, o cabeçalho traz:
  - o nome, que abre os detalhes do plano;
  - as abas de visão (grade, quadro, calendário, gráficos e, nos planos avançados, cronograma, pessoas, metas e atribuições);
  - os botões de filtro e de agrupamento;
  - o botão de compartilhar.
- **Ações rápidas:** o botão de nova tarefa fica no fim da lista ou no topo da coluna.
- **Detalhes:** abrem num painel lateral ao lado da visão ou numa janela. Desde 2026, o produto lembra a preferência.
- **Planos básico e avançado.** O básico entra em qualquer assinatura Microsoft 365. O avançado acrescenta cronograma com dependências, caminho crítico, campos personalizados, sprints, metas e histórico. Um ícone de diamante marca o que é avançado e leva a um período de teste.
- **Assistente com IA.** Um botão flutuante abre um chat lateral que cria planos, propõe tarefas como rascunho para aprovar e gera relatórios de status.

---

## 2. Inventário de funções

Legenda: **B** = plano básico · **A** = plano avançado (premium) · **B/A** = ambos.

### 2.1 Tarefas
| Função | Nível | Como funciona |
|---|---|---|
| Criar tarefa | B/A | Só o título é obrigatório; data e responsável são opcionais no mesmo gesto |
| Responsáveis | B/A | Vários por tarefa (até 20) |
| Progresso | B/A | Três estados: não iniciada, em andamento, concluída |
| Prioridade | B/A | Quatro níveis: urgente, importante, média, baixa |
| Datas | B/A | Início e prazo; nos planos avançados também "término agendado", separado do prazo |
| Notas (descrição) | B/A | Texto rico, com barra de formatação e atalhos de markdown |
| Lista de verificação | B/A | Até 20 itens. Um item pode virar tarefa própria. Pode aparecer no cartão e ser marcada ali mesmo |
| Rótulos | B/A | 25 cores por plano, com nome editável; o nome vale para o plano inteiro |
| Anexos | B/A | Até 15 por tarefa (arquivo, link, foto). O primeiro anexo de imagem vira a prévia do cartão |
| Comentários / conversa | B/A | Fio por tarefa, com @menção, reações, edição só das próprias mensagens, apagado deixa marca |
| Repetição | B | Diária, dias úteis, semanal, mensal, anual ou personalizada. Concluir cria a próxima |
| Copiar tarefa / mover entre planos | B | Pelo menu da tarefa |
| Tarefa → plano conectado | B | A tarefa vira a ponta de um plano detalhado; o progresso **não** é somado sozinho |
| Exigências para concluir | B | Por exemplo, exigir a lista de verificação completa antes de concluir |
| Arquivar | B | A tarefa arquivada fica só para leitura |
| Subtarefas (resumo) | A | Hierarquia de até 10 níveis |
| Dependências | A | Quatro tipos (TI, II, TT, IT), com antecedência e atraso |
| Marcos | A | Tarefa de duração zero |
| Esforço por pessoa | A | Distribuição do esforço por dia, semana ou mês |
| Campos personalizados | A | Até 10 por plano: texto, data, número, sim/não e escolha (com cores) |
| Histórico de alterações | A | Painel "alterações" dentro da tarefa |
| Ligação com metas | A | A tarefa contribui para uma meta do plano |

### 2.2 Plano
| Função | Nível | Como funciona |
|---|---|---|
| Colunas (buckets) | B/A | Até 200 por plano. Renomear, mover e excluir pelo menu da coluna. Cor da coluna no avançado |
| Modelos de plano | B/A | Galeria pronta e, desde 2026, modelos próprios publicados por um grupo. O que copiar: metas, colunas, tarefas, rótulos, notas, listas e anexos; o progresso volta a zero |
| Copiar plano | B/A | Pelo menu do nome do plano |
| Exportar para planilha | B/A | Exportação completa |
| Filtros | B/A | Por responsável, rótulo, prioridade, coluna, meta, situação e datas, mais busca por palavra (3+ letras). Salvos entre sessões |
| Agrupar | B/A | Por coluna, responsável, situação, prioridade, rótulo, datas ou meta |
| Cores condicionais | A | Regras "campo, condição, valor → cor" na grade, iguais para toda a equipe. Sem combinação E/OU |
| Calendário de trabalho | A | Dias úteis da semana do plano |
| Linha de base | A | Retrato do plano para comparar início, término e esforço ("no rumo") |
| Sprints e backlog | A | Colunas por sprint com datas; o que não está em sprint vai para o backlog |
| Metas | A | Lista de metas ligadas a tarefas |
| Fundo personalizado | B | Imagens sugeridas a partir do nome do plano |

### 2.3 Pessoa e equipe
| Função | Nível | Como funciona |
|---|---|---|
| Meu dia / Minhas tarefas | B/A | Ver seção 1 |
| Tarefas privadas | B/A | Tarefas fora de plano, que depois podem ser movidas para um plano |
| Visão "Pessoas" | A | Uma coluna por pessoa, com contadores de incompletas e atrasadas e barras proporcionais à pessoa mais carregada. Arrastar entre colunas reatribui |
| Visão "Capacidade" | (varia) | Uma linha por pessoa ao longo das semanas, mais um painel de tarefas sem data para arrastar para uma semana |
| Notificações | B/A | Por e-mail, celular e Teams: atribuição, conclusão, prazo próximo ou vencido, comentário depois do seu. Ajustáveis pela pessoa |

---

## 3. Modelo de dados inferido

O modelo vem da API Graph (planos básicos), completado pelas páginas de suporte para os avançados.

```
Contêiner (grupo) 1─n Plano
Plano  ─ id, título, contêiner, criado por/em
       ─ detalhes: nomes dos 25 rótulos, compartilhado com
       1─n Coluna (bucket): id, nome, ordem
       1─n Tarefa
Tarefa ─ id, título, plano, coluna, ordem no plano, ordem em "minhas tarefas"
       ─ início, prazo, concluída em/por, criada em/por, alterada em/por
       ─ % concluído (100 = concluída; a interface mostra 3 estados)
       ─ prioridade 0–10 (a interface grava 1, 3, 5, 9 → urgente…baixa)
       ─ rótulos aplicados: category1…category25 = verdadeiro
       ─ responsáveis: mapa pessoa → {atribuído por, em, ordem}
       ─ contadores: itens da lista, itens abertos, anexos, tem descrição
       ─ tipo de prévia do cartão: automática | nenhuma | lista | descrição | anexo
       ─ repetição: série, ocorrência, anterior/próxima, agenda
       ─ está em "meu dia", arquivada, exigência para concluir
       ─ fio de conversa
       1─1 Detalhes: descrição, lista de verificação, anexos
Item da lista ─ título, marcado, ordem, alterado por/em
Anexo         ─ endereço, apelido, tipo, prioridade de prévia
Avançado      ─ término agendado, duração, esforço, resumo/subtarefa, dependências (tipo + folga),
               até 10 campos personalizados, regras de cor, sprint, metas, linha de base,
               histórico de alterações
```

**Decisões de engenharia que valem como lição:**
- **Ordem por "dica de ordem".** É uma cadeia de caracteres comparada entre os vizinhos. Ao inserir entre dois itens, o servidor gera uma dica intermediária, e nada mais precisa ser renumerado. Há uma ordem por plano e outra por responsável.
- **Concorrência otimista com versão (etag).** Cada gravação informa a versão lida. Em conflito, o cliente relê e mescla.
- **Limites explícitos com erro próprio.** Exemplos: tarefas ativas por plano (3.000), itens da lista (20), anexos (15), responsáveis (20) e colunas (200).
- **Contadores na tarefa.** O quadro desenha "3/5 itens" e o clipe sem buscar os detalhes.
- **Planos avançados num motor de agendamento à parte.** Esse motor recalcula as datas a partir das dependências e do calendário. Isso dividiu a API: os planos avançados não aparecem na API pública.

---

## 4. Visões

| Visão | O que mostra | Detalhe de experiência |
|---|---|---|
| **Grade** | Tabela com colunas ocultáveis e reordenáveis | Edição na célula, seleção em bloco por teclado, ordenação pelo cabeçalho |
| **Quadro** | Colunas de cartões | Agrupa por coluna, situação, prazo, prioridade, rótulo ou pessoa. **Arrastar entre colunas muda o campo do agrupamento.** Exemplos: por prazo, cai em "hoje" e passa a vencer hoje; por situação, conclui. No agrupamento por prazo, as colunas fixas aparecem mesmo vazias: atrasadas, hoje, amanhã, esta semana, próxima semana, futuro e sem data |
| **Calendário** | Mês ou semana pelas datas | Painel de tarefas sem data para arrastar ao calendário; arrastar sobre vários dias define início e prazo |
| **Gráficos** | Situação (rosca), tarefas por coluna, por prioridade e por pessoa | As próprias resenhas chamam de rudimentar |
| **Cronograma** (A) | Barras por tarefa, com dependências e caminho crítico em vermelho | Barra cheia se tem início e término; parcial se só um; o prazo é um marcador à parte; concluída fica preenchida; zoom em dia, semana e mês; arrastar muda as datas agendadas, não o prazo |
| **Pessoas** (A) | Uma coluna por pessoa | Contadores clicáveis ("atrasadas") filtram a coluna; barras de carga relativas |
| **Metas** (A) | Metas com as tarefas ligadas | — |
| **Atribuições** (A) | Esforço por pessoa ao longo do tempo | Grade de contorno por dia, semana ou mês |
| **Portfólio** (A) | Planos com situação manual e roteiro de datas-chave | Marcos aparecem como datas-chave |

---

## 5. Fluxos principais

1. **Criar plano:** escolher modelo (ou vazio), dar nome e grupo, e fixar opcionalmente.
2. **Montar o quadro:** criar colunas, adicionar tarefas no topo de cada coluna e arrastar para ordenar.
3. **Detalhar a tarefa:** responsáveis, datas, prioridade, notas, lista de verificação, rótulos, anexos e conversa.
4. **Acompanhar:** filtrar "atrasadas", agrupar por responsável e olhar os gráficos.
5. **Fazer o dia:**
   - a pessoa abre "Minhas tarefas" ou "Meu dia";
   - troca o agrupamento para prazo e arrasta para "hoje";
   - marca o círculo do cartão para concluir.
6. **Ser avisado:** atribuição, prazo chegando, comentário e conclusão.
7. **Planejar em detalhe** (avançado): cronograma, dependências, marco, caminho crítico e linha de base.
8. **Replicar:** publicar o plano como modelo do grupo e criar outros a partir dele.

---

## 6. Acessibilidade

**O que o Planner documenta**
- **Atalhos gerais:**
  - Tab entre áreas;
  - Enter abre;
  - Esc sai;
  - Alt+I abre os detalhes da tarefa em foco;
  - Alt+M abre o menu da tarefa;
  - Ctrl+Z e Ctrl+Y desfazem e refazem.
- **Na grade:**
  - setas entre células;
  - Shift+setas estendem a seleção;
  - Ctrl+espaço e Shift+espaço selecionam a coluna e a linha;
  - Ctrl+Shift+< e > reordenam colunas.
- **No quadro:** Ctrl+Alt+< e > movem uma **coluna** inteira.
- **Leitor de tela:**
  - testado com Narrator no Edge, VoiceOver e TalkBack;
  - o botão de filtros anuncia quantos filtros estão ativos;
  - cada seção do painel de filtros é anunciada como alternância;
  - ao escolher um agrupamento, o foco volta para o primeiro grupo do quadro.
- **No celular**, os campos são lidos com o nome e o estado, como "lista de verificação, 2 de 5 concluídos".

**Lacunas que o Planner não resolve, e que viram requisitos para nós**
- **Mover um cartão entre colunas pelo teclado não está documentado.** A alternativa é trocar a coluna nos detalhes. No lab-manager, todo gesto de arrastar tem equivalente por teclado e por menu ("Mover para…"), como já fizemos no Gantt do Bloco B.
- **Marcar como concluída aparece só no passar do mouse** e não existe no toque. Para nós, a ação fica sempre visível, com no mínimo 44 px.
- **Usuários reclamam:**
  - de arrastar colunas sem querer;
  - de excluir tarefa sem confirmação;
  - de concluir tarefas por engano ao rolar o quadro na horizontal, com barra de rolagem fina e alvos pequenos;
  - de avatares que viram pontos cinzentos.
- **Cor nunca sozinha.** Rótulos só por cor e regras de cor não bastam. Os nossos rótulos sempre trazem o nome, e situação e prioridade levam ícone e texto, como o `StatusTag` já faz.

---

## 7. Elementos visuais e de experiência

Isto é o que se aprende com o desenho do produto, sem copiar a aparência.

1. **Cartão informativo e enxuto.** O cartão mostra só o que ajuda a decidir sem abrir:
   - rótulos;
   - título;
   - uma **prévia** opcional (imagem, lista de verificação ou trecho das notas);
   - prazo, com destaque quando atrasado;
   - contador da lista ("3/5");
   - clipe com o número de anexos;
   - balão de comentários;
   - avatares dos responsáveis.

   Cada indicador só aparece se houver dado.
2. **Agrupar é uma forma de editar.** No quadro, o agrupamento define o que o arraste faz. É uma ideia forte: o mesmo quadro serve para triagem por prazo, por pessoa ou por situação.
3. **Colunas fixas e honestas no agrupamento por prazo.** Atrasadas, hoje, amanhã, esta semana, próxima, futuro e sem data aparecem mesmo vazias. A pessoa vê o "nada atrasado" como informação.
4. **Painel lateral de detalhes.** O quadro continua visível, e a edição não tira a pessoa do contexto. A escolha entre painel e janela fica lembrada.
5. **Concluídas recolhidas no fim da coluna** ("mostrar concluídas"), sem sumir. Um filtro padrão que escondia as concluídas foi retirado depois de reclamações.
6. **Contadores com barras relativas** na visão por pessoa: a carga de cada uma comparada à mais carregada.
7. **Cores de coluna e de regra** ajudam a ler, mas viram poluição sem limite. Lá são 25 cores para rótulos e outras 25 para colunas.
8. **Prévia de imagem no cartão.** No laboratório, a foto do experimento é a melhor identificação.
9. **IA que propõe rascunhos.** O assistente nunca aplica direto: mostra cartões para aprovar. Se um dia houver IA no lab-manager, vale o mesmo princípio de "rascunho para aprovar".
10. **Fundo e personalização** foram pedidos e depois criticados, por só aceitar sugestões e não existir no avançado. Fazem pouco pela utilidade.

**O que os usuários elogiam:**
- facilidade de uso;
- campos de progresso e prioridade já prontos;
- lista de verificação marcável no cartão;
- "Minhas tarefas" em quadro;
- integração com e-mail e calendário.

**O que criticam:**
- divisão básico/avançado confusa, com funções que existem num e não no outro;
- relatórios fracos;
- sem @menção nos comentários do básico por muito tempo;
- regressões na versão nova;
- colaboração externa difícil;
- automação só por ferramenta à parte.

---

## 8. O lab-manager hoje, comparado

| Tema | Planner | lab-manager (depois dos Blocos A, B, D, E e F) |
|---|---|---|
| Cronograma com hierarquia, dependências, marco e avanço | Avançado | **Já existe** (Bloco B): 4 níveis, dependências com ciclo barrado, marco e avanço agregado, com teclado |
| Relatório de status | Gerado por IA, só em alguns planos | **Já existe e é mais forte** (Bloco D): só o validado, com versão do plano e impressão |
| Progresso | Marcado pela própria pessoa | **Validado pela supervisão**: só relatório validado conta. É o diferencial do laboratório e não pode ser diluído |
| Tarefas soltas, quadro, lista de verificação, rótulos e anexos de tarefa | Sim | **Não existe**: é o Bloco C2 |
| Agregado pessoal ("minhas tarefas") | Sim | Parcial: a tela inicial mostra o "relatório da vez" e os prazos, sem tarefas |
| Visão por pessoa (carga) | Avançado | Parcial: a coordenação vê os relatórios atrasados por bolsista, sem carga de tarefas |
| Modelos de plano | Sim | **Não existe**: cada bolsista começa o plano de trabalho do zero |
| Notificações | E-mail, celular e Teams | **Não existe**: chega com o Bloco G |
| Atalhos de teclado globais e desfazer | Sim | Não existe (só no Gantt e na galeria) |
| Exportar planilha | Sim | Parcial (egressos e métricas do piloto em CSV) |
| Histórico de alterações da tarefa | Avançado | O `audit_log` existe para os registros sensíveis, sem tela por item |

---

## 9. O que não faz sentido para um laboratório de pesquisa

- **Concluir tarefa como medida de entrega.** No laboratório, o "realizado" é o que a supervisão validou em relatório. A tarefa é organização do dia a dia: concluir **não** muda o realizado do motor, e a tela diz isso.
- **Sprints e backlog.** A pesquisa não trabalha em ciclos fixos de duas semanas. A unidade de tempo é a vigência e o período do relatório.
- **Esforço por pessoa e custos.** Bolsista não tem horas faturáveis. Medir horas criaria vigilância e não ajudaria a orientar.
- **Linha de base.** A versão homologada do plano já é a linha de base, com histórico e diff (Fases 1A e 2A).
- **Campos personalizados livres e regras de cor.** Somam complexidade e quebram a comparação entre laboratórios. Rótulos do laboratório cobrem o caso real (equipamento, campanha de campo, artigo).
- **Portfólio com situação manual.** O lab-manager calcula a situação (planejado × realizado e semáforo) com regra única e auditável. Situação digitada à mão abriria espaço para maquiagem.
- **Tarefas privadas fora de qualquer projeto.** Tudo no app pertence a um laboratório, por isolamento e privacidade. Lembrete pessoal fica fora de escopo.
- **E-mails sinalizados, integração com Teams/Outlook e fundo de plano.** Dependem do ecossistema Microsoft ou não ajudam o trabalho.
- **Assistente de IA no navegador.** O motor do lab-manager é deliberadamente leve (Pyodide) e determinístico. IA fica para uma fase própria, com rascunho para aprovar (seção 7, item 9).
- **Repetição de tarefa** no primeiro corte. Os prazos de relatório já são recorrentes e gerados pelo servidor. Tarefa recorrente (reunião semanal, calibração mensal) é útil, mas pode esperar. Fica como "adaptar depois".

---

## 10. Propostas para o aplicativo inteiro

Além das tarefas, a análise sugere melhorias para o lab-manager todo, em ordem de valor para o laboratório.

1. **"Minhas tarefas" e "Para hoje".**
   - Uma página pessoal que reúne, de todos os projetos:
     - as tarefas atribuídas;
     - os relatórios a enviar;
     - os pedidos de ajuste.
   - Agrupada por prazo, com as colunas fixas da seção 7, item 3.
   - Dá autonomia ao bolsista: uma tela diz o que fazer.
   - *Neste bloco: as tarefas, com agrupamento por prazo. Os relatórios já aparecem na tela inicial.*
2. **Arrastar com equivalente por teclado e por menu**, em todo o app. "Mover para…" em cada cartão e Alt+setas no foco. *Neste bloco: no quadro de tarefas.*
3. **Agrupar para editar.** No quadro, o agrupamento por situação, prazo ou responsável define o que o arraste muda. *Neste bloco: agrupamento por coluna, situação e prazo.*
4. **Cartão com indicadores que só aparecem com dado**: prazo atrasado com ícone e texto, lista "3/5", anexos, comentários, responsáveis e rótulos com nome. *Neste bloco.*
5. **Resumo por pessoa e por situação**, com barras relativas, para a coordenação ver a distribuição do trabalho sem medir horas. *Neste bloco: resumo do quadro.*
6. **Item da lista de verificação vira tarefa.** Um gesto que tira o detalhe da lista e o transforma em trabalho atribuível. *Neste bloco.*
7. **Modelos de plano de trabalho por laboratório.** A coordenação publica um plano-modelo (objetivos, etapas, cronograma típico de IC, mestrado e doutorado), e o bolsista começa a partir dele. O progresso não vai junto. É talvez a maior economia de tempo para o laboratório. *Fica para um bloco próprio, com decisão humana sobre quem publica modelos.*
8. **Notificações e avisos** com preferências por pessoa: atribuição de tarefa, prazo chegando, comentário com @menção e bolsa vencendo. *Bloco G, que espera o PR #5.*
9. **Desfazer em ações reversíveis**: mover tarefa, concluir e excluir item da lista, com aviso "Desfeito" por alguns segundos. Exclusão definitiva sempre pede confirmação. *Neste bloco: confirmação ao excluir e reabertura simples de tarefa concluída.*
10. **Filtros na URL**, para salvar e compartilhar a visão ("atrasadas da Ana"). *Neste bloco: filtros do quadro na URL.*
11. **Exportar para planilha (CSV)** nos quadros e no relatório do projeto. Barato e muito pedido. *Neste bloco: exportar as tarefas do quadro.*
12. **Prévia de imagem no cartão**, a partir do primeiro anexo de imagem. *Neste bloco.*
13. **Histórico por item.** Uma aba "Histórico" na tarefa e no plano, lendo o `audit_log` com nomes e frases em português. *Fica para depois, porque precisa de uma decisão de privacidade (quem vê o histórico de quem).*
14. **Paleta de comandos e atalhos globais** (Ctrl+K para ir a plano, pessoa ou projeto; "?" para listar os atalhos). Ajuda quem usa teclado e quem tem muitos bolsistas. *Fica para depois.*

---

## 11. Recriar / adaptar / descartar

| Função do Planner | Decisão | Justificativa pelo uso real do laboratório |
|---|---|---|
| Tarefa com título, notas, responsáveis, datas e prioridade | **Recriar** | Organiza o trabalho que não cabe no cronograma: pedir um reagente, agendar o equipamento, revisar um capítulo |
| Situação em 3 estados | **Recriar** | Simples e suficiente. Com o aviso explícito de que concluir não conta como entrega validada |
| Quadro com colunas configuráveis | **Recriar** | Cada laboratório tem seu fluxo (a fazer → bancada → análise → escrita) |
| Lista de verificação, com item que vira tarefa | **Recriar** | Protocolos de experimento são listas; o item difícil vira tarefa própria |
| Rótulos | **Adaptar** | Rótulos **do laboratório**, com nome obrigatório e cor de uma paleta curta e acessível, compartilhados entre projetos. Lá são 25 cores por plano, sem nome obrigatório |
| Anexos | **Adaptar** | PDF e imagem pequenos no armazenamento privado do app, com link temporário. Arquivo grande fica em repositório externo, por link |
| Comentários | **Adaptar** | Fio por tarefa, só para quem vê a tarefa. A @menção chega com as notificações do Bloco G |
| Visão em lista (grade) | **Adaptar** | Lista ordenável e filtrável. Sem edição em célula no primeiro corte: o detalhe abre num painel |
| Agrupar e filtrar | **Recriar** | Por coluna, situação, prazo, responsável e rótulo. Filtros na URL |
| Gráficos | **Adaptar** | Resumo com contagem por situação e por responsável, em barras relativas e números, sem gráfico decorativo |
| Visão por pessoa | **Adaptar** | Dentro do resumo: quantas abertas e atrasadas por pessoa. Sem horas |
| Cronograma (Gantt) | **Adaptar** | Reaproveita o Gantt do Bloco B. A tarefa pode se ligar a uma atividade do cronograma, e a visão mostra as tarefas datadas ao lado das atividades |
| Dependências entre tarefas | **Descartar** | Já existem entre atividades do cronograma (Bloco B); a tarefa se liga à atividade |
| Marcos | **Descartar** em tarefas | Já existem no cronograma do plano |
| Minhas tarefas | **Recriar** | Autonomia do bolsista: uma tela com tudo o que é dele |
| Meu dia | **Adaptar** | Vira o agrupamento "hoje" de Minhas tarefas, sem lista manual que se esvazia à noite |
| Prévia no cartão | **Recriar** | Imagem do primeiro anexo; a foto do experimento identifica a tarefa |
| Mover tarefa por arraste | **Recriar com acessibilidade** | Arrastar mais "Mover para…" mais Alt+setas, com anúncio para leitor de tela. Corrige a lacuna do Planner |
| Modelos de plano | **Adaptar depois** | Modelo de **plano de trabalho** por laboratório (seção 10, item 7), em bloco próprio |
| Copiar tarefa | **Adaptar depois** | Útil para rotinas; entra junto com os modelos |
| Repetição | **Adaptar depois** | Para rotinas de bancada; os prazos de relatório já são recorrentes |
| Plano conectado | **Descartar** | O laboratório já tem a ligação natural projeto → plano do bolsista → atividade → tarefa |
| Exportar planilha | **Recriar** | CSV das tarefas do quadro |
| Histórico de alterações | **Adaptar depois** | Pelo `audit_log`, com decisão de privacidade |
| Notificações | **Adaptar** | Bloco G, com preferências por pessoa |
| Campos personalizados, regras de cor | **Descartar** | Complexidade sem ganho; os rótulos cobrem |
| Sprints, esforço, linha de base, calendário de trabalho | **Descartar** | Ver seção 9 |
| Portfólio com situação manual | **Descartar** | A situação é calculada pelo motor, com regra única |
| Tarefas privadas, e-mails sinalizados, fundo de plano | **Descartar** | Fora do escopo de um app de laboratório e do seu isolamento por papel |
| Assistente de IA | **Descartar agora** | Motor leve e determinístico; se vier, como rascunho para aprovar |

---

## 12. Escopo do Bloco C2 (o que entra agora)

- **Onde vivem as tarefas.** Toda tarefa pertence a um **projeto guarda-chuva**. Opcionalmente, pertence também a um **plano de trabalho**, e então aparece no quadro do plano.
  - As colunas são configuráveis por quadro: o do projeto e o de cada plano.
  - Um quadro novo nasce com três colunas editáveis: "A fazer", "Fazendo" e "Feito".
- **Campos:**
  - título, notas, responsáveis (um ou mais membros **ativos** do projeto);
  - prioridade (4 níveis), início e prazo;
  - situação (não iniciada, em andamento, concluída);
  - lista de verificação, rótulos do laboratório;
  - anexos (PDF e imagem, até 5 MB, até 10 por tarefa);
  - comentários;
  - ligação opcional a uma atividade do cronograma do mesmo plano.
- **Visões:**
  - **Quadro**, agrupado por coluna, situação ou prazo;
  - **Lista**;
  - **Resumo**, por situação e por responsável;
  - **Cronograma**, que reaproveita o Gantt do Bloco B com as tarefas datadas.
  - Mais **Minhas tarefas**, agrupada por prazo.
- **Permissões** (do prompt):
  - a coordenação e a vice gerenciam tudo;
  - o orientador designado gerencia as tarefas dos planos dos seus orientandos;
  - o pesquisador edita as tarefas atribuídas a ele e pode criar tarefas no próprio plano (autonomia);
  - o revisor do projeto só lê.
- **Regra explícita na interface:** concluir tarefa não é entrega; só relatório validado entra no realizado.
- **Relação com o PR #5** (agenda, "demandas" e responsáveis por atividade):
  - as **demandas** do #5 são pedidos do laboratório a pessoas, com prazo, vistos na agenda;
  - as **tarefas** deste bloco são o trabalho de um projeto ou plano, organizado em quadro.
  - Quando o #5 entrar, a proposta é:
    - a agenda mostrar também as tarefas com prazo;
    - a coordenação decidir se as demandas viram tarefas do quadro do projeto. **Decisão humana**, registrada no relatório.

---

## 13. Fontes

**Documentação oficial (suporte e acessibilidade)**
- Criar um plano: https://support.microsoft.com/en-us/Planner/create-a-plan-in-microsoft-planner
- Organizar as tarefas da equipe: https://support.microsoft.com/office/organize-your-team-s-tasks-in-microsoft-planner-c931a8a8-0cbb-4410-b66e-ae13233135fb
- Rótulos: https://support.microsoft.com/en-us/planner/flag-your-tasks-with-labels
- Progresso: https://support.microsoft.com/en-us/planner/set-and-update-task-progress
- Prévia no cartão: https://support.microsoft.com/en-US/Planner/set-a-preview-picture-for-a-task
- Lista de verificação: https://support.microsoft.com/en-US/Planner/add-a-checklist-to-a-task
- Notificações: https://support.microsoft.com/en-us/planner/stay-updated-with-notifications-in-planner
- Minhas tarefas e Meu dia: https://support.microsoft.com/en-us/planner/training/manage-your-tasks-with-my-tasks-and-my-day
- Gerenciar tarefas: https://support.microsoft.com/en-us/planner/training/manage-your-tasks-in-microsoft-planner
- Perguntas frequentes: https://support.microsoft.com/en-us/planner/frequently-asked-questions-about-microsoft-planner
- Comentários e conversa: https://support.microsoft.com/planner/comment-on-tasks-in-microsoft-planner
- Atalhos de teclado: https://support.microsoft.com/en-us/Accessibility/planner/keyboard-shortcuts-in-microsoft-planner
- Leitor de tela, agrupar e filtrar: https://support.microsoft.com/en-US/accessibility/planner/use-a-screen-reader-to-group-and-filter-tasks-on-a-board-in-microsoft-planner
- Leitor de tela, detalhes da tarefa: https://support.microsoft.com/en-US/Accessibility/planner/use-a-screen-reader-to-add-and-update-details-to-tasks-in-microsoft-planner
- Básico × avançado: https://support.microsoft.com/en-us/planner/compare-microsoft-planner-basic-vs-premium-plans
- Recursos avançados: https://support.microsoft.com/Planner/teams/advanced-capabilities-with-premium-plans-in-planner
- Novidades: https://support.microsoft.com/planner/whats-new-in-microsoft-planner
- Cronograma: https://support.microsoft.com/en-us/planner/timeline-view
- Grade e cronograma: https://support.microsoft.com/en-us/office/build-a-project-in-grid-and-timeline-views-b01443f4-0e85-4952-b1f2-f4b55e4a90be
- Caminho crítico: https://support.microsoft.com/en-us/planner/show-the-critical-path-of-a-plan
- Marcos: https://support.microsoft.com/en-us/office/add-a-milestone-583be27b-1659-4a7a-a047-e9b9cb6a4834
- Visão por pessoa: https://support.microsoft.com/en-us/office/people-view-in-project-181c2cec-8a92-4b81-a4dc-6d2cc42b21ef
- Visão de capacidade: https://support.microsoft.com/en-us/planner/use-capacity-view-microsoft-planner
- Cores condicionais: https://support.microsoft.com/en-us/planner/use-conditional-colors-unified-plans
- Campos personalizados: https://support.microsoft.com/en-us/office/create-a-custom-field-in-project-839d206f-b314-48f5-aa06-79140db93b94
- Sprints: https://support.microsoft.com/en-us/office/plan-a-project-in-sprints-in-project-for-the-web-7536fbef-0ece-47bf-beae-6a8ac2c69955
- Modelos próprios: https://support.microsoft.com/planner/use-custom-templates-microsoft-planner
- Planos conectados: https://support.microsoft.com/en-us/planner/connected-plans
- Assistente no Copilot: https://support.microsoft.com/planner/what-can-you-do-with-planner-agent-in-copilot
- Adoção: https://adoption.microsoft.com/en-us/microsoft-planner/

**API e limites**
- Tarefa: https://learn.microsoft.com/en-us/graph/api/resources/plannertask
- Detalhes da tarefa: https://learn.microsoft.com/en-us/graph/api/resources/plannertaskdetails
- Item da lista: https://learn.microsoft.com/en-us/graph/api/resources/plannerchecklistitem
- Coluna: https://learn.microsoft.com/en-us/graph/api/resources/plannerbucket
- Plano e detalhes: https://learn.microsoft.com/en-us/graph/api/resources/plannerplan · https://learn.microsoft.com/en-us/graph/api/resources/plannerplandetails
- Atribuição: https://learn.microsoft.com/en-us/graph/api/resources/plannerassignment
- Rótulos aplicados: https://learn.microsoft.com/en-us/graph/api/resources/plannerappliedcategories
- Anexo: https://learn.microsoft.com/en-us/graph/api/resources/plannerexternalreference
- Dica de ordem: https://learn.microsoft.com/en-us/graph/api/resources/planner-order-hint-format
- Repetição: https://learn.microsoft.com/en-us/graph/api/resources/plannertaskrecurrence?view=graph-rest-beta
- Visão geral da API: https://learn.microsoft.com/en-us/graph/api/resources/planner-overview
- Limites (básico): https://learn.microsoft.com/en-us/office365/planner/planner-limits
- Limites (avançado): https://learn.microsoft.com/project-for-the-web/project-for-the-web-limits-and-boundaries

**Blog oficial**
- Janeiro de 2025: https://techcommunity.microsoft.com/blog/PlannerBlog/whats-new-in-microsoft-planner---january-2025/4371460
- Março de 2025: https://techcommunity.microsoft.com/blog/plannerblog/whats-new-in-microsoft-planner---march-2025/4397155
- Maio de 2025: https://techcommunity.microsoft.com/blog/plannerblog/what%e2%80%99s-new-in-microsoft-planner-%e2%80%93-may-2025/4418488
- Junho de 2025: https://techcommunity.microsoft.com/t5/planner-blog/what-s-new-in-microsoft-planner-june-2025/ba-p/4428519
- Dezembro de 2024: https://techcommunity.microsoft.com/blog/plannerblog/whats-new-in-microsoft-planner-–-december-2024/4356103
- Quadro em Minhas tarefas e Meu dia: https://techcommunity.microsoft.com/blog/plannerblog/new-and-improved-board-view-in-my-tasks-and-my-day/4372396
- Dependências e caminho crítico: https://techcommunity.microsoft.com/t5/planner-blog/advanced-project-planning-with-microsoft-planner-dependencies/ba-p/4168235
- Linha de base: https://techcommunity.microsoft.com/blog/plannerblog/announcing-updates-to-the-baseline-feature-in-microsoft-planner/4369465
- Portfólios: https://techcommunity.microsoft.com/blog/plannerblog/manage-multiple-plans-effortlessly-with-the-new-portfolios-feature-in-microsoft-/4342145
- Fundos: https://techcommunity.microsoft.com/blog/plannerblog/personalize-your-plans-with-custom-backgrounds/4390302

**Vídeos (descrição e capítulos) e artigos de terceiros**
- Guia completo em vídeo, só descrição e capítulos: https://rutube.ru/video/26af39a44fa6a248372378bb4d6ab1ac
- Tutorial em vídeo reproduzido em artigo: https://www.geeky-gadgets.com/how-to-use-microsoft-planner-to-manage-projects-step-by-step/
- Guia rápido (Computerworld): https://www.computerworld.com/article/3586185/microsoft-planner-cheat-sheet.html
- Comparativo com Trello (Zapier): https://zapier.com/blog/microsoft-planner-vs-trello/
- Prós e contras (UC Today): https://www.uctoday.com/collaboration/microsoft-planner-vs-other-project-management-tools-pros-and-cons/
- Resenha do plano avançado (concorrente; ler com cautela): https://www.projectmanager.com/blog/what-is-microsoft-planner-premium
