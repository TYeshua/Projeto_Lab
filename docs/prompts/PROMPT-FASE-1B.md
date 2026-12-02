# PROMPT DE DESENVOLVIMENTO — FASE 1B · lab-manager
## Relatórios periódicos, imagens e fila de revisão

> Especificação oficial da Fase 1B. Antes de começar, leia:
> - `docs/relatorios/FASE-1A.md`, incluindo o **adendo de papéis de supervisão**;
> - `README.md`, seção "Fase 1A".
>
> Tudo o que as Fases 0 e 1A definiram continua valendo: arquitetura, regras de trabalho, padrões de qualidade e proibições na nuvem. Este documento só **acrescenta** ou **substitui** o que diz explicitamente.

---

## 0. Ponto de partida e regras desta fase

1. **Base:** a branch `fase-1a` (commit `39f4838` ou posterior). Crie a branch `fase-1b` a partir dela. Se o pull request da `fase-1a` já tiver entrado em `main`, crie a partir de `main`.
2. **CI verde antes de começar.** Confira o resultado dos jobs `database` e `e2e` da `fase-1a` no GitHub Actions. Se algum falhou, **corrija primeiro**, num commit `fix:` separado, e registre no relatório o que estava errado.
3. **Docker:** o banco e os testes E2E rodam contra o Supabase local (`supabase start`). Sem Docker na máquina, faça push e use o CI como fonte da verdade. Mesmo assim, **nunca** use o projeto na nuvem como substituto, e **nunca** rode `supabase db reset --remote`.
4. **Papéis já existentes:** a função `public.can_supervise_plan(plan)` decide quem supervisiona um plano (coordenação, vice, revisor do projeto ou orientador designado; nunca o próprio autor). **Toda permissão de revisão de relatório desta fase usa essa função.** Não crie outra regra paralela.
5. **Migrações novas** para tudo; não edite as já aplicadas.
6. **Tipos:** atualize `frontend/src/types/domain.ts` para cada tabela ou RPC nova. Com Docker, gere também `database.ts` (`supabase gen types typescript --local`).
7. Commits pequenos (Conventional Commits) e pull request `fase-1b` → `main` no final.

---

## 1. Escopo

### 1.1 Entregar

1. **Regra de fusão de períodos curtos** no engine (seção 2).
2. **Banco** (seção 3):
   - bucket de imagens com políticas;
   - RPCs de envio e reenvio de relatório;
   - regras de revisão;
   - visão de progresso validado.
3. **Frontend** (seção 4):
   - lista de prazos do pesquisador;
   - formulário de relatório com imagens comprimidas no navegador;
   - histórico de relatórios do plano;
   - fila de revisão;
   - tela de revisão do relatório.
4. Testes (seção 5) e relatório (seção 6).

### 1.2 Fora do escopo (Fase 2 em diante)

Diário da semana, lembretes por e-mail, botão "Preciso de ajuda", PWA e envio sem internet, atalhos de teclado na fila, dashboards, exportação, aditivos de plano, evidência por commit do GitHub (o tipo `COMMIT` continua sem uso nesta fase).

---

## 2. Engine: fusão de períodos curtos (achado B2)

Hoje um plano que termina numa terça gera um último período de 2 dias, que vira uma obrigação de relatório inteira. A regra nova vale para `gerar_slots`:

- **Duração normal de um período:**
  - `WEEKLY`: 7 dias;
  - `BIWEEKLY`: 14 dias;
  - `MONTHLY`: os dias do mês em questão.
- **Quando fundir:** se o **primeiro** ou o **último** período recortado tiver **menos da metade** da duração normal (WEEKLY < 4 dias; BIWEEKLY < 7; MONTHLY < metade dos dias do mês, arredondada para baixo), ele é **fundido** ao período vizinho.
- **Fusão do primeiro:** o vizinho passa a começar no `period_start` do primeiro; o `due_date` do vizinho não muda.
- **Fusão do último:** o vizinho passa a terminar no `period_end` do último; o `due_date` do vizinho não muda.
- **Exceção:** se só existir um período, ele nunca é fundido.
- **Continua valendo:** os slots cobrem exatamente `[inicio, fim]`, sem buracos nem sobreposição, e cada `due_date` fica dentro do próprio período.

Atualize o teste **T-ENG-01**. O caso de 2026-09-01 a 2026-09-30, `WEEKLY`, sexta-feira passa a gerar **4 slots**:
`[09-01..09-06 vence 09-04]`, `[09-07..09-13 vence 09-11]`, `[09-14..09-20 vence 09-18]`, `[09-21..09-30 vence 09-25]`.
O último período (de 3 dias) foi fundido ao anterior.

Acrescente testes da fusão para as três frequências: fusão no início, fusão no fim, as duas, e o caso de período único. Mantenha a cobertura ≥ 90%. A validação de `approve_plan` no banco já aceita esse formato (contiguidade, início, fim e vencimento dentro do período), então não precisa mudar.

---

## 3. Banco de dados

### 3.1 Bucket de imagens `evidencias`

- **Criação:**
  - na migração, com `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('evidencias', 'evidencias', false, 2097152, array['image/webp','image/jpeg','image/png']) on conflict (id) do nothing;`
  - e também em `supabase/config.toml`, na seção `[storage.buckets.evidencias]`, com os mesmos valores.
- **Caminho de cada arquivo:** `{plan_id}/{slot_id}/{uuid}.webp`.
- **Políticas em `storage.objects`**, sempre com `bucket_id = 'evidencias'`. Use `storage.foldername(name)` para ler `plan_id` e `slot_id`.
  - **INSERT:** o usuário é o pesquisador dono do plano; o plano está `APPROVED`; o `slot_id` pertence ao plano; e o slot ainda não tem relatório, ou tem relatório em `SUBMITTED` ou `NEEDS_ADJUSTMENT`.
  - **SELECT:** `public.can_view_plan(plan_id)`.
  - **DELETE:** o dono do plano, desde que o relatório do slot não exista ou esteja em `SUBMITTED` ou `NEEDS_ADJUSTMENT`.
  - **UPDATE:** ninguém.
- **Funções auxiliares** de leitura do caminho: `security definer`, `set search_path = ''` e sem `execute` para `anon`.

### 3.2 Envio e reenvio de relatório (RPCs)

Todas com `security definer`, `set search_path = ''`, mensagens em português e `execute` só para `authenticated`.

**`submit_report(p_slot uuid, p_report_id uuid, p_did text, p_blocked text, p_next text, p_activities jsonb, p_evidences jsonb) returns uuid`**

- **Quem chama e quando:**
  - só o dono do plano do slot, com plano `APPROVED`;
  - `period_start <= current_date` (não se relata período futuro);
  - o slot ainda não tem relatório.
- **Id do relatório:** `p_report_id` vem do navegador e é o mesmo usado no caminho das imagens. Exija que seja um UUID ainda não usado.
- **Textos:** `p_did` é obrigatório, de 1 a 4.000 caracteres. `p_blocked` e `p_next` são opcionais, até 2.000 cada.
- **Atividades** (`p_activities`): lista de `{activity_id, reported_progress}` ou `{out_of_scope_title, reported_progress}`.
  - Cada `activity_id` precisa pertencer ao plano (o trigger da Fase 1A já confere).
  - `reported_progress` vai de 0 a 100 e é opcional.
  - Ao menos 1 item.
- **Evidências** (`p_evidences`): lista de `{type: 'IMAGE', storage_path, caption}` ou `{type: 'EXTERNAL_LINK', url, caption}`.
  - **Até 6 imagens** e 5 links.
  - Cada `storage_path` precisa começar com `{plan_id}/{slot_id}/` e existir em `storage.objects` (bucket `evidencias`).
  - Cada `url` precisa começar com `https://`.
- **Imagem obrigatória:** se `work_plans.require_image`, exija ao menos 1 `IMAGE`.
- **Gravação:** tudo numa transação: relatório (`SUBMITTED`), atividades e evidências. Devolve o id do relatório.

**`resubmit_report(p_report uuid, p_did text, p_blocked text, p_next text, p_activities jsonb, p_evidences jsonb) returns void`** (resolve o achado M5)

- Só o autor, com o relatório em `NEEDS_ADJUSTMENT`.
- Substitui textos, atividades e evidências pelas mesmas regras de `submit_report`.
- Volta o status para `SUBMITTED` e preenche `resubmitted_at` (coluna nova, `timestamptz` nula).
- Apaga do bucket as imagens que saíram da lista. Se ficar difícil fazer isso dentro da RPC, faça pelo frontend depois do sucesso e registre a decisão.

**Ajuste obrigatório no trigger da Fase 1A:** hoje `enforce_periodic_report_update_rules` só deixa o status mudar com `pg_trigger_depth() >= 2`. Libere também quando `current_user not in ('authenticated','anon')`, para a RPC `security definer` conseguir mudar o status. Para um cliente direto, a regra continua igual: ele não muda status.

### 3.3 Revisão de relatório

- **Comentário obrigatório:** `report_reviews.comment` é obrigatório (de 1 a 2.000 caracteres) quando `action` é `REQUEST_ADJUSTMENT` ou `FLAG_SCOPE`. Implemente com check.
- **Quando revisar:** a revisão só é aceita com o relatório em `SUBMITTED`. Ajuste a política `report_reviews_insert`, mantendo `can_supervise_plan` e a regra de não revisar o próprio relatório.
- **Prazo vencido:** relatório enviado depois do `due_date` é aceito. O atraso aparece na tela, calculado por `submitted_at::date > due_date`.

### 3.4 Progresso validado (RN04)

Crie a visão `public.activity_progress` com `security_invoker = true`:

- **Colunas:** `activity_id`, `plan_id`, `validated_progress` e `last_validated_at`.
- **Cálculo:** `validated_progress` = o **maior** `reported_progress` entre os relatórios `VALIDATED` daquela atividade (0 se não houver).

A RLS das tabelas de origem continua valendo. Essa visão é a base dos dashboards da Fase 3.

### 3.5 Lista de prazos para a tela

Crie a RPC `my_report_slots(p_plan uuid)`. Ela devolve, para quem pode ver o plano, cada slot com:

- `slot_id`, `period_start`, `period_end`, `due_date`;
- `report_id`, `report_status`, `submitted_at` (nulos quando ainda não há relatório).

Ordem: por `period_start`. O cálculo de "atrasado", "em aberto" e "futuro" fica no frontend (5.3, T-FE-1B-01).

---

## 4. Frontend

### 4.1 Dependências novas

Fixe a versão exata de:
- `browser-image-compression`;
- `heic2any` (reserva para fotos HEIC de iPhone).

### 4.2 Telas

| Rota | O que faz |
|---|---|
| `/` (pesquisador) | Cartão **"Relatório da vez"** em cada plano `APPROVED`: o prazo em aberto mais antigo (ou o próximo), com a data e o botão **Escrever relatório**. Mostra "Atrasado" quando passar do `due_date` |
| `/planos/:id/relatorios` | Lista de todos os prazos do plano com a situação de cada um (5.3). Cada linha leva ao relatório ou ao formulário |
| `/planos/:id/relatorios/:slotId` | **Formulário do relatório** (4.3) quando o pesquisador ainda pode enviar ou reenviar; senão, **visualização** com as revisões recebidas |
| `/revisoes` | **Fila de revisão**: relatórios `SUBMITTED` dos planos que o usuário supervisiona (`supervised_plan_ids`), **os mais antigos primeiro**. Cada linha mostra pesquisador, plano, período, dias desde o envio e um selo **"Reenviado"** quando `resubmitted_at` existir. Link "Fila de revisão" no cabeçalho, com o número de pendentes, para quem supervisiona algum plano |
| `/revisoes/:reportId` | **Revisão**: textos, atividades com progresso, links, galeria de imagens e histórico de revisões anteriores. Ações **Validar**, **Pedir ajuste** e **Sinalizar desvio de escopo** (as duas últimas com comentário obrigatório). Depois de agir, vai direto para o próximo relatório da fila; com a fila vazia, mostra "Fila vazia" |
| `/planos/:id` | Nova seção **"Relatórios"** com os últimos 5 e o link para a lista completa. Atividades do cronograma com o **progresso validado** (`activity_progress`) |

### 4.3 Formulário do relatório (meta: até 3 minutos no celular)

- **Campos de texto:** **"O que fiz"** (obrigatório), **"O que travou"** e **"Próximo passo"**, com textos de exemplo curtos.
- **Atividades do período:**
  - já vêm marcadas as do cronograma cujo intervalo de meses inclui o mês do período (função pura `atividadesDoPeriodo(atividades, inicioPlano, periodStart, periodEnd)`);
  - o usuário marca ou desmarca;
  - cada uma tem um seletor de progresso de 0 a 100, de 10 em 10;
  - o botão **"+ Atividade fora do plano"** pede só um título.
- **Imagens (até 6):**
  - três formas de adicionar: botão "Tirar foto ou escolher imagem" (`<input type="file" accept="image/*" capture="environment" multiple>`), **colar com Ctrl+V** e **arrastar** para a área;
  - **compressão no navegador** antes do envio: lado maior ≤ 1600 px, WebP com qualidade 0,8, meta de ≤ 300 KB. Ao reconverter, os metadados (inclusive GPS) são removidos. HEIC passa antes pelo `heic2any`;
  - cada imagem mostra a miniatura, o tamanho final, um campo de legenda opcional e o botão remover;
  - o upload começa assim que a imagem é adicionada, com barra de progresso;
  - o caminho é `{plan_id}/{slot_id}/{uuid}.webp`, e o `report_id` é gerado no navegador ao abrir o formulário.
- **Links:** até 5 URLs `https://`, com legenda.
- **Imagem obrigatória:** se `require_image`, o botão de enviar fica desativado até existir uma imagem, com a explicação visível.
- **Rascunho local:** o formulário salva um rascunho no `localStorage` (textos, atividades, caminhos e legendas das imagens já enviadas) e oferece restaurá-lo. Não existe rascunho no servidor nesta fase.
- **Envio:** chama `submit_report` (ou `resubmit_report`). Em caso de erro, mantém tudo na tela e mostra a mensagem do banco.
- **Reenvio:** em `NEEDS_ADJUSTMENT`, mostra no topo o comentário de quem pediu o ajuste e o formulário vem preenchido com o relatório anterior.
- **Imagens na tela:** sempre por **URL assinada** (`createSignedUrl`, validade de 1 hora). Nunca deixe o bucket público.
- **Galeria:** clicar numa miniatura abre a imagem grande num diálogo acessível (fecha com Esc, foco preso dentro do diálogo e devolvido ao fechar).

### 4.4 Situação de cada prazo (função pura `situacaoDoPrazo(slot, hoje)`)

| Situação | Quando | Exibição |
|---|---|---|
| `futuro` | `period_start > hoje` | cinza, "Ainda não começou" |
| `aberto` | sem relatório e `due_date >= hoje` | azul-claro, "Em aberto" |
| `atrasado` | sem relatório e `due_date < hoje` | laranja-escuro `#C2410C`, "×", "Atrasado" |
| `enviado` | `SUBMITTED` | azul-claro, "•", "Aguardando revisão" |
| `ajuste` | `NEEDS_ADJUSTMENT` | `#FCD34D` com texto `#78350F`, "!", "Ajuste pedido" |
| `desvio` | `SCOPE_ALERT` | laranja-claro, "Desvio de escopo" |
| `validado` | `VALIDATED` | `#1E3A8A`, "✓", "Validado" |

As cores e símbolos são os do protótipo dos dashboards. Nunca use só cor: sempre símbolo e texto junto.

---

## 5. Testes obrigatórios

### 5.1 Banco (pgTAP)

| ID | Teste |
|---|---|
| T-DB-1B-01 | O dono envia um relatório num slot do plano `APPROVED`; atividades e evidências são gravadas juntas |
| T-DB-1B-02 | Recusas de `submit_report`: plano não aprovado, slot futuro, slot de outro plano, segundo relatório no mesmo slot, `p_did` vazio, nenhuma atividade, 7 imagens, link sem `https://`, `storage_path` fora do prefixo do slot, `storage_path` inexistente |
| T-DB-1B-03 | `require_image`: sem imagem é recusado; com uma imagem, aceito |
| T-DB-1B-04 | Quem não é dono não usa `submit_report` (nem coordenador, nem orientador) |
| T-DB-1B-05 | `resubmit_report` só em `NEEDS_ADJUSTMENT` e só pelo autor; o status volta a `SUBMITTED` e `resubmitted_at` é preenchido |
| T-DB-1B-06 | O cliente continua sem conseguir mudar `periodic_reports.status` direto (C1 da Fase 1A continua passando) |
| T-DB-1B-07 | `REQUEST_ADJUSTMENT` e `FLAG_SCOPE` sem comentário são recusados; `VALIDATE` sem comentário é aceito |
| T-DB-1B-08 | Revisão só em relatório `SUBMITTED`; o orientador designado revisa o relatório do orientando e não revisa o de outro pesquisador |
| T-DB-1B-09 | `activity_progress` devolve o maior progresso entre os relatórios **validados** e ignora os não validados |
| T-DB-1B-10 | Storage: o dono envia ao próprio prefixo; não envia ao prefixo de outro plano nem depois que o relatório foi validado; quem supervisiona lê; um usuário de outro laboratório não lê |
| T-DB-1B-11 | `my_report_slots` devolve os slots com o relatório certo para o dono e para quem supervisiona, e nada para estranhos |

### 5.2 Engine (pytest)

- T-ENG-01 atualizado.
- T-ENG-1B-01 a 06: fusão no início, fusão no fim, as duas, período único, mensal com mês de 28 dias e propriedade de cobertura sem buracos com a fusão ligada (usando `random` da biblioteca padrão).
- Cobertura ≥ 90%.

### 5.3 Frontend

| ID | Teste |
|---|---|
| T-FE-1B-01 (Vitest) | `situacaoDoPrazo` para os 7 casos, incluindo a fronteira `due_date == hoje` (ainda está "aberto") |
| T-FE-1B-02 (Vitest) | `atividadesDoPeriodo`: período dentro de um mês, período que cruza a virada do mês e atividade de um mês só |
| T-FE-1B-03 (Vitest) | A compressão (com `browser-image-compression` simulado) recebe lado maior 1600 e tipo `image/webp`; um HEIC passa pelo `heic2any` antes; um arquivo que não é imagem é recusado com mensagem |
| T-FE-1B-04 (Vitest) | Colar uma imagem (evento `paste` com `clipboardData.files`) adiciona uma miniatura; a 7ª imagem é recusada com mensagem |
| T-FE-1B-05 (Vitest) | O botão de enviar fica desativado com `require_image` e sem imagem, e é liberado depois do upload |
| T-FE-1B-06 (Playwright, Supabase local) | **Fluxo:** um plano homologado (reaproveite a preparação do T-FE-1A-05 ou crie por SQL de teste) → o pesquisador abre "Relatório da vez", preenche, anexa `tests/e2e/fixtures/foto.jpg` (crie uma imagem pequena) e envia → o revisor abre `/revisoes`, vê a imagem e pede ajuste → o pesquisador vê o comentário, edita e reenvia → o revisor valida → a lista de prazos mostra "Validado" e o plano mostra o progresso validado |
| T-FE-1B-07 (Playwright + axe) | Nenhuma violação `serious` ou `critical` no formulário do relatório, em `/revisoes`, na tela de revisão e na galeria aberta |
| T-FE-1B-08 (Playwright, 360×740) | O formulário do relatório não tem rolagem horizontal; as ações principais têm ao menos 44 px de altura |
| T-FE-1B-09 (Playwright) | Medição: do clique em "Escrever relatório" até o envio, um preenchimento mínimo (texto curto, 1 atividade, 1 imagem) termina em menos de 60 s de execução automatizada. Isso protege o RNF02 contra regressões grosseiras |

---

## 6. Relatório

Crie `docs/relatorios/FASE-1B.md` no **mesmo formato** do da Fase 1A. Na seção 2, inclua:
- a tabela "Pendências herdadas" com o resultado do CI da `fase-1a`;
- os critérios abaixo.

- [ ] F1B-01 · Fusão de períodos curtos com testes; T-ENG-01 atualizado.
- [ ] F1B-02 · Bucket, políticas de Storage, RPCs, revisão, `activity_progress` e `my_report_slots`, com todos os T-DB-1B passando.
- [ ] F1B-03 · Engine: ruff, mypy --strict e pytest com cobertura ≥ 90%.
- [ ] F1B-04 · Frontend: lint, tsc, Vitest e build.
- [ ] F1B-05 · Playwright T-FE-1B-06 a 09 passando com o Supabase local (ou no CI, com o link).
- [ ] F1B-06 · O CI do pull request `fase-1b` está verde.
- [ ] F1B-07 · O bucket não é público; nenhuma imagem é servida sem URL assinada; nenhum segredo versionado; nada destrutivo na nuvem.
- [ ] F1B-08 · README atualizado (bucket, compressão de imagens, fila de revisão).
- [ ] F1B-09 · Relatório completo, com as saídas reais.

Não gere `.zip`: o auditor lê a pasta do projeto direto.
