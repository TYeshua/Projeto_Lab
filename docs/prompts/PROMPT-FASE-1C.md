# PROMPT DE DESENVOLVIMENTO — FASE 1C · lab-manager
## Pronto para um piloto real: vários laboratórios, muitos bolsistas, todos os níveis

> Especificação oficial da Fase 1C. Antes de começar, leia:
> - `docs/auditoria/AUDITORIA-FASE-1B.md`;
> - `docs/relatorios/FASE-1B.md`.
>
> Tudo o que as fases anteriores definiram continua valendo. Este documento só **acrescenta** ou **substitui** o que diz explicitamente.

### O cenário que esta fase precisa aguentar

O piloto não será com 3 a 5 bolsistas de um laboratório só. O usuário vai testar em **vários laboratórios ao mesmo tempo**, com **muitos bolsistas** de **níveis diferentes** (iniciação científica, mestrado, doutorado e pós-doutorado) e **todos os papéis** (coordenação, vice, revisor, orientador designado, pesquisador).

Pessoas reais vão se cadastrar pelo celular, muitas vezes na mesma rede Wi-Fi da universidade. Use como referência de carga: **10 laboratórios, 150 bolsistas, 6 meses de relatórios semanais**.

Situações que precisam funcionar:
- uma pessoa coordena um laboratório e é bolsista de doutorado em outro;
- um pós-doc orienta graduandos;
- um coordenador tem 40 relatórios para revisar.

**"Funcional" aqui significa:** cada fluxo funciona de ponta a ponta na nuvem, com várias pessoas e vários laboratórios, sem depender de ajuda do desenvolvedor, e com testes que provam isso.

Não entram recursos da Fase 2 (diário, lembretes, "Preciso de ajuda", PWA, atalhos de teclado). O piloto existe para medir o núcleo antes deles.

---

## 0. Ponto de partida e regras desta fase

1. **Correções do auditor:** a branch `fase-1b` tem os commits `957971c` (correções da auditoria 1B) e `4472265` (documentos).
2. **CI antes de tudo:** rode o CI da `fase-1b`. Se o E2E quebrar por causa da auditoria, corrija num commit `fix:` separado e registre no relatório.
   - Ponto provável: o upload agora é recusado quando o prazo já tem relatório `SUBMITTED`.
   - **Não desfaça** nenhuma correção da auditoria para o teste passar.
3. **Branch:** com o CI verde, faça o merge do pull request `fase-1b` → `main` e crie `fase-1c` a partir de `main`.
4. **Três blocos, nesta ordem:** A, B e C. Ao fim de cada bloco:
   - faça push;
   - espere o CI verde;
   - anote o link da execução no relatório.

   Não comece um bloco com o anterior vermelho.
5. **Regras de segurança que continuam valendo:**
   - estado e permissões no banco (RLS, triggers, RPCs);
   - tabela nova com regra a proteger só recebe escrita por RPC `security definer` (achado A1 da auditoria);
   - nenhuma ação importante depende do Pyodide (a seção A7 conserta a última que dependia).
6. **Nuvem:** você **prepara** tudo (migrações, workflows, scripts, checklist), mas **não aplica nada** na nuvem. Quem aplica é o usuário, seguindo `docs/PILOTO.md`.
7. Migrações novas, tipos em `domain.ts`, commits pequenos e pull request `fase-1c` → `main` no final.

---

# BLOCO A — Vários laboratórios, níveis e papéis

### A1. Nível acadêmico em todo lugar

O banco já tem `profiles.academic_level` (`IC`, `MESTRADO`, `DOUTORADO`, `POSDOC`, `OUTRO`), mas nenhuma tela usa.

- **Rótulos na tela:** "Iniciação científica", "Mestrado", "Doutorado", "Pós-doutorado" e "Outro".
- **Cadastro:** campo **obrigatório** "Seu nível atual". Quem já tem conta sem nível vê, depois do login, um passo único pedindo o nível antes de seguir. Não pode pular.
- **Selo de nível** (texto curto, por exemplo "Mestrado") ao lado do nome em:
  - listas de membros;
  - fila de revisão;
  - "Planos que você acompanha";
  - orientações;
  - página de métricas.
- **Filtro por nível** na fila de revisão, na home da coordenação e nas métricas.
- **Mudança de nível:** a própria pessoa muda em "Meu perfil" (A5); a coordenação não muda o nível de ninguém.

### A2. Uma pessoa, vários laboratórios

Hoje `/lab` empilha todos os laboratórios numa página só.

- **Rotas:**
  - `/lab` vira um **seletor**: lista os laboratórios que a pessoa coordena ou vice-coordena, com o papel, e o botão "Criar outro laboratório";
  - os detalhes ficam em `/lab/:labId`;
  - os projetos, em `/lab/:labId/projetos/:id`.

  Redirecione as rotas antigas.
- **Home (`/`) agrupada por laboratório.** Para cada laboratório em que a pessoa tem qualquer papel, mostre só os blocos desse papel:
  - "Meus planos" (como pesquisadora);
  - "Relatório da vez";
  - "Planos que você acompanha" (como supervisora);
  - "Gerenciar laboratório" (como coordenação ou vice).

  Com um laboratório só, não mostre o agrupamento.
- **Cabeçalho:** mostra o laboratório em foco quando a página é de um laboratório.
- **Teste obrigatório:** uma pessoa que coordena o Lab B e é doutoranda no Lab A vê as duas coisas, sem misturar.

### A3. Convites para muita gente

- **Auto-aprovação:** coluna `invites.auto_approve boolean not null default false`. `create_invite` ganha o parâmetro `p_auto_approve boolean default false` (apague a assinatura antiga na mesma migração). Com auto-aprovação, `accept_invite` cria a participação já `ACTIVE`. Na tela, explique em uma linha: "Quem usar este link entra direto, sem esperar sua aprovação."
- **QR code do link do convite**, para cadastrar uma turma presencialmente. Use uma biblioteca pequena com versão fixa, gerando SVG no navegador, e carregue sob demanda. Inclua o botão "Baixar QR code" (PNG ou SVG).
- **Lista de convites do projeto:** usos e limite, validade, se auto-aprova, e o botão **Revogar**. Crie a RPC `revoke_invite(p_invite)` (só a coordenação ou o vice do projeto): ela marca o convite como vencido, sem apagar.
- **Pendentes:** botão "Aprovar todos os pendentes" (RPC `approve_pending_members(p_project)`, que devolve quantos foram aprovados), além de aprovar e recusar um por um.
- **Limite de usos:** `max_uses` aceita até 500.

### A4. Gestão de membros

Tudo pelas RPCs abaixo, só para a coordenação ou o vice do laboratório do projeto, com mensagens em português:

- **`set_member_role(p_membership, p_role)`:** troca entre `RESEARCHER` e `REVIEWER`.
- **`remove_member(p_membership)`:** muda o status para `REMOVED`.
  - Se a pessoa tem plano `APPROVED` ou `SUBMITTED` no projeto, a RPC devolve `{ok: false, planos_ativos: [...]}` e não remove.
  - A tela então oferece "Suspender o plano e remover" ou "Cancelar o plano e remover", usando `set_plan_status` com o motivo obrigatório.
  - As orientações em que a pessoa é orientadora ou orientanda são encerradas junto.
- **`reactivate_member(p_membership)`:** volta para `ACTIVE`.
- **Sem escrita direta:** retire a política de update direto em `memberships` que a tela usa hoje e passe a tela para essas RPCs.

### A5. "Meu perfil" (`/perfil`)

- Nome, nível acadêmico e link do Lattes. Valide que o link começa com `http://lattes.cnpq.br/` ou `https://lattes.cnpq.br/`.
- **Trocar senha** (Supabase Auth `updateUser`), com confirmação.
- **Meus vínculos:** cada laboratório e projeto com o papel, o status e quem me orienta.
- **Sair de um projeto:** RPC `leave_project(p_project)`. Recusada se a pessoa tem plano `APPROVED` ou `SUBMITTED` nele, com a mensagem "Peça à coordenação para encerrar seu plano antes de sair."
- **Pedir exclusão da conta:** envia uma mensagem do tipo `EXCLUSAO` pelo canal de opinião (B3) e mostra o que acontece a seguir. A exclusão em si é manual nesta fase; documente isso em `docs/PILOTO.md`.
- **Acesso:** link "Meu perfil" no menu do cabeçalho.

### A6. Orientação entre níveis

- **Aviso:** ao designar um orientador, se o nível dele não for maior que o do orientando (ordem: IC < Mestrado < Doutorado < Pós-doutorado; "Outro" não compara), mostre o aviso "O orientador tem nível igual ou menor que o orientando. Confirma?". **Não bloqueie**: a decisão é da coordenação.
- **Home do orientador:** bloco "Meus orientandos", com o nível, o plano e a situação do "Relatório da vez" de cada um.

### A7. Prazos calculados no servidor (homologar sem Pyodide)

Hoje `ApprovePanel` só homologa depois que o motor Python calcula os prazos. Se o Pyodide não carregar, ninguém homologa.

- **No banco:** crie `public.generate_plan_slots(p_start date, p_end date, p_frequency report_frequency, p_cut smallint)`, que devolve uma tabela `(period_start, period_end, due_date)` com **o mesmo algoritmo** de `engine/engine/prazos.py`, incluindo a fusão de períodos curtos.
- **`approve_plan`:** passa a **gerar os slots no servidor** e deixa de aceitar `p_slots`. Recrie a função sem esse parâmetro e apague a assinatura antiga. A partir daqui o servidor é a fonte da verdade e o cliente não manda prazos.
- **Prévia:** a tela continua usando o engine. Se o motor não estiver pronto em 5 s ou falhar, use a RPC `preview_plan_slots(p_plan, p_frequency, p_cut)` (mesma permissão de quem homologa).
- **Paridade Python × SQL:** um script gera 400 casos aleatórios com semente fixa (as 3 frequências, todos os dias de corte e vigências de 1 dia a 2 anos). Ele grava as saídas do Python num teste pgTAP gerado, como já é feito em `004_validation_parity`. Qualquer diferença falha o CI.

### A8. Listas que aguentam 150 bolsistas

- **Fila de revisão:**
  - filtros por projeto, nível, "só atrasados" e "só reenviados";
  - busca pelo nome;
  - paginação de 50 em 50;
  - contagem total no topo.
- **Home da coordenação e "Planos que você acompanha":** busca pelo nome, filtro por projeto e nível, e ordenação "mais atrasado primeiro".
- **Lista de membros do projeto:** busca e filtro por papel e nível.
- **Consultas:** todas passam a usar `range()` (ou uma RPC paginada) em vez de trazer tudo.

### A9. Fuso do laboratório

Datas de prazo são datas do calendário do laboratório, não de UTC.

- **Banco:**
  - `laboratories.timezone text not null default 'America/Belem'`, validado por trigger contra `pg_timezone_names` ("Fuso horário inválido."). Só a coordenação e o vice mudam o fuso;
  - função `public.plan_today(p_plan uuid) returns date`;
  - `submit_report` e `generate_plan_slots` (se usar "hoje") usam essa função no lugar de `current_date`.
- **Frontend:**
  - seletor de fuso em `/lab/:labId`, com os fusos do Brasil e o nome da cidade: Belém, São Paulo, Manaus, Cuiabá, Campo Grande, Porto Velho, Boa Vista, Rio Branco, Fortaleza, Recife, Maceió, Salvador, Araguaína, Santarém e Noronha;
  - `hojeIsoLocal` e `enviadoComAtraso` recebem o fuso e usam `Intl.DateTimeFormat`, e as telas passam o fuso do laboratório do plano.

### Testes do Bloco A

| ID | Teste |
|---|---|
| T-DB-1C-A1 | Nível: `profiles.academic_level` só é alterado pelo próprio usuário |
| T-DB-1C-A2 | Convite com auto-aprovação cria a participação `ACTIVE`; sem auto-aprovação, `PENDING`; convite revogado é recusado com a mensagem genérica; `approve_pending_members` aprova só o projeto certo; quem não é coordenação nem vice não usa nenhuma dessas RPCs |
| T-DB-1C-A3 | `remove_member` recusa quando há plano ativo e devolve a lista; remove quando não há, encerrando as orientações; `set_member_role` e `reactivate_member` funcionam; update direto em `memberships` é recusado |
| T-DB-1C-A4 | `leave_project`: recusa com plano ativo; sai sem plano ativo |
| T-DB-1C-A5 | Paridade de prazos: os 400 casos idênticos; `approve_plan` gera os slots no servidor; a assinatura antiga não existe mais |
| T-DB-1C-A6 | Fuso: valor inválido é recusado; só a coordenação e o vice mudam; `plan_today` muda com o fuso; um envio no dia do prazo às 22h de Belém é aceito como no prazo |
| T-DB-1C-A7 | **Isolamento entre 3 laboratórios:** cada papel de cada laboratório (coordenação, vice, revisor, orientador, pesquisador de cada nível) tenta ler e escrever planos, relatórios, imagens, convites e membros dos outros dois, e é recusado em todos os casos. Monte isso com uma tabela de casos, não com testes soltos |
| T-ENG-1C-A1 | A fixture de paridade é gerada com semente fixa e é reproduzível |
| T-FE-1C-A1 (Vitest) | O aviso de nível na orientação aparece só nos casos certos |
| T-FE-1C-A2 (Vitest) | A home agrupa por laboratório e mostra os blocos certos por papel (pessoa que coordena o B e é doutoranda no A) |
| T-FE-1C-A3 (Playwright) | **Dois laboratórios, todos os papéis.** O coordenador do Lab A cria um convite com auto-aprovação e o QR code; 3 pessoas (IC, mestrado e pós-doc) se cadastram pelo link e entram direto; o coordenador designa o pós-doc como orientador da IC; a IC faz plano e o coordenador homologa **com o Pyodide bloqueado** (rota de `cdn.jsdelivr.net` abortada), usando a prévia por RPC; a IC envia relatório; o pós-doc vê a IC em "Meus orientandos" e revisa; o mestrando **não** vê o relatório da IC. Um coordenador do Lab B, que também é doutorando no Lab A, vê os dois contextos na home e não acessa nada do Lab A como coordenação |
| T-FE-1C-A4 (Playwright, 360×740) | Cadastro com nível, "Meu perfil" e troca de senha no celular, sem rolagem horizontal |

---

# BLOCO B — Medir o piloto e ouvir as pessoas

### B1. Medições

- **Tempo de preenchimento:**
  - coluna `periodic_reports.compose_seconds integer null` (check de 1 a 7200);
  - `submit_report` ganha `p_compose_seconds integer default null` (apague a assinatura antiga). Valor fora da faixa vira nulo e não impede o envio; o reenvio não altera;
  - no formulário, conte o **tempo ativo** do momento em que ele abre até o clique em Enviar, pausando com a aba escondida (`visibilitychange`). Guarde os segundos acumulados no rascunho local e limite em 7200.
- **Onde o cadastro do plano para:**
  - coluna `work_plans.editor_last_tab smallint null` (check de 1 a 6);
  - o dono atualiza junto com o autosave, nos status em que já pode editar;
  - a coluna fica fora do snapshot e da validação;
  - `PlanEditorPage` grava a aba quando o usuário troca de aba.

### B2. Métricas do piloto

O banco entrega os fatos filtrados por permissão e o engine calcula, como os dashboards da Fase 3 vão fazer.

**RPC `pilot_facts(p_lab uuid, p_from date, p_to date, p_project uuid default null, p_level academic_level default null) returns jsonb`**

- **Quem chama:** só a coordenação ou o vice (`is_lab_coordinator`).
- **O que devolve:** `fuso`, `hoje`, `agora`, a lista `prazos` e a lista `planos`.
  - Cada item de `prazos` traz: pesquisador, nível, projeto, plano, slot, vencimento, status, `enviado_em`, `enviado_data_local`, `primeira_revisao_em` e `tempo_preenchimento_s`.
  - `prazos` cobre os slots de planos `APPROVED`, `SUSPENDED` ou `COMPLETED` com vencimento no período.
  - `planos` traz os planos criados no período, com `status`, `ultima_aba`, `criado_em` e `atualizado_em`.
- **Datas locais:** convertidas para o fuso do laboratório.

**Engine: `engine/engine/piloto.py`, função `metricas_piloto(fatos)`**, exposta em `api.py` e na whitelist do Worker:

| Métrica | Definição exata | Meta |
|---|---|---|
| Entregues no prazo | **Esperados** = prazos com vencimento < hoje, mais os que já têm relatório. **No prazo** = esperados com `enviado_data_local <= vencimento`. `SCOPE_ALERT` conta como entregue | ≥ 85% |
| Tempo de preenchimento | Mediana e percentil 75 (nearest-rank) de `tempo_preenchimento_s`, ignorando nulos, mais o `n` | mediana ≤ 180 s |
| Tempo de revisão | Mediana de `primeira_revisao_em − enviado_em` em horas. Conte também os `SUBMITTED` sem revisão há mais de 72 h | mediana ≤ 72 h |
| Desistência no cadastro | Para cada aba: planos em `DRAFT` parados nela (sem atualização há 7 dias ou mais) ÷ planos criados no período | nenhuma aba > 20% |

- **Saída:** cada métrica traz `valor`, `meta`, `atingiu` (`true`, `false` ou `null` quando faltam dados) e `n`.
- **Agrupamentos:** `por_pesquisador` e `por_nivel`.
- **Mediana:** com número par de valores, a média dos dois do meio.
- **Sem dados:** devolva `null`, sem dividir por zero.

**Página `/lab/:labId/piloto`:**
- **Filtros:** período (padrão: últimas 4 semanas), projeto e nível.
- **Cartões:** um para cada uma das 4 métricas, com valor, meta e situação em símbolo e texto: "✓ Meta atingida", "▲ Abaixo da meta" ou "— Poucos dados".
- **Tabelas:** uma por nível e uma por pesquisador, com os botões "Copiar tabela" e "Baixar CSV". O CSV usa UTF-8 com BOM e `;` como separador, para abrir certo no Excel em português.
- **Carregamento:** enquanto o motor carrega, mostre um esqueleto. Se ele falhar, mostre os fatos brutos e "Não foi possível calcular as métricas agora."
- **Acesso:** link em `/lab/:labId`.

### B3. Opinião, erros e pedidos de exclusão

- **Tabela `app_feedback`:**
  - colunas: `id`, `user_id`, `lab_id` (nulo se a pessoa não tem laboratório), `kind` (`OPINIAO`, `PROBLEMA` ou `EXCLUSAO`), `page` (rota sem a query), `message` (de 1 a 2.000 caracteres) e `created_at`;
  - gravação só pela RPC `send_feedback(p_kind, p_page, p_message, p_lab default null)`, com limite de 20 por hora por usuário;
  - quando a pessoa está numa página de laboratório, o frontend envia o `p_lab`; sem ele, use o laboratório da participação ativa mais recente;
  - leitura: o autor, a coordenação e o vice daquele laboratório, e os administradores da plataforma (B5).
- **Botão "Dar opinião"** no cabeçalho. Abre um diálogo acessível (Esc, foco preso e devolvido) com dois tipos ("Sugestão ou opinião" e "Algo não funcionou") e mostra "Obrigado! Sua mensagem foi enviada." depois do envio.
- **Registro automático de erros:**
  - tabela `client_errors` (`user_id`, `page`, `message` até 500 caracteres, `app_version`, `user_agent` até 300, `created_at`), gravada só pela RPC `log_client_error`, com limite de 30 por hora por usuário;
  - o frontend envia os erros do `ErrorBoundary`, os erros não tratados (`window.onerror` e `unhandledrejection`) e as falhas de RPC que não forem de validação (mensagens em português vindas do banco não contam);
  - nunca envie conteúdo de formulário, tokens ou URLs com query;
  - leitura: só os administradores da plataforma.
- **`ErrorBoundary`** em volta das rotas. Mostra "Algo deu errado nesta tela." com os botões **Recarregar** e **Contar o que aconteceu**; o segundo abre o diálogo de opinião com o tipo `PROBLEMA` e a mensagem do erro já no texto.
- **Guarda dos dados:** o robô (C2) apaga `client_errors` com mais de 90 dias.

### B4. Termo de uso e privacidade

- **Páginas públicas** `/termos` e `/privacidade`, versão `2026-12`, em linguagem simples. Elas explicam:
  - os dados guardados: nome, e-mail, nível, plano, relatórios e imagens;
  - quem vê cada dado, por papel;
  - onde ficam (Supabase);
  - que o mantenedor do app lê as opiniões e os registros de erro para corrigir problemas;
  - o tempo de guarda: até 5 anos depois do fim da bolsa, **valor provisório para confirmar com a coordenação**;
  - como pedir a exclusão.
- **Aviso no topo:** "Modelo inicial, a ser revisado pela coordenação do laboratório." Nada que pareça parecer jurídico.
- **Banco:** colunas `profiles.terms_version` e `terms_accepted_at`; `public.current_terms_version()`; e a RPC `accept_terms(p_version)`, que aceita só a versão vigente.
- **Cadastro:** a caixa de aceite é obrigatória, com links em nova aba. O aceite é gravado no primeiro login.
- **Bloqueio:** sem aceite da versão vigente, uma tela bloqueia o app até a pessoa aceitar. "Sair" continua disponível.

### B5. Painel da plataforma (`/admin`)

O usuário precisa acompanhar o piloto inteiro sem entrar em cada laboratório e **sem ler** o conteúdo dos relatórios.

- **Quem é administrador:** tabela `platform_admins(user_id primary key)`, sem nenhuma escrita pelo cliente; o usuário se inclui por SQL, como ensina `docs/PILOTO.md`. Função `public.is_platform_admin()`.
- **RPC `platform_overview()`**, só para administradores, devolvendo **números agregados**:
  - por laboratório: nome, fuso, número de membros ativos por nível e papel, planos por status, prazos vencidos nas últimas 4 semanas e entregues no prazo, relatórios aguardando revisão há mais de 72 h, MB no bucket;
  - totais: usuários, laboratórios, tamanho do banco (`pg_database_size`) e do bucket (soma de `metadata->>'size'` em `storage.objects`), com o percentual dos limites gratuitos (500 MB e 1 GB, guardados em constantes fáceis de mudar);
  - último batimento do robô.
- **RPCs `platform_feedback(p_limit, p_offset)` e `platform_errors(p_limit, p_offset)`**, também só para administradores.
- **Página `/admin`:**
  - cartões com o uso do banco e do bucket em relação ao limite: "● Normal" abaixo de 70%, "▲ Atenção" de 70% a 90%, "■ Crítico" acima de 90%;
  - tabela de laboratórios;
  - as listas de opiniões e de erros, com paginação.
  - Quem não é administrador cai em "/" sem ver nada.

### Testes do Bloco B

| ID | Teste |
|---|---|
| T-DB-1C-B1 | `compose_seconds`: gravado; valor fora da faixa vira nulo; o reenvio não altera; a assinatura antiga não existe mais. `editor_last_tab`: o dono grava; quem não é dono não grava; fora do snapshot |
| T-DB-1C-B2 | `pilot_facts`: coordenação e vice recebem; revisor, orientador, pesquisador, administrador da plataforma (sem papel no laboratório) e estranhos são recusados; os filtros por projeto e nível funcionam; o envio às 01:30 UTC aparece no dia anterior em Belém |
| T-DB-1C-B3 | `send_feedback` e `log_client_error`: os limites por hora funcionam; insert direto é recusado; a coordenação de outro laboratório não lê; só o administrador lê os erros |
| T-DB-1C-B4 | `accept_terms`: a versão vigente é aceita; outra versão é recusada |
| T-DB-1C-B5 | `platform_overview` e afins: só o administrador acessa; a saída não contém nenhum texto de relatório, plano ou comentário (confira as chaves do JSON); `platform_admins` não aceita escrita pelo cliente |
| T-ENG-1C-B1 a B5 | No prazo (no dia do vencimento conta, no dia seguinte não, `SCOPE_ALERT` conta, prazo futuro sem relatório fica fora); medianas par e ímpar, percentil 75, nulos e lista vazia; tempo de revisão e pendentes acima de 72 h; desistência com 6 e com 7 dias; `por_nivel`; entrada malformada recusada em português |
| T-FE-1C-B1 (Vitest) | O cronômetro pausa e retoma, soma o rascunho e respeita o limite (timers falsos) |
| T-FE-1C-B2 (Vitest) | O diálogo de opinião e o `ErrorBoundary` funcionam; `log_client_error` não recebe conteúdo de formulário nem query string |
| T-FE-1C-B3 (Vitest) | O CSV tem BOM, `;` e acentos corretos |
| T-FE-1C-B4 (Playwright) | Usuário sem aceite fica preso na tela de termos até aceitar |
| T-FE-1C-B5 (Playwright) | A coordenação vê `/lab/:id/piloto` com dados reais do fluxo T-FE-1C-A3 e filtra por nível; um pesquisador recebe "sem permissão"; o administrador abre `/admin`; um não administrador é redirecionado |
| T-FE-1C-B6 (Playwright + axe) | Nenhuma violação `serious` ou `critical` em `/termos`, `/privacidade`, na tela de aceite, em `/perfil`, `/lab`, `/lab/:id/piloto`, `/admin`, no diálogo de opinião e na tela de erro |

---

# BLOCO C — Operar com segurança e dentro do plano gratuito

### C1. Imagens menores e bundle menor

**Imagens.** Com 150 bolsistas mandando 3 fotos por semana, o limite de 1 GB do plano gratuito acaba em poucos meses com imagens de 300 KB.
- Mude a compressão para: lado maior **1280 px**, WebP com qualidade **0,75** e meta de **≤ 150 KB**.
- Se a primeira tentativa passar de 150 KB, refaça uma vez com 0,6.
- Atualize T-FE-1B-03 e o README.

**Bundle:**
- carregue `browser-image-compression` sob demanda, dentro de `compressReportImage`;
- meta do chunk principal: **≤ 200 kB gzip**;
- registre antes e depois com a saída do `vite build`. Se não chegar à meta, liste os maiores módulos e proponha o próximo corte.

### C2. Robô das imagens e do uso

Crie `scripts/storage_robo.py` (biblioteca padrão; `urllib`; `psql` por `subprocess`) com quatro comandos:

- **`backup-incremental --desde AAAA-MM-DD`:** baixa os objetos do bucket `evidencias` criados desde a data e grava `manifesto.json` (nome, tamanho e data).
- **`backup-completo --saida PASTA`:** baixa tudo. É para o usuário rodar **no próprio computador**, uma vez por mês, como `docs/PILOTO.md` vai explicar. As imagens completas não cabem nos 500 MB de armazenamento de artefatos do GitHub gratuito.
- **`limpar-orfas`:** lista os objetos com mais de 7 dias que nenhum `report_evidences.storage_path` cita. Só apaga com `--apagar`, no máximo 200 por execução, sempre pela API de Storage, imprimindo o que apagou. Também apaga `client_errors` com mais de 90 dias.
- **`uso`:** imprime o tamanho do banco e do bucket. Termina com código de saída 1 quando um dos dois passar de **70%** do limite gratuito. O GitHub manda e-mail quando o workflow falha.

**Funções puras testadas com pytest** (`scripts/tests/`, incluídas no CI): seleção de órfãs, montagem do manifesto e cálculo do percentual de uso.

**Mudanças no `robo-diario.yml`:**
- **Backup semanal:** junto com o dump do banco, roda o incremental dos últimos 8 dias e coloca tudo no mesmo `tar` criptografado (`imagens/`), com retenção de **35 dias**.
- **Job `limpeza`:** semanal, com `needs: backup`, roda `limpar-orfas --apagar`.
- **Job `uso`:** diário, depois do keep-alive.
- **CLI do Supabase:** versão fixa, a mesma do `ci.yml`.
- **Secrets novos:** `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, documentados no README. A chave de serviço fica **só** nos secrets do GitHub.

### C3. Desempenho com 150 bolsistas

- **Gerador de carga:** `scripts/carga/gerar_carga.sql` cria, no banco **local** (nunca na nuvem):
  - 10 laboratórios, 3 projetos por laboratório, 150 bolsistas de todos os níveis, revisores e orientadores;
  - planos homologados com 26 prazos semanais, relatórios com atividades, evidências (só as linhas, sem arquivo) e revisões nas proporções reais (80% validados, 10% com ajuste, 10% aguardando).
- **Teste de desempenho:** `supabase/tests/perf/001_carga.test.sql`, rodado num job separado do CI depois de gerar a carga. Use `performs_ok` do pgTAP com o papel `authenticated` e o JWT de uma coordenação com 40 bolsistas. Limite: **≤ 150 ms** cada (mediana de 5 execuções):
  - a fila de revisão (primeira página com filtros);
  - `my_report_slots`;
  - `supervised_plan_ids`;
  - a lista "Planos que você acompanha";
  - `pilot_facts` de 4 semanas;
  - `platform_overview`;
  - `activity_progress` de um plano.
- **Índices:** crie os que faltarem para esses caminhos e justifique cada um no relatório com o `EXPLAIN` de antes e depois.
- **Funções de permissão** usadas em RLS (`can_view_plan`, `can_supervise_plan`): confira que são `stable` e que as políticas usam `(select auth.uid())`.

### C4. Cabeçalhos e CSP

No `frontend/vercel.json`, mantenha o rewrite e acrescente:
- `X-Content-Type-Options: nosniff`;
- `Referrer-Policy: strict-origin-when-cross-origin`;
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()`;
- uma CSP que permita:
  - o próprio site;
  - `https://cdn.jsdelivr.net`, com `'wasm-unsafe-eval'` para o Pyodide;
  - os domínios `*.supabase.co`, em `connect-src` (incluindo `wss:`) e `img-src`;
  - `blob:` e `data:` em `img-src`;
  - `worker-src 'self' blob:`.

O servidor de prévia do E2E usa os mesmos cabeçalhos (T-FE-1C-C2).

### C5. Dois ambientes e aplicação de migrações pelo GitHub

O plano gratuito permite 2 projetos ativos no Supabase. Use um para **homologação** (testes do usuário e do agente) e outro para **produção** (os bolsistas). Nenhum teste toca a produção.

- **Workflow `.github/workflows/aplicar-migracoes.yml`:**
  - só com `workflow_dispatch`, com as entradas `ambiente` (`homologacao` ou `producao`) e `confirmacao`; só roda se a confirmação for exatamente `APLICAR`;
  - usa os secrets `HOMOLOG_DB_URL` ou `PROD_DB_URL`;
  - roda `supabase db push --db-url` e depois lista as migrações aplicadas;
  - em `producao`, só roda se a mesma versão de `main` já tiver sido aplicada em `homologacao` (guarde a marca num artefato ou numa tabela `public.deploy_log` gravada pelo próprio workflow).
- **Vercel:** os previews usam as variáveis de homologação; a produção usa as de produção.

### C6. `docs/PILOTO.md` — o roteiro do usuário

Checklist numerado, em linguagem simples, para seguir na ordem:

1. **Criar os dois projetos no Supabase** e configurar os secrets do GitHub e as variáveis da Vercel de cada ambiente.
2. **Aplicar as migrações** pelo workflow: primeiro homologação, depois produção. Rodar `scripts/sql/limpar_seed_nuvem.sql` se algum ambiente recebeu o seed.
3. **Auth:** Site URL e redirects (`/entrar` e `/nova-senha`) de cada ambiente.
4. **E-mail próprio (obrigatório).** Sem servidor de e-mail próprio, o Supabase só entrega e-mails para os membros da equipe do projeto, e os bolsistas não recebem a confirmação de cadastro nem a recuperação de senha. Explique o passo a passo com Brevo (gratuito, remetente verificado) e com Resend (se houver domínio próprio), e mostre como testar o envio.
5. **Limites de taxa** em Authentication → Rate Limits:
   - aumente o limite de e-mails por hora para o volume do piloto;
   - revise os limites de cadastro e login por IP. Um cadastro em turma, com todos na mesma rede Wi-Fi, sai do mesmo IP e pode ser bloqueado. Sugira valores e diga onde conferir os atuais.
6. **Modelos de e-mail em português**, com o texto pronto para colar (confirmação, recuperação de senha e troca de e-mail).
7. **Virar administrador da plataforma** (um `insert` em `platform_admins` com o próprio id, mostrando onde achar o id).
8. **Teste de fumaça em homologação:** 2 laboratórios, todos os papéis e níveis, convite com QR code, plano, homologação, relatório com foto, revisão, métricas e `/admin`.
9. **Roteiro de implantação por laboratório:**
   - o coordenador cria o laboratório e os projetos;
   - gera o convite com auto-aprovação e o QR code;
   - faz uma sessão de 20 minutos com a turma (cadastro, nível e primeiro plano);
   - designa orientadores e revisores;
   - homologa os planos.
10. **Rotina semanal do usuário:** olhar `/admin`, as opiniões e os erros; conferir se o robô passou.
11. **Rotina mensal:** backup completo das imagens no computador (o comando exato) e onde guardar o arquivo.
12. **Limites do plano gratuito** em números (banco, bucket, artefatos do GitHub e e-mails) e o que fazer quando `/admin` mostrar "▲ Atenção".
13. **Pedidos de exclusão de conta:** como atender pelo painel do Supabase.
14. **Teste de uso:** observar 3 a 5 pessoas usando o app sem ajudar e anotar onde travam, como diz o planejamento.

### Testes do Bloco C

| ID | Teste |
|---|---|
| T-SCR-1C-C1 | Seleção de órfãs: objeto citado nunca entra; 6 dias não entra; 8 dias entra; limite de 200 respeitado. Manifesto correto. Percentual de uso e código de saída corretos em 69%, 70% e 71% |
| T-DB-1C-C1 | Os testes de desempenho com a carga gerada passam dentro do limite |
| T-FE-1C-C1 (Vitest) | A compressão usa 1280 px, qualidade 0,75 e refaz com 0,6 quando passa de 150 KB |
| T-FE-1C-C2 (Playwright) | Nenhum erro de CSP no console em `/`, `/diagnostico` (com o Pyodide carregando), no formulário do relatório com upload e em `/admin` |
| T-FE-1C-C3 | Regressão: todos os testes das Fases 0, 1A e 1B e da auditoria continuam passando |

---

## Relatório

Crie `docs/relatorios/FASE-1C.md` no mesmo formato das fases anteriores. Inclua:
- "Pendências herdadas", com o resultado do CI da `fase-1b` depois da auditoria;
- o link do CI de **cada bloco**;
- o bundle e o tamanho médio das imagens, antes e depois;
- a tabela de desempenho (consulta, mediana em ms, limite, índice criado);
- a seção **"Pronto para o piloto?"**, com a lista curta do que falta o usuário fazer, apontando para `docs/PILOTO.md`.

- [ ] F1C-01 · Níveis acadêmicos no cadastro, no perfil, nos selos e nos filtros.
- [ ] F1C-02 · Vários laboratórios por pessoa: rotas, home agrupada e seletor.
- [ ] F1C-03 · Convites em escala (auto-aprovação, QR code, revogar, aprovar todos) e gestão de membros por RPC.
- [ ] F1C-04 · "Meu perfil", sair do projeto, pedido de exclusão e aviso de nível na orientação.
- [ ] F1C-05 · Prazos gerados no servidor com 400 casos de paridade; homologação funciona com o Pyodide bloqueado.
- [ ] F1C-06 · Listas paginadas e filtradas; fuso do laboratório.
- [ ] F1C-07 · Medições, `pilot_facts`, `metricas_piloto` e página do piloto com CSV.
- [ ] F1C-08 · Opinião, registro de erros, `ErrorBoundary`, termos e aceite.
- [ ] F1C-09 · Painel `/admin` sem acesso a conteúdo de relatórios.
- [ ] F1C-10 · Imagens ≤ 150 KB; chunk principal ≤ 200 kB gzip (ou justificativa com números).
- [ ] F1C-11 · `storage_robo.py` testado; robô com backup incremental, limpeza e alerta de uso.
- [ ] F1C-12 · Carga de 150 bolsistas com todas as consultas ≤ 150 ms.
- [ ] F1C-13 · CSP validada; workflow de migrações com dois ambientes; `docs/PILOTO.md` completo.
- [ ] F1C-14 · CI do pull request `fase-1c` verde em todos os jobs, com o link.
- [ ] F1C-15 · Nenhum segredo versionado; nada aplicado na nuvem; relatório com as saídas reais.

Não gere `.zip`: o auditor lê a pasta do projeto direto.
