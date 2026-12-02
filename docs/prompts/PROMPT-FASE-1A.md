# PROMPT DE DESENVOLVIMENTO — FASE 1A · lab-manager
## Contas, laboratório, convites e Plano de Trabalho

> Especificação oficial da Fase 1A. Leia antes `docs/auditoria/AUDITORIA-FASE-0.md`.
> Tudo o que a Fase 0 definiu (arquitetura, regras de trabalho, padrões de qualidade) continua valendo. Este documento só **acrescenta** ou **substitui** o que diz explicitamente.

---

## 0. Regras desta fase (além das da Fase 0)

1. **Branch `fase-1a`**, criada a partir de `main`. Ao terminar, abra um pull request para `main` e informe no relatório o resultado do CI (verde ou vermelho) com o link.
2. **Docker é obrigatório.** Todo o desenvolvimento e os testes de banco e E2E rodam contra o Supabase **local** (`supabase start`). Sem Docker, **pare** e relate. Não use o projeto na nuvem como substituto.
3. **Proibido na nuvem, sem autorização explícita do usuário no chat:** `supabase db reset --remote`, `execute_sql` ou `apply_migration` que alterem estrutura, e qualquer comando que apague dados. Migrações vão para a nuvem só com `supabase db push`, depois de todos os testes locais passarem.
4. **O seed nunca vai para a nuvem.**
5. **Tipos gerados:** depois de cada migração, rode `supabase gen types typescript --local > frontend/src/types/database.ts`. O frontend usa esses tipos.
6. **Primeiro as correções da auditoria (seção 2), depois as funcionalidades.** Cada correção tem um commit próprio.

---

## 1. Escopo

### 1.1 Entregar

1. Correções C1 a C8 da auditoria (seção 2).
2. Máquina de estados do plano e as RPCs do banco (seção 3).
3. Módulo `engine/validacao.py` e novas funções da API (seção 4).
4. Frontend (seção 5):
   - autenticação;
   - onboarding;
   - área do coordenador (laboratório, projetos, convites e membros);
   - fluxo de convite;
   - editor do plano em 6 abas com salvamento automático;
   - envio do plano;
   - revisão do plano, com comentários presos aos campos, e homologação com geração dos prazos de relatório;
   - telas iniciais simples para cada papel.
5. Testes (seção 6) e relatório (seção 7).

### 1.2 Fora do escopo (próximas fases)

Envio de relatórios periódicos, imagens e Storage, fila de revisão de relatórios, diário da semana, dashboards de verdade, notificações, PWA, exportação e aditivos de plano (`plan_amendments`).

---

## 2. Correções da auditoria (fazer primeiro)

Crie migrações **novas**. Não edite as migrações já aplicadas.

| ID | Correção | Teste pgTAP obrigatório |
|---|---|---|
| C1 | Em `enforce_periodic_report_update_rules`, troque a checagem da variável `lab_manager.review_trigger` por `if pg_catalog.pg_trigger_depth() < 2 then raise ...`. Remova os `set_config` de `sync_report_status_from_review`. | Como pesquisador, `select set_config('lab_manager.review_trigger','1',true)` seguido de `update periodic_reports set status='VALIDATED'` **falha**. A revisão continua mudando o status (T-DB-10 passa). |
| C2 | `revoke truncate, references, trigger on all tables in schema public from anon, authenticated;` e o mesmo via `alter default privileges ... in schema public`, para tabelas futuras. Trigger `BEFORE TRUNCATE` (por comando) em `plan_versions` e `audit_log`, gerando exceção. | `has_table_privilege` é falso para `TRUNCATE` em toda tabela de `public`, para `anon` e para `authenticated`. `truncate plan_versions` falha até como `postgres`. |
| C3 | Em `report_reviews_insert`, acrescente `and pr.researcher_id <> (select auth.uid())`. | O coordenador que também é pesquisador **não** revisa o próprio relatório. |
| C4 | Seed só local: senha dos usuários gerada no próprio SQL com `extensions.crypt('lab-local-123', extensions.gen_salt('bf'))`, documentada no README como **apenas local**. Corrija o plano de A2 (`MONTHLY`) com `due_day_of_month = 10`. Crie `scripts/sql/limpar_seed_nuvem.sql`, que apaga **somente** os UUIDs fixos do seed (usuários `0000…0001` a `0000…0006`, labs, projetos, memberships e planos), mas **não execute**: o usuário revisa e roda. | O seed aplica sem erro no `db reset` local. |
| C5 | `registrar_heartbeat` com `set search_path = ''` (os nomes já são qualificados). | T-DB-12 continua passando. |
| C6 | Restrição em `work_plans`: se `status in ('APPROVED','COMPLETED','SUSPENDED')`, então `report_frequency is not null` e o campo de corte correspondente também (`due_weekday` para WEEKLY e BIWEEKLY; `due_day_of_month` para MONTHLY). | Um plano aprovado sem frequência é rejeitado. |
| C7 | `periodic_reports_insert` passa a exigir plano com `status = 'APPROVED'`. Trigger em `report_activities`: o `activity_id`, quando informado, precisa pertencer ao mesmo plano do relatório. | Relatório em plano `DRAFT` falha. Atividade de outro plano falha. |
| C8 | Máquina de estados do plano (seção 3.1): troca de `status` **somente por RPC**. | Ver T-DB-1A-01 a 03. Atualize o T-DB-07 antigo: a troca direta de status pelo coordenador agora **falha**. |

---

## 3. Banco de dados

### 3.1 Máquina de estados do plano (substitui as regras de status da Fase 0)

| De | Para | Quem | Por qual RPC |
|---|---|---|---|
| `DRAFT` ou `NEEDS_REVISION` | `SUBMITTED` | pesquisador dono | `submit_plan` |
| `SUBMITTED` | `NEEDS_REVISION` | coordenador do projeto | `request_plan_revision` |
| `SUBMITTED` | `APPROVED` | coordenador do projeto | `approve_plan` |
| `APPROVED` | `SUSPENDED`, `CANCELLED` ou `COMPLETED` | coordenador do projeto | `set_plan_status` |
| `SUSPENDED` | `APPROVED` ou `CANCELLED` | coordenador do projeto | `set_plan_status` |

Implementação:

- **Trigger:** no `enforce_work_plan_update_rules`, qualquer mudança de `status` feita com `current_user in ('authenticated','anon')` gera exceção (`O status do plano só muda pelas ações do sistema.`). As RPCs são `security definer` e rodam como o dono da função, por isso passam.
- **Política de UPDATE:** `work_plans_update` fica só para o dono editar o conteúdo (`can_edit_plan_content`). O coordenador perde o UPDATE direto.
- **Validação nas RPCs:** cada RPC confere quem chama e se a transição existe na tabela acima. Se não existir, gera exceção com mensagem em português.

### 3.2 Nova tabela `field_comments`

Colunas:
- `id`, `plan_id` (fk com `on delete cascade`)
- `tab smallint` (1 a 6)
- `field text` (nulo = comentário geral da aba)
- `author_id` (fk para `profiles`)
- `body text not null`
- `resolved boolean default false`, `resolved_by`, `resolved_at`
- `created_at`

RLS:
- **SELECT:** `can_view_plan(plan_id)`.
- **INSERT:** coordenador do projeto ou REVIEWER ACTIVE, com `author_id = auth.uid()`, somente quando o plano está em `SUBMITTED` ou `NEEDS_REVISION`.
- **UPDATE:** só as colunas `resolved`, `resolved_by` e `resolved_at` (garanta com trigger), pelo dono do plano ou pelo autor.
- **DELETE:** ninguém.

Inclua essa tabela na auditoria (`audit_log`).

### 3.3 RPCs

Todas com `security definer`, `set search_path = ''`, nomes qualificados, `execute` só para `authenticated` e mensagens de erro em português. Valide **quem chama** no começo de cada uma.

| RPC | Regras |
|---|---|
| `create_invite(p_project uuid, p_role member_role, p_days_valid int, p_max_uses int) returns invites` | Só o coordenador do projeto. `p_days_valid` de 1 a 90 e `p_max_uses` de 1 a 100. Código de 12 caracteres gerado no servidor com `extensions.gen_random_bytes`, usando só o alfabeto sem ambiguidade da Fase 0. |
| `accept_invite(p_code text) returns jsonb` | Bloqueia a linha do convite (`for update`). Para código inexistente, expirado ou esgotado, a mensagem é **genérica**: `Convite inválido ou expirado.` Se o usuário já é membro, devolve o status atual **sem** gastar um uso. Senão, cria a membership `PENDING` com o papel do convite e soma 1 em `uses`. Devolve `{project_id, project_title, lab_name, status}`. |
| `submit_plan(p_plan uuid) returns jsonb` | Só o dono, com status `DRAFT` ou `NEEDS_REVISION`. Roda as **mesmas regras de erro** de `validacao.py` (seção 4) em SQL. Com erros, devolve `{ok:false, erros:[{aba, campo, mensagem}]}` e **não** muda nada. Sem erros, muda para `SUBMITTED` e devolve `{ok:true}`. |
| `request_plan_revision(p_plan uuid, p_comment text) returns void` | Só o coordenador, com plano `SUBMITTED`. `p_comment` obrigatório (até 2.000 caracteres): vira um `field_comments` geral na aba 1. Status vai para `NEEDS_REVISION`. |
| `approve_plan(p_plan uuid, p_frequency report_frequency, p_due_weekday smallint, p_due_day smallint, p_require_image boolean, p_slots jsonb) returns jsonb` | Só o coordenador, com plano `SUBMITTED`, `start_date` e `end_date` preenchidos e o campo de corte coerente com a frequência. Valida `p_slots` (calculado pelo engine no navegador do coordenador): é uma lista não vazia, em ordem, com o primeiro `period_start = start_date`, o último `period_end = end_date`, sem buracos nem sobreposição (`start` seguinte = `end` anterior + 1) e com `due_date` dentro de cada período. Numa única transação: grava frequência e corte; insere `plan_versions` com `version_number = max + 1` e `snapshot = build_plan_snapshot(p_plan)`; insere os `report_slots`; muda para `APPROVED`. Devolve `{version_number, slots}`. |
| `set_plan_status(p_plan uuid, p_status plan_status, p_reason text) returns void` | Só o coordenador e só as transições da tabela 3.1. `p_reason` obrigatório; grave-o no `audit_log` (por exemplo, em `new_data`). |
| `build_plan_snapshot(p_plan uuid) returns jsonb` | Função interna (sem `execute` para clientes). Devolve o plano com objetivos, etapas, atividades e referências, em ordem de `position`. |
| `duplicate_plan(p_source uuid, p_target_project uuid) returns uuid` | Só o dono do plano de origem, com membership RESEARCHER ACTIVE no projeto de destino. Copia o conteúdo e os filhos com novos UUIDs, mantendo os vínculos internos (etapa → objetivo, atividade → etapa). O novo plano nasce em `DRAFT`, sem versões, prazos, frequência nem datas. Devolve o id novo. |

A criação de laboratório, de projetos e de planos (INSERT) e a aprovação ou remoção de membros (UPDATE de `memberships.status`) continuam diretas, pelas políticas RLS da Fase 0.

---

## 4. Engine: `validacao.py` e API

```python
def validar_plano(plano: dict[str, object]) -> dict[str, object]: ...
```

A entrada segue o formato do `build_plan_snapshot`: campos do plano, mais `objectives`, `steps`, `activities` e `references`. A saída é:

```text
{"erros": [{"aba": int, "campo": str, "mensagem": str}],
 "avisos": [mesmo formato],
 "total_meses": int | None,
 "completude": float}
```

**Erros (impedem o envio; replicados em `submit_plan`):**

| Aba | Regra |
|---|---|
| 1 | `start_date` e `end_date` obrigatórios; `end_date > start_date`; total de meses ≤ 48 |
| 2 | `title` com pelo menos 10 caracteres (sem espaços nas pontas); `summary` obrigatório |
| 3 | `general_objective` obrigatório; ao menos 1 `SPECIFIC_OBJECTIVE`; ao menos 1 `EXPECTED_RESULT` |
| 4 | Ao menos 1 etapa de metodologia |
| 5 | Ao menos 1 atividade; o `end_month` de cada atividade ≤ `total_meses` |

**Avisos (não impedem o envio):**
- objetivo específico sem nenhuma etapa ligada (aba 4);
- etapa sem nenhuma atividade (aba 5);
- meses da vigência sem nenhuma atividade, listados assim: `Meses sem atividade: 5, 6` (aba 5);
- `introduction` ou `justification` vazios (aba 2);
- nenhuma referência (aba 6).

**Cálculos:**
- `total_meses` = `(end.year - start.year) * 12 + end.month - start.month + 1` (nulo se faltar alguma data).
- `completude`: percentual, com 1 casa decimal, destes 11 itens cumpridos: datas válidas, título, resumo, introdução, justificativa, objetivo geral, objetivos específicos, resultados esperados, etapas, atividades e referências.

**API:**
- `api.validar_plano(payload)` acrescentado à lista branca do worker.
- Nenhuma outra função nova.

---

## 5. Frontend

### 5.1 Base

- **Bibliotecas:** TanStack Query para os dados do servidor e React Hook Form + Zod para os formulários. Versões fixas.
- **Identidade visual:** a do protótipo dos dashboards. Inter no corpo e Space Grotesk nos títulos. Cores: texto `#12161D`, fundo `#F5F6F8`, destaque `#1D4ED8`. Status: validado `#1E3A8A`, ajuste `#FCD34D` com texto `#78350F`, atraso `#C2410C`. Status nunca aparece só pela cor: sempre há ícone ou texto junto.
- **Telas por dispositivo:** as telas do pesquisador funcionam bem a partir de 360 px de largura. As do coordenador são pensadas para o computador, mas não quebram no celular.
- **Rotas protegidas:** quem não está logado vai para `/entrar` e, depois do login, volta para onde estava.
- **Textos:** todos em português e em linguagem simples.

### 5.2 Telas

| Rota | O que faz |
|---|---|
| `/entrar`, `/cadastro`, `/recuperar-senha`, `/nova-senha` | Supabase Auth com e-mail e senha (mínimo de 8 caracteres). Nome completo no cadastro (vai para `raw_user_meta_data.full_name`). Erros claros e sem jargão. |
| `/comecar` | Para quem ainda não tem laboratório nem membership. Duas opções: "Sou coordenador(a): criar laboratório" ou "Tenho um código de convite". |
| `/convite/:codigo` | Quem não está logado guarda o código no `sessionStorage`, vai para o cadastro e, ao voltar, chama `accept_invite` sozinho. Quem está logado chama direto. Mostra "Pedido enviado: aguardando aprovação do coordenador" ou o erro genérico. |
| `/lab` (coordenador) | Dados do laboratório e lista de projetos (criar e editar código e título; ativar e desativar). |
| `/lab/projetos/:id` | Abas **Membros** (pendentes no topo, com Aprovar e Recusar; ativos com papel e Remover) e **Convites** (gerar com papel, validade e usos; o link aparece com botão Copiar; lista com usos e validade). |
| `/` | Página inicial conforme o papel. Pesquisador: "Meus planos" (cartões com status e completude) e botão "Novo plano" (escolhe o projeto). Coordenador: planos aguardando homologação no topo e, abaixo, todos os planos por projeto, com status. |
| `/planos/:id/editar` | Editor em 6 abas (5.3). |
| `/planos/:id` | Visualização só de leitura de qualquer plano visível. É também a prévia "como vai ficar". |
| `/planos/:id/revisar` (coordenador ou revisor) | Plano em leitura com comentários por aba e por campo. Ações do coordenador: **Pedir ajustes** (comentário geral obrigatório) e **Aprovar** (abre o painel 5.4). O revisor só comenta. |

### 5.3 Editor do plano em 6 abas

- **Abas:**
  1. Dados institucionais (projeto, edital, tipo de bolsa, área, início, fim);
  2. Fundamentação (título, resumo, introdução, justificativa);
  3. Escopo e metas (objetivo geral; listas de objetivos específicos e de resultados esperados);
  4. Metodologia (etapas, cada uma ligada a um objetivo específico);
  5. Cronograma;
  6. Referências.
- **Salvamento automático:**
  - grava no servidor 1,5 s depois da última alteração;
  - campos do plano via `update`; listas filhas por `upsert` e `delete`, usando UUIDs gerados no navegador (`crypto.randomUUID`);
  - mostra "Salvando…", "Salvo há X s" ou "Sem conexão: salvo neste aparelho";
  - guarda uma cópia no `localStorage` por plano. Se a cópia local for mais nova que o `updated_at` do servidor, oferece "Restaurar rascunho deste aparelho".
- **Painel lateral** (embaixo no celular):
  - barra de completude e lista de erros e avisos agrupados por aba, cada um com link para o campo. Vem do `validar_plano` no Pyodide;
  - enquanto o motor carrega, o painel diz "Verificando…" e **o editor continua usável**.
- **Cronograma:**
  - grade com uma linha por atividade e uma coluna por mês (rótulos como `set/26`), gerada a partir das datas;
  - clicar e arrastar numa linha define início e fim; uma lógica pura `aplicarArraste(atividade, mesA, mesB)` ordena os meses e limita à vigência;
  - alternativa acessível: dois campos "mês de início" e "mês de fim" em cada linha;
  - categoria por atividade (Metodologia, Publicação, Propriedade intelectual, Institucional).
- **Dicas:** um texto curto de exemplo em cada campo (por exemplo: "Comece com um verbo no infinitivo").
- **Comentários do revisor:** com o plano em `NEEDS_REVISION`, cada aba e campo comentado ganha um selo; clicar mostra os comentários com o botão "Marcar como resolvido".
- **Botões:** "Duplicar de um plano anterior" (só em planos vazios; usa `duplicate_plan`) e **Enviar para homologação**. O envio chama `submit_plan`; se voltarem erros, mostra-os por aba e não sai da tela.

### 5.4 Homologação (painel Aprovar)

- **Campos:**
  - frequência (Semanal, Quinzenal ou Mensal);
  - dia de corte (dia da semana, ou dia do mês de 1 a 28);
  - "exigir imagem nos relatórios".
- **Prévia dos prazos:** mostra quantos relatórios serão cobrados e as 3 primeiras datas, calculadas com `api.slots` no Pyodide.
- **Confirmar:** chama `approve_plan` com os slots calculados. Enquanto o motor não carrega, o botão mostra "Preparando cálculo…" e fica desativado: esta ação é do coordenador e pode esperar o motor.

---

## 6. Testes obrigatórios

### 6.1 Banco (pgTAP), além dos da Fase 0 atualizados

| ID | Teste |
|---|---|
| T-DB-C1 a C8 | Um ou mais testes por correção, conforme a seção 2 |
| T-DB-1A-01 | Troca direta de `status` falha para o dono e para o coordenador |
| T-DB-1A-02 | Cada transição válida da tabela 3.1 funciona pela RPC certa; as inválidas (ex.: `DRAFT` → `APPROVED`, `APPROVED` → `NEEDS_REVISION`) falham |
| T-DB-1A-03 | Só as pessoas certas executam cada RPC (dono, coordenador, revisor, membro de outro lab) |
| T-DB-1A-04 | `accept_invite`: código válido cria `PENDING` e soma 1 uso; segunda chamada não soma; expirado, esgotado e inexistente dão a mesma mensagem genérica |
| T-DB-1A-05 | Membership `PENDING` não deixa criar plano; depois de `ACTIVE`, deixa |
| T-DB-1A-06 | `submit_plan` devolve os erros esperados para um plano vazio e passa para um plano completo |
| T-DB-1A-07 | `approve_plan` recusa slots com buraco, sobreposição, fora da vigência ou com prazo fora do período; com slots válidos, cria versão 1, os slots e `APPROVED`, tudo junto |
| T-DB-1A-08 | Se a inserção dos slots falhar, nada é gravado (nem versão, nem status) |
| T-DB-1A-09 | `field_comments`: revisor comenta em `SUBMITTED`; não comenta em `DRAFT`; o dono marca como resolvido, mas não altera o texto |
| T-DB-1A-10 | `duplicate_plan` copia os filhos e mantém os vínculos internos; falha para quem não é dono |
| T-DB-1A-11 | `create_invite` só para o coordenador; o código tem 12 caracteres do alfabeto permitido |

### 6.2 Engine (pytest)

- **T-ENG-1A-01 a 08:** um teste por regra de erro da seção 4.
- **T-ENG-1A-09:** cada tipo de aviso.
- **T-ENG-1A-10:** `completude` com 0, 5 e 11 itens.
- **T-ENG-1A-11:** `total_meses` (exemplo: de 2026-09-01 a 2027-08-31 dá 12).
- **T-ENG-1A-12:** `api.validar_plano` devolve o formato JSON exato.
- **Paridade:** um teste com 6 planos de exemplo em `engine/tests/fixtures/planos/*.json`. Cada arquivo traz o plano e os erros esperados. O mesmo diretório é usado pelo T-DB-1A-06 (copie as fixtures para o teste SQL ou gere-o com um script) para provar que Python e SQL concordam.
- **Cobertura:** continua ≥ 90%.

### 6.3 Frontend

| ID | Teste |
|---|---|
| T-FE-1A-01 (Vitest) | `aplicarArraste`: ordem invertida, limites da vigência, arraste de um mês só |
| T-FE-1A-02 (Vitest) | O hook de salvamento automático junta alterações dentro de 1,5 s, mostra os estados e grava no `localStorage` quando a rede falha |
| T-FE-1A-03 (Vitest) | Rota protegida redireciona e devolve para a página pedida depois do login |
| T-FE-1A-04 (Vitest) | O convite guardado no `sessionStorage` é aceito sozinho depois do cadastro |
| T-FE-1A-05 (Playwright, Supabase local) | **Fluxo completo:** coordenador se cadastra → cria laboratório e projeto → gera convite → pesquisador se cadastra pelo link → coordenador aprova → pesquisador preenche o mínimo das 6 abas → envia → coordenador pede ajustes → pesquisador corrige e reenvia → coordenador aprova com frequência Semanal, sexta-feira → existem prazos gerados e uma versão 1. Use e-mails aleatórios por execução. |
| T-FE-1A-06 (Playwright) | O editor continua editável enquanto o Pyodide carrega (atrase o motor de propósito com `page.route`) |
| T-FE-1A-07 (Playwright + @axe-core/playwright) | Nenhuma violação de acessibilidade `serious` ou `critical` em `/entrar`, `/`, `/planos/:id/editar` (as 6 abas) e `/lab/projetos/:id` |
| T-FE-1A-08 (Playwright, viewport 360×740) | O editor do plano não tem rolagem horizontal na página (só dentro da grade do cronograma) |

---

## 7. Relatório

Crie `docs/relatorios/FASE-1A.md` no **mesmo formato** da Fase 0, com duas mudanças:

- **Seção 2:** além dos critérios de aceite, uma tabela **"Correções da auditoria"** (C1 a C8), com status e evidência.
- **Seção 3:** inclua a saída real de `supabase test db` rodando **localmente com Docker** e o link e resultado do CI do pull request.

Critérios de aceite da Fase 1A:

- [ ] F1A-01 · C1 a C8 implementadas e testadas.
- [ ] F1A-02 · `supabase db reset` e `supabase test db` passam localmente com Docker.
- [ ] F1A-03 · Engine: ruff, mypy --strict e pytest com cobertura ≥ 90%.
- [ ] F1A-04 · Frontend: lint, tsc, Vitest e build passam.
- [ ] F1A-05 · Playwright: T-FE-1A-05 a 08 passam com o Supabase local.
- [ ] F1A-06 · O CI do pull request `fase-1a` está verde.
- [ ] F1A-07 · Nenhum comando destrutivo na nuvem; nenhum seed na nuvem; nenhum segredo versionado.
- [ ] F1A-08 · README atualizado (Docker, senha local do seed, fluxo de convite e como gerar os tipos).
- [ ] F1A-09 · Relatório completo, com as saídas reais.

Não gere `.zip`: o auditor lê a pasta do projeto direto.
