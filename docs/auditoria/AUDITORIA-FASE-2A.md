# Auditoria da Fase 2A

Uma seção por bloco, na ordem de execução (A → E → F → G → B → D → C).

---

## Bloco A — Perfil completo e 2FA

**Data:** 05/12/2026 · **Base auditada:** `fase-2a-bloco-a` (a partir da `main` em `5c15182`)

### Veredito

A entrega cumpre a especificação, com uma mudança de desenho (matrícula fora de `profiles`, item A-1 abaixo). Reproduzi aqui:
- **banco:** 12 arquivos e 729 testes no PostgreSQL 17 emulado, 61 deles novos;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (155) e build;
- **banco de telas:** 477 testes sem as imagens, que dependem do Linux do CI.

E2E, imagens e `perf` ficam para o CI.

O ponto mais sensível é a exigência de `aal2` dentro de `is_lab_coordinator`, `is_project_coordinator`, `supervised_plan_ids` e `shares_project_with`. Ela fecha a gestão no banco, não só na tela. O teste `T-DB-2A-A4b..h` confere os dois lados: uma senha vazada (sessão `aal1`) não lê matrícula nem planos do laboratório e não gera convite.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| A-1 | **Alta** (de desenho) | A especificação pede `matricula` em `profiles`. Mas a linha de `profiles` é legível por quem compartilha projeto (`profiles_select` → `shares_project_with`), e RLS é por linha, não por coluna: a matrícula vazaria para os colegas | Tabela 1:1 `profile_private`, com RLS própria: o dono e a coordenação/vice (com `aal2`) de laboratório em que a pessoa tem ou teve vínculo |
| A-2 | **Média** | Com `aal2` exigido para a coordenação, a criação do laboratório com o primeiro projeto em `/comecar` falharia no meio: o laboratório seria criado e o projeto recusado pela RLS | `AntesDeCoordenar`: quem vai criar laboratório (em `/comecar` e em "Criar outro laboratório") ativa a verificação antes de ver o formulário |
| A-3 | Média | A situação de 2FA ficava em cache por 60 s; logo depois de criar o laboratório, a guarda ainda achava que a pessoa não precisava de 2FA, e a tela de gestão aparecia vazia | `useCreateLab` invalida `['duas-etapas']` |
| A-4 | Baixa | O orçamento de 180 kB gzip de `/entrar` estourou em 0,6 kB | `sessaoIncompleta` síncrona, num módulo próprio; foto do avatar fora de `components`; traduções de erro do 2FA no pedaço carregado sob demanda. Hoje: cerca de +220 B em relação à `main`, com 85 B de folga |
| A-5 | Baixa | Na demonstração e no banco de telas, a seção de segurança aparecia como erro (sem resposta de `my_mfa_status`) | Sem resposta e sem erro, vale "2FA desligada e opcional" |
| A-6 | **Alta** (achado pelo E2E do CI) | Depois de confirmar o primeiro código, a situação de 2FA era relida e já mostrava o fator ativo. O componente pai trocava o cadastro pela tela seguinte e **os códigos de recuperação sumiam antes de a pessoa guardá-los**. O mesmo aconteceria ao trocar de janela para salvar os códigos | O pai mantém o cadastro na tela do início até "Concluir" (`onIniciar`), e a releitura só acontece no "Concluir". Teste `T-FE-2A-A4g` |
| A-7 | Baixa | O E2E novo usava `__dirname`, que não existe em módulo ESM | Caminho a partir de `process.cwd()`, como nos outros E2E. O helper também deixou de reenviar o código da mesma janela de 30 s |

### Riscos que ficam

1. **Permissões no `auth` do Supabase real.** A migração cria um gatilho em `auth.mfa_factors` e `use_mfa_recovery_code` apaga linhas dessa tabela, como `postgres`. O repositório já tem gatilho em `auth.users`, e o CI usa a pilha local do Supabase. Se o projeto na nuvem recusar, a falha aparece ao aplicar em homologação, e o gatilho de auditoria vira uma chamada pela RPC.
2. **Lockout.** Quem perde o celular e os códigos depende de atendimento manual (`docs/PILOTO.md`, seção 15.3). Sem SMTP próprio, não há recuperação por e-mail.
3. **`accept_invite` em sessão `aal1`.** A checagem "Você já coordena este projeto" usa `is_project_coordinator`, que agora exige `aal2`. A coordenação poderia, em teoria, aceitar convite do próprio projeto como membro numa sessão só com senha. Não dá poder novo (nenhuma tela de gestão abre sem `aal2`). Fica registrado para o Bloco F, que mexe em `memberships`.
4. **Termos de uso.** O texto mudou, e a versão subiu para `2027-01` por decisão do usuário: todos aceitam de novo no próximo acesso.

### Arquivos

- `supabase/migrations/20261210000001_phase2a_block_a.sql`
- `supabase/tests/020_phase2a_block_a.test.sql`. Os auxiliares de login dos testes 001–011 e `perf` passaram a montar o JWT com `aal2`, que é como a coordenação entra depois da segunda etapa
- `scripts/pg-emulado/bootstrap.sql`: `auth.jwt()` e `auth.mfa_factors`
- `supabase/config.toml`: `[auth.mfa.totp]` e os buckets `avatares` e `curriculos`
- Frontend:
  - `features/auth`: segunda etapa, cadastro do fator e guardas;
  - `features/profile`: foto, matrícula, currículos e segurança;
  - `lib/curriculos.ts`, `lib/duasEtapas.ts`, `lib/sessaoIncompleta.ts`;
  - termos e privacidade;
  - E2E `fluxo-fase2a-bloco-a.spec.ts` e 2FA nos fluxos que criam laboratório.

---

## Bloco E — Bolsas

**Data:** 06/12/2026 · **Base auditada:** `fase-2a-bloco-e`

### Veredito

A entrega cumpre a especificação, com duas mudanças de desenho: o valor fica numa tabela à parte (E-1) e a modalidade fica numa coluna nova do plano (E-2). Reproduzi aqui:
- **banco:** 770 testes no PostgreSQL 17 emulado, 37 deles novos;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (161) e build.

E2E, imagens e `perf` ficam para o CI.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| E-1 | **Alta** (de desenho) | A especificação põe `monthly_amount_cents` em `scholarships`, mas a bolsa é visível ao bolsista e ao orientador, e o valor só pode ser visto pela coordenação. Com RLS por linha, a coluna vazaria | Tabela `scholarship_values`, com política só para a coordenação |
| E-2 | **Média** (de desenho) | Trocar o texto de `grant_type` pela modalidade mudaria os planos homologados em relação ao retrato da versão, e a revisão mostraria uma diferença que o bolsista não fez | Coluna nova `grant_modality`. O texto antigo fica como observação, e o "atualizado em" dos planos não muda na migração |
| E-3 | Baixa | A função auxiliar das políticas estava sem permissão de execução para `authenticated`: a coordenação não conseguia cadastrar | `grant execute` (ela só devolve o projeto de um plano) |
| E-4 | Baixa | Período invertido chegava ao `daterange` antes da `check` e devolvia erro técnico em inglês | O gatilho valida o período primeiro, com mensagem em português |
| E-5 | Baixa | O painel do laboratório aparecia com erro para um membro que abrisse a página pelo endereço | O painel só é montado para coordenação e vice |
| E-6 | Média | O orçamento de 180 kB de `/entrar` voltou a estourar (180,3 kB). O `Switch`, agora compartilhado, foi para o pedaço comum de componentes, que a entrada baixa inteiro: menus, tabelas e diálogos que a tela de login não usa | O `Switch` virou `Checkbox`, e o grupo `entrada` (`tags: ['$initial']`) no `vite.config.ts` põe num pedaço só o que a entrada importa. Resultado: **178,9 kB** (era 179,7 kB na `main`), cerca de 1,1 kB de folga para os próximos blocos |

### Riscos que ficam

1. **Sobreposição entre laboratórios.** A regra de acúmulo vale dentro do laboratório. Uma pessoa com bolsa em dois laboratórios não é bloqueada, porque uma coordenação não vê as bolsas do outro laboratório.
2. **Conflito com o PR #5.** Este bloco mexe pouco em `PlanTabs.tsx`, `PlanView.tsx`, `PlanViewPage.tsx`, `planTypes.ts` e `planApi.ts`, que o #5 também altera. O conflito, se houver, é de poucas linhas.

### Arquivos

- `supabase/migrations/20261210000002_phase2a_block_e.sql`, `supabase/tests/021_phase2a_block_e.test.sql`
- Frontend:
  - `lib/bolsas.ts` e o teste;
  - `features/bolsas/` (dados, seção do plano e painel do laboratório);
  - modalidade no editor e na visão do plano;
  - termos, privacidade e quadro "O que mudou";
  - fixturas.
- E2E: `fluxo-fase1a.spec.ts`

---

## Bloco F — Banco de egressos

**Data:** 06/12/2026 · **Base auditada:** `fase-2a-bloco-f`

### Veredito

A entrega cumpre a especificação. Reproduzi aqui:
- **banco:** 799 testes no PostgreSQL 17 emulado, 29 deles novos;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (163), build e o banco de telas sem imagens (483).

E2E, imagens e `perf` ficam para o CI.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| F-1 | **Média** | `reject_membership` também marca o vínculo como `REMOVED`. Migrar "todos os `REMOVED`" com `left_at = updated_at`, como pede a especificação, poria pedidos recusados no banco de egressos | Só recebe data quem tem status `ACTIVE` em algum momento no `audit_log`; pedidos recusados ficam sem `left_at`. A desistência de pedido pendente (`leave_project`) segue a mesma regra |
| F-2 | Média | `remove_member` encerra as orientações. Sem registro, a ficha do egresso não teria o orientador que a especificação pede | `left_mentor_names` é preenchido antes de as orientações serem encerradas (também em `leave_project`) |
| F-3 | Baixa | A data de entrada comparada em UTC recusaria uma saída "hoje" perto da meia-noite | As datas são comparadas no fuso do laboratório |
| F-4 | Baixa | Exportação CSV abre em planilha: um nome ou observação começando com `=` viraria fórmula | Essas células recebem um apóstrofo na frente; aspas, `;` e quebras de linha vão entre aspas |
| F-5 | Baixa | O BOM do CSV estava como caractere invisível no código-fonte (o ESLint recusou) | `String.fromCharCode(0xfeff)` |

### Riscos que ficam

1. **`accept_invite` em sessão `aal1`** (item 3 do Bloco A): continua como estava. Este bloco não mexeu em `accept_invite`.
2. **Assinatura de `remove_member`.** Ela mudou: a versão de 1 argumento foi removida. Um cliente antigo (aba aberta antes do deploy) recebe erro ao remover alguém, até recarregar a página. O aviso de nova versão (Fase 1D) já pede essa recarga.

### Arquivos

- `supabase/migrations/20261210000003_phase2a_block_f.sql`, `supabase/tests/022_phase2a_block_f.test.sql` e a atualização do 009
- Frontend:
  - `lib/egressos.ts` e o teste;
  - `features/egressos/` (página, ficha e exportação);
  - diálogo de saída na aba "Membros";
  - consentimento no perfil;
  - rota e navegação;
  - textos legais;
  - fixturas e tela no banco de telas.
- E2E: `fluxo-fase1c-bloco-a.spec.ts`
- `.gitignore`: `.claude/settings.local.json` (permissões locais do Claude Code)

---

## Bloco B — Cronograma com Gantt e hierarquia

**Data:** 06/12/2026 · **Base auditada:** `fase-2a-bloco-b`

### Veredito

A entrega cumpre a especificação. A escolha central foi manter os meses: eles são calculados das datas e por isso não quebram o motor, a grade, a aderência nem a paridade. Reproduzi aqui:
- **banco:** 15 arquivos de teste, com 27 novos e 4 fixturas de paridade novas;
- **motor:** 63 testes com Python 3.12;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (173), build e o banco de telas (483).

E2E, imagens e `perf` ficam para o CI.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| B-1 | **Alta** | A validação de relatório muda o status por dentro de outro gatilho (revisão → status), na profundidade 2. A trava contra recursão do avanço (`pg_trigger_depth() > 1`) pularia justamente esse caso, e o avanço nunca seria atualizado | A trava vale só para o ramo do cronograma. O teste `T-DB-2A-B4` valida um relatório de verdade e confere o pai em 25% |
| B-2 | **Média** | A aderência do motor somava todas as atividades. Com hierarquia, pai e filhas seriam contados juntos e o planejado dobraria | O motor conta só as folhas quando a entrada traz `parent_id` (teste `T-ENG-2A-B`). O formulário de relatório também lista só as folhas |
| B-3 | Média | Checar ciclo linha a linha recusaria uma indentação feita em lote: o editor grava várias atividades de uma vez, e o estado intermediário parece um ciclo | Gatilhos de restrição adiados para o fim da transação (`deferrable initially deferred`) |
| B-4 | Baixa | O `ruff format` local reformatou arquivos que o bloco não tocava, e um deles perdeu um comentário que o lint precisava | Os arquivos foram restaurados; entraram só as mudanças do bloco |
| B-5 | Baixa | No editor, a coluna é estreita, e a barra selecionada podia ficar fora da área visível da linha do tempo | A linha do tempo rola até a barra selecionada |
| B-6 | **Alta** (achado pelo E2E do CI) | O salvamento automático do cronograma falhava no Supabase com `DELETE requires a WHERE clause`. O Supabase carrega a extensão `pg-safeupdate` nas conexões da API, e a função de avanço limpava a tabela temporária com `delete` sem `where`. O Postgres emulado não tem essa extensão, por isso os testes locais passaram | `truncate` na tabela temporária. Fica a lição para os próximos blocos: nada de `delete`/`update` sem `where`, mesmo em tabela temporária |
| B-7 | **Alta** (achado pelo E2E do CI) | Atividade só com meses virava "do dia 1 do mês" ao "último dia do mês". Numa vigência que começa ou termina no meio do mês (o caso comum), ela "começava antes da vigência", e o envio para homologação era recusado | As datas calculadas dos meses ficam presas à vigência (`schedule_dates_of_months`, com a mesma regra no front e nas fixturas). Um mês além da vigência continua acusando erro. Testes `T-DB-2A-B1j` e `T-FE-2A-B1` |

### Riscos que ficam

1. **Conflito com o PR #5.** O #5 cria `schedule_activity_assignees` e mexe em `PlanTabs.tsx`, `planApi.ts`, `planTypes.ts` e `PlanView.tsx`, todos tocados aqui. O conflito, se houver, é localizado (aba 5 e tipos da atividade). O responsável pela atividade deve usar a equipe do plano que o #5 traz.
2. **Atividade já citada em relatório não pode ser excluída.** `report_activities.activity_id` não tem `on delete`. Na prática, isso só aparece em plano homologado, que não é editável. Fica registrado.
3. **Desempenho do avanço.** `refresh_schedule_progress` roda por linha em gravações de cronograma, com tabela temporária. Para planos de dezenas de atividades é imperceptível. Se surgirem cronogramas de centenas de linhas, vale passar para gatilho por instrução.

### Arquivos

- `supabase/migrations/20261210000004_phase2a_block_b.sql`, `supabase/tests/023_phase2a_block_b.test.sql`, `supabase/tests/004_validation_parity.test.sql` (regerado)
- `engine/engine/validacao.py`, `engine/engine/api.py`, `engine/tests/` (fixturas 08 a 11 e testes)
- Frontend:
  - `features/plans/hierarquia.ts` e o teste;
  - `features/plans/gantt/` (Gantt, formulário e teste);
  - abas no editor e na leitura;
  - tipos, salvamento e diff com dependências;
  - formulário de relatório só com folhas;
  - fixturas com datas e uma dependência.
- E2E: `fluxo-fase1a.spec.ts`

---

## Bloco D — Relatório geral do projeto e folha de resumo

**Data:** 06/12/2026 · **Base auditada:** `fase-2a-bloco-d`

### Veredito

A entrega cumpre a especificação.
- O relatório é montado por uma função só, que respeita as mesmas regras de visibilidade das tabelas que lê.
- O planejado × realizado vem do motor, não de uma conta paralela.
- A impressão é só CSS.

Reproduzido aqui:
- **banco:** 16 arquivos de teste, com 13 novos;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (186) e build;
- **banco de telas:** as duas telas novas no axe e no reflow;
- **impressão:** PDF gerado pelo Chromium e conferido página a página.

E2E e imagens ficam para o CI.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| D-1 | **Alta** | A função é `security definer` e checava só `can_view_plan`. A revisão do projeto vê o plano, mas a RLS de `scholarships` não mostra a bolsa a ela. O relatório entregaria agência, modalidade e período da bolsa a quem não os vê no aplicativo | A bolsa só entra se `can_view_scholarship` permitir. O valor continua só para a coordenação. Teste `T-DB-2A-D2d` com um revisor que não orienta |
| D-2 | Média | O progresso usaria qualquer relatório validado, mesmo validado depois da data final escolhida. Um relatório "até setembro" mostraria avanço validado em outubro | O progresso conta só validação feita até a data final, no fuso do laboratório (`T-DB-2A-D1i`) |
| D-3 | Média | Na tela de 320 px, a tabela do cronograma rolava na horizontal (período em linha única ao lado da barra) | No celular o período vai para baixo do título. No papel e na tela larga, continua em coluna |
| D-4 | Baixa | A folha de resumo de um plano típico (6 atividades) passava uma linha para a página 2 | Escala tipográfica menor só na impressão (tudo é `rem`) |
| D-5 | Baixa | Datas de envio e revisão saíam sem o ano ("13 ago."), o formato das telas. No papel, o documento é lido fora de contexto | Datas completas no relatório: "13/08/2026 19:10", no fuso do laboratório |

### Riscos que ficam

1. **Cada abertura do relatório grava em `audit_log`.** A consulta não é refeita sozinha (sem nova busca ao voltar à aba). Mesmo assim, quem recarrega a página gera um registro novo. O volume é pequeno, mas é o comportamento pedido ("registrar a geração").
2. **Relatório do projeto com muitos planos** faz uma chamada por plano e baixa as imagens de todos. Para dezenas de planos com fotos, a impressão pode demorar para ficar pronta. O botão de imprimir só libera depois que os dados de todos os planos chegam, mas as imagens podem ainda estar carregando.
3. **Versão do plano à época** usa a data de envio do relatório. Um relatório reenviado depois de uma nova homologação mostra a versão nova. É o retrato de quando o texto final foi enviado.

### Arquivos

- `supabase/migrations/20261210000005_phase2a_block_d.sql` e `supabase/tests/024_phase2a_block_d.test.sql`
- Frontend:
  - `lib/relatorioGeral.ts` e o teste;
  - `features/relatorioGeral/`: API, documento, moldura de impressão, páginas do plano e do projeto, CSS de impressão e teste;
  - rotas em `App.tsx`;
  - botões em `PlanViewPage` e `ProjectPage`;
  - tipo da entrada do motor;
  - Privacidade e Termos.
- Banco de telas: fixturas com `plan_general_report`, duas telas novas e as imagens de `projeto` (o cabeçalho ganhou o botão)
- E2E: `fluxo-fase1b.spec.ts`

---

## Bloco C — Tarefas estilo Planner

**Data:** 06/12/2026 · **Base auditada:** `fase-2a-bloco-c`

### Veredito

A entrega cumpre a especificação e corrige lacunas de acessibilidade que o próprio Planner tem: mover cartão pelo teclado, e concluir só no passar do mouse. As regras de acesso ficam no banco, e a interface só as consulta.

Reproduzido aqui:
- **banco:** 17 arquivos de teste, com 39 novos;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (197) e build;
- **banco de telas:** 491 testes sem imagens.

E2E e imagens ficam para o CI.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| C-1 | **Alta** | Uma tarefa do plano podia ser atribuída a um colega que não vê o plano, e esse colega não enxergava a própria tarefa | Quem é responsável (e ativo no projeto), ou orienta um responsável, vê e edita **aquela tarefa**, sem ganhar acesso ao plano. Testes `T-DB-2A-C3a`, `C3a2` e `C3a3` |
| C-2 | Média | Um gatilho que barrava excluir coluna com tarefas, somado a `on delete restrict`, impediria excluir um plano: a cascata leva colunas e tarefas juntas | Chave estrangeira padrão, verificada no fim do comando. Coluna com tarefas continua barrada (`C7c`), e excluir o plano funciona (`C7e`) |
| C-3 | Média | Em 320 px, os textos para leitor de tela (`sr-only`, posicionados) dos cartões em colunas fora da tela alargavam o documento, apesar da rolagem própria do quadro | Cartão e coluna com `position: relative`: o recorte da rolagem passa a valer para eles |
| C-4 | Baixa | No celular, os filtros ocupavam a primeira tela inteira | Recolhidos atrás de "Filtros (n)" abaixo de 600 px |
| C-6 | **Alta** | Criar tarefa pela API dava 403. O `insert … returning` passa pela política de leitura, que chamava `can_view_task(id)`; essa função `stable` relê a tabela com a fotografia de antes do insert e não enxerga a linha nova. Os testes SQL não pegaram porque não usavam `RETURNING`; o E2E pegou | A política de leitura checa o quadro pelas colunas da própria linha (`can_view_task_scope(project_id, plan_id)`) ou a atribuição. Teste `T-DB-2A-C1f` com `RETURNING`, que falha com a política antiga |
| C-5 | Baixa | Soltar um cartão em "Hoje", no agrupamento por prazo, podia deixar o início depois do prazo e o banco recusaria | O início acompanha o novo prazo (teste de unidade) |

### Riscos que ficam

1. **Arquivos órfãos no Storage.** Ao excluir uma tarefa, o app apaga os anexos antes. Se a exclusão em cascata vier por outro caminho, como excluir o plano ou o projeto, os arquivos ficam no bucket. O banco do Supabase não apaga objetos do Storage por SQL. Uma limpeza periódica pode ser feita depois.
2. **Custo das políticas.** As políticas chamam funções por linha (`can_view_task` e similares). Para quadros de dezenas ou centenas de tarefas é imperceptível. Se surgirem quadros perto do limite de 2.000, vale um índice parcial ou uma função por conjunto.
3. **Ordem por números fracionários.** Reordenar muitas vezes no mesmo ponto esgota a precisão depois de dezenas de inserções seguidas entre as mesmas vizinhas. Não há renumeração automática; se aparecer, renumerar a coluna resolve.
4. **Conflito com o PR #5.**
   - O #5 também mexe em `PlanViewPage.tsx` (ações do cabeçalho), `ProjectPage.tsx` (Mais ações), `navegacao.ts` e `IconeNav.tsx` (item Agenda).
   - O conflito é localizado.
   - As "demandas" do #5 e as tarefas precisam de uma decisão humana (ver o relatório).

### Arquivos

- `docs/analises/PLANNER.md`
- `supabase/migrations/20261210000006_phase2a_block_c.sql`, `supabase/tests/025_phase2a_block_c.test.sql`
- Frontend:
  - `lib/tarefas.ts` e o teste;
  - `features/tarefas/`: API, quadro, cartão, painel, visões, páginas, aparência e teste;
  - rotas em `App.tsx`;
  - "Minhas tarefas" em `navegacao.ts` e `IconeNav.tsx`;
  - botões em `PlanViewPage` e `ProjectPage`;
  - Privacidade e Termos.
- Banco de telas: fixturas com tarefas e três telas novas; 22 imagens de desktop removidas para o CI gerar de novo
- E2E: `fluxo-fase1b.spec.ts`

---

## Bloco G1 — Integração do PR #5

**Data:** 07/12/2026 · **Base auditada:** `fase-2a-bloco-g`

### Veredito

A fusão preserva as regras das duas pontas. O risco central era a ordem das migrações: a do #5, escrita antes da 2A, roda depois dela. Isso foi tratado com uma migração de reconciliação e um teste que falha sem ela.

### Achados (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| G1-1 | **Alta** | Renumerada para depois da 2A, a migração do #5 redefiniria `supervised_plan_ids` **sem** a exigência de `aal2` da coordenação (Bloco A). A coordenação sem a segunda etapa voltaria a supervisionar planos | `20261211000002` define a soma das regras; teste `T-DB-2A-G1a` |
| G1-2 | Média | `my_creatable_scopes` (do #5) oferecia o escopo de laboratório inteiro à coordenação sem `aal2`. A criação falharia depois, na RPC | Mesma exigência de `aal2`; teste `G1d`/`G1e` |
| G1-3 | Média | O quadro de tarefas do plano (Bloco C) não conhecia os co-encarregados do #5 | `can_manage_task_board` usa `is_plan_assignee`; teste `G1f` |
| G1-4 | Baixa | Os testes do #5 tinham número `011`/`012`, já usados | Renumerados para `026`/`027` |
| G1-5 | **Alta** | No banco real, o início não carregava: `GET /work_plans` respondia **300**. `work_plan_members`, do #5, liga `work_plans` a `profiles` e cria um segundo caminho, o que deixa `researcher:profiles(...)` ambíguo. O modo de demonstração não percebe (os testes de tela passaram); só o E2E pegou | Todo embed de `profiles` passa a nomear a chave (`profiles!work_plans_researcher_id_fkey` e outras), e um teste de unidade recusa embed sem a chave |

### Riscos que ficam

1. **`responsible_id` (Bloco B) e encarregados por atividade (#5)** são dois conceitos de "responsável pela atividade". A tela usa os do #5. O `responsible_id` continua sem uso na interface e pode ser removido numa migração futura.
2. **Imagens de base:** a barra lateral ganha "Agenda". As imagens de desktop são geradas de novo no CI.

---

## Bloco G2 — Notificações

**Data:** 07/12/2026 · **Base auditada:** `fase-2a-bloco-g2`

### Veredito

As notificações seguem as regras de visibilidade que já existem:
- revisão vai a quem supervisiona, com a mesma lista de `supervised_plan_ids`;
- bolsa vai a quem a vê, pela mesma regra de `can_view_scholarship`;
- a tarefa e a menção respeitam quem acompanha a tarefa.

Nada é escrito ou lido fora das RPCs.

### Achados (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| G2-1 | Média | O contador da barra contava só as notificações, e a página mostrava também os avisos do mural. Os dois números não batiam | O contador soma os avisos ainda sem ciência (testes `G2y`/`G2z`) |
| G2-2 | Baixa | "Relatório atrasado" diário viraria ruído | Uma vez por prazo, com janela de 30 dias |

### Riscos que ficam

1. **Duplicação de regra de quem supervisiona.** `_plan_supervisors` repete, vista pelo plano, a lista de `supervised_plan_ids`. Se uma mudar, a outra precisa acompanhar. Os testes `028` e `029` cobrem as duas.
2. **Sem limpeza de notificações antigas.** Uma rotina pode apagar as lidas há mais de 180 dias, no mesmo `robo-diario`.
3. **Notificações diárias só em produção.** O robô usa o banco de produção.

---

## IA-1 — Feed ICS e Edge Functions

**Data:** 07/12/2026 · **Base auditada:** `fase-2a-ia-1-ics`

### Veredito

O feed reaproveita a agenda do app em vez de recriar as regras. `_agenda_items_for` chama a mesma `my_agenda_items` com a identidade da pessoa, e o teste compara os dois resultados.
- O token só existe na tela, no momento de gerar.
- O ICS não leva texto livre nem nomes de outras pessoas.
- A chave de serviço fica restrita às funções que precisam dela, com varredura no CI.

### Achados (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| IA1-1 | Média | O `.ics` baixado na Agenda (vindo do #5) levava a descrição livre e os nomes dos participantes | O navegador passa a usar o gerador do servidor; o teste do #5 foi invertido (não pode conter os nomes) |
| IA1-2 | Baixa | Sem dobra em 75 octetos, linhas longas com acentos quebravam alguns leitores de calendário | Dobra por octeto, sem cortar caractere UTF-8; teste com 200 octetos de "ação" |

### Riscos que ficam

1. **Link vazado.** Quem tiver o link lê a agenda até ele ser trocado. Mitigação: o link aparece uma vez, e a tela e os Termos explicam como trocar.
2. **Sessão `aal1` no feed.** Itens que dependem da segunda etapa da coordenação (a visão de laboratório inteiro) não entram no feed. É intencional: o feed é pessoal e não tem como pedir o código.
3. **Funções reservadas.** `mcp`, `agenda-sync` e `conexoes-oauth` respondem 501 se forem publicadas antes das etapas delas. É inofensivo.

---

## IA-2 — Servidor MCP (só leitura)

**Data:** 07/12/2026 · **Base auditada:** `fase-2a-ia-2-mcp`

### Veredito

O assistente não tem caminho próprio até os dados. Cada ferramenta chama uma única RPC `ai_*` com o token da própria pessoa, e as RPCs reaproveitam os mesmos predicados do app:
- `can_supervise_plan`, `supervised_plan_ids` e os vínculos ativos;
- a agenda de `my_agenda_items`.

Por cima delas vêm a chave do laboratório (`allow_external_ai`, desligada por padrão), o limite diário e o registro sem texto livre. A função `mcp` não conhece a chave de serviço, e o CI reprova se ela aparecer.

### Achados (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| IA2-1 | Média | Coordenação no prazo de carência do 2FA podia autorizar o assistente só com a senha, e o token `aal1` sairia sem acesso aos dados de supervisão, sem explicação | A tela de consentimento exige ativar a verificação antes; as RPCs de supervisão recusam `aal1` da gestão com mensagem clara |
| IA2-2 | Média | Um cliente com registro dinâmico pode se chamar "Claude" e pedir retorno para qualquer endereço | A tela mostra o **domínio** de retorno e recusa endereço sem https (exceto `localhost`) |
| IA2-3 | Baixa | Erros do banco (ex.: `invalid input syntax for type uuid`) chegariam à IA em inglês, com detalhes internos | Só passam as mensagens escritas nas RPCs; o resto vira uma frase genérica; os argumentos são validados por zod antes do banco |
| IA2-4 | Baixa | Pergunta de busca com uma letra listaria muita gente | `buscar_pessoa` exige 2 letras e devolve no máximo 10 |

### Riscos que ficam

1. **Recurso beta.** O servidor OAuth do Supabase está em beta, e os nomes da API mudaram entre a documentação e o `supabase-js` 2.120 (`listGrants` e `revokeGrant` no lugar de `getUserGrants`). O teste de fumaça da CONEXOES §3.2 é obrigatório antes de produção.
2. **Phishing de consentimento.** Qualquer cliente pode se registrar com o nome que quiser. Mitigações:
   - a tela mostra o domínio de retorno;
   - o assistente só lê;
   - o recurso depende da coordenação;
   - o acesso é revogável no perfil.
3. **Dados lidos pela empresa da IA.** O que o assistente lê sai do controle do laboratório e segue os termos da empresa da IA. Mitigações:
   - o recurso vem desligado;
   - o aviso aparece no interruptor, no consentimento, na Privacidade e nos Termos;
   - nada de contato, foto, Lattes ou valor de bolsa sai.
4. **Injeção de instruções.** Texto escrito por pessoas pode conter ordens para a IA. Mitigações:
   - ele vem marcado como `texto_do_usuario` e cortado em 500 caracteres;
   - as instruções do servidor e a skill mandam não seguir;
   - não há ferramenta de escrita nesta etapa.
5. **Chave assimétrica.** Se o projeto não trocar para JWT assimétrico, a `mcp` recusa todo token. O sintoma é um `401` mesmo depois de autorizar. Está na CONEXOES §3.1.

---

## IA-3 — Ações pelo assistente

**Data:** 07/12/2026 · **Base auditada:** `fase-2a-ia-3-acoes`

### Veredito

O assistente não ganhou poder novo: toda ação passa pela RPC original do app, duas vezes.
- **Na proposta**, num ensaio desfeito.
- **Na confirmação**, de verdade, com a identidade e a sessão do momento.

Entre os dois passos, a pessoa vê um resumo gerado pelo servidor, e não pela IA. A proposta é dela, vale 10 minutos e é usada uma vez só. O limite de 20 ações por dia contém um assistente que entre em laço.

### Achados e decisões

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| IA3-1 | Alta (risco evitado no projeto) | Validar as propostas com uma cópia das regras das RPCs faria as duas versões divergirem com o tempo | Ensaio da própria RPC numa subtransação desfeita (código de erro interno `LM001`); o teste confirma que as recusas não deixam nada criado |
| IA3-2 | Média | A coordenação pode cancelar qualquer reunião no app; pelo assistente, isso permitiria cancelar a reunião de outra pessoa a partir de uma frase ambígua | Pelo assistente, só quem marcou cancela (ESPEC "Fora do escopo") |
| IA3-3 | Média (achado e corrigido) | As ferramentas de leitura da IA-2 não traziam o `id` dos itens, e a IA teria de adivinhar qual demanda ou reunião mudar | `id` em pendências, agenda e relatório de reuniões |
| IA3-4 | Baixa | Propostas vencidas ficariam `PENDENTE` para sempre | Cada nova proposta vence as antigas da pessoa; a confirmação confere o prazo de qualquer jeito |

### Riscos que ficam

1. **Confirmação pela própria IA.** O servidor não distingue se o "sim" veio da pessoa ou se a IA chamou `confirmar_acao` sozinha. Mitigações:
   - descrição da ferramenta, instruções do servidor e skill;
   - anotação `destructiveHint`, que faz os clientes pedirem aprovação;
   - limite de 20 por dia;
   - registro `created_via = 'ASSISTENTE'` e notificação para quem marcou.
2. **Resumo é texto.** O resumo usa o título digitado. Um título enganoso aparece igual no resumo e no app, sem ganho de permissão.
3. **Fuso.** O horário vem no fuso do laboratório. Quem está em outro fuso precisa conferir o resumo, que mostra o fuso por extenso.

---

## IA-3b e IA-4 — Confiança no consentimento e agenda Google

**Data:** 07/12/2026

### Veredito
- **IA-3b.** A confiança dada ao assistente nasce só de um ato em `aal2` numa sessão direta do app. Ela se prende a uma única sessão OAuth, criada nos 10 minutos seguintes, e vence em 30 dias.
- **IA-4.**
  - Os tokens do Google ficam cifrados e numa tabela sem grants.
  - A função `mcp` continua sem a chave de serviço.
  - O carteiro só manda para fora o que a reunião já mostra (título, pauta, horário, local, link) e os e-mails dos convidados, que o Google precisa para convidar.

### Achados e decisões
| # | Gravidade | Achado | Correção |
|---|---|---|---|
| IA3b-1 | Alta (achado no teste real) | O token OAuth chega `aal1`, e a coordenação não age pelo assistente | Registro do consentimento em `aal2` mais vínculo de uma sessão (decisão do responsável) |
| IA4-1 | Média (risco evitado no projeto) | O verificador PKCE no `state` ficaria visível na URL | `state` cifrado (AES-GCM), não só assinado |
| IA4-2 | Média (risco evitado no projeto) | Conectar sem o escopo da agenda, desmarcado pela pessoa, deixaria uma conexão inútil | O retorno recusa a conexão e revoga o token |
| IA4-3 | Baixa | Dois carteiros ao mesmo tempo poderiam pegar o mesmo item | Reserva de 5 minutos com `for update skip locked`; o id do evento no Google é o uuid da reunião (409 vira atualização) |

### Riscos que ficam
1. **Sessão do assistente "verificada".** Um atacante só com a senha precisaria concluir um fluxo OAuth do **mesmo** assistente dentro dos 10 minutos depois de você autorizar. Mitigações:
   - o registro serve a uma única sessão;
   - você revoga em Meu perfil;
   - cada consentimento fica no `audit_log` (`AI_CONSENT_AAL2`).
2. **App do Google não verificado.** Aparece o aviso do Google, e o limite é de 100 pessoas. Para o piloto, isso basta. O checklist da verificação está na `CONEXOES.md` §4.1.
3. **`CONEXOES_CHAVE`.** Quem tiver a chave e o banco lê os tokens. A chave fica só nos secrets do Supabase, e trocá-la obriga todos a reconectar.
4. **E-mails dos convidados vão ao Google**, porque o convite depende deles. Isso está na Privacidade §3.
