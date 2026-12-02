# PROMPT DE DESENVOLVIMENTO — FASE 1C · lab-manager
## Pronto para o piloto

> Especificação oficial da Fase 1C. Antes de começar, leia:
> - `docs/auditoria/AUDITORIA-FASE-1B.md`;
> - `docs/relatorios/FASE-1B.md`.
>
> Tudo o que as fases anteriores definiram continua valendo. Este documento só **acrescenta** ou **substitui** o que diz explicitamente.

**Por que esta fase existe.** O roteiro prevê um piloto com 3 a 5 bolsistas antes da Fase 2. O piloto só segue se o relatório levar até 3 minutos (mediana). Para isso o app precisa:
- medir o que o piloto vai avaliar;
- funcionar na nuvem com pessoas reais (e-mail, termos, backup das imagens);
- dar um canal para os bolsistas contarem onde travaram.

Não entra recurso novo de produto além disso.

---

## 0. Ponto de partida e regras desta fase

1. **Correções do auditor:** a branch `fase-1b` tem o commit `957971c`, com a auditoria (migração `20261203000001_phase1b_audit_fixes.sql`, teste `007_phase1b_audit.test.sql` e ajustes em `002`, `006` e `reportUtils.ts`).
2. **CI antes de tudo:** rode o CI da `fase-1b` com esse commit. Se o E2E quebrar por causa da auditoria, corrija num commit `fix:` separado e registre no relatório.
   - Ponto que pode quebrar: o upload agora é recusado quando o prazo tem relatório `SUBMITTED`.
   - **Não desfaça** nenhuma correção da auditoria para o teste passar.
3. **Branch:** com o CI verde, faça o merge do pull request `fase-1b` → `main` e crie `fase-1c` a partir de `main`.
4. **Escrita de relatórios só pelas RPCs** (achado A1). Nenhuma tabela nova desta fase pode ter escrita direta do cliente quando existir uma regra a proteger: use RPC `security definer`.
5. **Proibições na nuvem:** as da Fase 0. Nesta fase você **prepara** o deploy (arquivos, scripts, checklist), mas quem aplica na nuvem é o usuário, seguindo `docs/PILOTO.md`.
6. Migrações novas, tipos em `domain.ts`, commits pequenos e pull request `fase-1c` → `main` no final.

---

## 1. Escopo

| # | Entrega | Seção |
|---|---|---|
| 1 | Fuso horário do laboratório | 2 |
| 2 | Medição do tempo de preenchimento e da aba onde o cadastro do plano parou | 3 |
| 3 | Métricas do piloto: fatos no banco, cálculo no engine, página do coordenador | 4 |
| 4 | Botão "Dar opinião" e tela amigável de erro | 5 |
| 5 | Termo de uso e privacidade com aceite | 6 |
| 6 | Backup semanal das imagens e limpeza de imagens órfãs | 7 |
| 7 | Bundle inicial menor | 8 |
| 8 | Preparação do deploy e `docs/PILOTO.md` | 9 |

**Fora do escopo** (continua para depois do piloto): diário da semana, lembretes, "Preciso de ajuda", PWA, fila por teclado, dashboards, entregas, exportação, aditivos e GitHub.

---

## 2. Fuso horário do laboratório

Datas de prazo são datas de calendário do laboratório, não de UTC. Um envio às 22h de Belém no dia do prazo está **no prazo**.

**Banco:**
- Coluna `laboratories.timezone text not null default 'America/Belem'`. Valide com trigger que o valor existe em `pg_timezone_names`; mensagem "Fuso horário inválido.". Só a coordenação titular ou o vice mudam o fuso; as regras de update da Fase 1A continuam valendo.
- Função `public.plan_today(p_plan uuid) returns date`: a data de hoje no fuso do laboratório do plano. `stable`, `security definer`, `search_path = ''`.
- Em `submit_report`, troque `current_date` por `public.plan_today(...)`.

**Frontend:**
- Em `LabPage`, seletor do fuso (só para coordenação e vice) com os fusos do Brasil: `America/Belem`, `America/Sao_Paulo`, `America/Manaus`, `America/Cuiaba`, `America/Campo_Grande`, `America/Porto_Velho`, `America/Boa_Vista`, `America/Rio_Branco`, `America/Fortaleza`, `America/Recife`, `America/Maceio`, `America/Bahia`, `America/Araguaina`, `America/Santarem` e `America/Noronha`. Mostre o nome da cidade.
- `hojeIsoLocal` e `enviadoComAtraso` recebem um fuso opcional e usam `Intl.DateTimeFormat` com `timeZone`. As telas de relatório passam o fuso do laboratório do plano.
- Os testes de `reportUtils.test.ts` continuam passando.

---

## 3. Medições para o piloto

### 3.1 Tempo de preenchimento do relatório

- **Banco:**
  - coluna `periodic_reports.compose_seconds integer null`, com check entre 1 e 7200;
  - `submit_report` ganha o último parâmetro `p_compose_seconds integer default null`. Apague a assinatura antiga com `drop function` na mesma migração, para não ficarem duas versões;
  - valores fora da faixa viram `null` (não recuse o envio por causa da medição);
  - o reenvio **não** altera `compose_seconds`: a métrica é do primeiro envio.
- **Frontend, no formulário do relatório:**
  - conte o **tempo ativo** desde que o formulário abre até o clique em Enviar;
  - pause enquanto a aba estiver escondida (`visibilitychange`);
  - guarde os segundos acumulados no rascunho local, para somar quando o rascunho for restaurado;
  - limite em 7200 s.

### 3.2 Onde o cadastro do plano para

- **Banco:** coluna `work_plans.editor_last_tab smallint null`, com check entre 1 e 6.
  - O dono atualiza essa coluna junto com o autosave, nos mesmos status em que já pode editar.
  - Ela **não** entra em `build_plan_snapshot` nem na validação.
  - Ajuste `enforce_work_plan_update_rules` se for preciso, sem abrir nenhuma outra coluna.
- **Frontend:** `PlanEditorPage` grava a aba atual quando o usuário troca de aba (no máximo 1 gravação por troca, aproveitando o autosave).

---

## 4. Métricas do piloto

As metas estão na seção "Métricas de sucesso do piloto" do planejamento. O cálculo fica no **engine**, como os dashboards da Fase 3 vão fazer. O banco só entrega os fatos, já filtrados por permissão.

### 4.1 Fatos (banco)

Crie a RPC `public.pilot_facts(p_lab uuid, p_from date, p_to date) returns jsonb`:

- **Quem chama:** só a coordenação ou o vice do laboratório (`is_lab_coordinator`). Os demais recebem "Sem permissão para ver as métricas deste laboratório.".
- **O que devolve:**

```json
{
  "fuso": "America/Belem",
  "hoje": "2026-12-10",
  "agora": "2026-12-10T14:03:00-03:00",
  "prazos": [
    {
      "pesquisador_id": "…", "pesquisador": "Nome", "plano_id": "…", "slot_id": "…",
      "vencimento": "2026-12-04",
      "status": "VALIDATED",
      "enviado_em": "2026-12-04T22:30:00-03:00",
      "enviado_data_local": "2026-12-04",
      "primeira_revisao_em": "2026-12-05T09:00:00-03:00",
      "tempo_preenchimento_s": 140
    }
  ],
  "planos_em_rascunho": [
    {"plano_id": "…", "pesquisador": "Nome", "ultima_aba": 3, "criado_em": "…", "atualizado_em": "…"}
  ]
}
```

- **Prazos:** todos os slots de planos `APPROVED`, `SUSPENDED` ou `COMPLETED` do laboratório com `vencimento` entre `p_from` e `p_to`. `status`, `enviado_em` e os demais campos vêm nulos quando não há relatório.
- **Datas locais:** `enviado_data_local` e os horários são convertidos com `at time zone` para o fuso do laboratório.
- **Primeira revisão:** `primeira_revisao_em` é a revisão mais antiga do relatório.
- **Rascunhos:** `planos_em_rascunho` traz os planos do laboratório criados entre `p_from` e `p_to`, **em qualquer status**. Para os que já saíram de `DRAFT`, a `ultima_aba` não importa; envie também o `status`.

### 4.2 Cálculo (engine)

Crie o módulo `engine/engine/piloto.py` e a função `metricas_piloto(fatos) -> dict` exposta em `api.py` (adicione à whitelist do Worker). Use só a biblioteca padrão e mensagens em português.

| Métrica | Definição exata | Meta |
|---|---|---|
| Entregues no prazo | **Esperados** = prazos com `vencimento < hoje`, mais os que já têm relatório. **No prazo** = esperados com `enviado_data_local <= vencimento`. `SCOPE_ALERT` conta como entregue | ≥ 85% |
| Tempo de preenchimento | Mediana e percentil 75 de `tempo_preenchimento_s` (ignora nulos); informe também `n` | mediana ≤ 180 s |
| Tempo de revisão | Mediana de `primeira_revisao_em − enviado_em` em horas. Também conte os relatórios `SUBMITTED` sem revisão há mais de 72 h (use `agora`) | mediana ≤ 72 h |
| Desistência no cadastro | **Parados** = planos em `DRAFT` sem atualização há 7 dias ou mais. Para cada aba: parados nessa aba ÷ total de planos criados no período | nenhuma aba > 20% |

- **Saída:** cada métrica com `valor`, `meta`, `atingiu` (`true`, `false` ou `null` quando faltam dados) e `n`. Acrescente uma lista `por_pesquisador` com esperados, no prazo, mediana de preenchimento e mediana de revisão.
- **Mediana:** com número par de valores, use a média dos dois do meio. Percentil 75: método "nearest-rank".
- **Sem dados:** se não houver dado, devolva `null`, nunca divida por zero.

### 4.3 Página `/lab/:labId/piloto` (coordenação e vice)

- **Período:** seletor com padrão nas últimas 4 semanas até hoje.
- **Cartões:** um para cada uma das 4 métricas, com valor, meta e situação: "✓ Meta atingida", "▲ Abaixo da meta" ou "— Poucos dados". Nunca indique a situação só por cor.
- **Tabela por pesquisador:** com cabeçalhos corretos e o botão "Copiar tabela" (texto separado por tabulação, para colar na planilha).
- **Lista "Opiniões recebidas"** (seção 5).
- **Carregamento:** enquanto o motor Python carrega, mostre um esqueleto. Se ele falhar, mostre os fatos brutos numa tabela simples e a mensagem "Não foi possível calcular as métricas agora."
- **Acesso:** link "Métricas do piloto" em `LabPage`.

---

## 5. Opinião dos usuários e tela de erro

**Tabela `app_feedback`:**
- **Colunas:** `id`, `user_id`, `lab_id` (nulo se a pessoa ainda não tem laboratório), `kind` (`OPINIAO` ou `PROBLEMA`), `page` (caminho da rota, sem parâmetros de busca), `message` (de 1 a 2.000 caracteres) e `created_at`.
- **Gravação:** só pela RPC `send_feedback(p_kind, p_page, p_message)`, que preenche o `lab_id` com o laboratório do usuário. Se ele tiver mais de um, use o primeiro e registre a decisão. Limite: 20 envios por usuário por hora (mensagem "Você enviou muitas opiniões agora. Tente mais tarde.").
- **Leitura:** o próprio autor, ou a coordenação e o vice do `lab_id`.

**Botão "Dar opinião"** no cabeçalho, para quem está logado:
- abre um diálogo acessível (Esc fecha, foco preso e devolvido) com o tipo ("Sugestão ou opinião" ou "Algo não funcionou") e o texto;
- depois do envio mostra "Obrigado! Sua mensagem foi enviada.".

**Tela de erro:**
- um `ErrorBoundary` em volta das rotas mostra: "Algo deu errado nesta tela.", com os botões **Recarregar** e **Contar o que aconteceu**;
- o segundo abre o diálogo de opinião com o tipo `PROBLEMA` e a mensagem do erro já no texto (só a mensagem, sem pilha nem dados do formulário).

---

## 6. Termo de uso e privacidade (RNF07)

- **Páginas públicas** `/termos` e `/privacidade`, em linguagem simples, com a versão `2026-12`. Elas explicam:
  - quais dados o app guarda: nome, e-mail, plano, relatórios e imagens;
  - quem vê cada dado, de acordo com o papel;
  - onde os dados ficam (Supabase) e por quanto tempo: até 5 anos depois do fim da bolsa, **valor provisório para confirmar com a coordenação**;
  - como pedir a exclusão: pelo botão "Dar opinião" ou pelo e-mail do coordenador.
- No topo de cada página, o aviso: "Modelo inicial, a ser revisado pela coordenação do laboratório." Não escreva nada que pareça parecer jurídico.
- **Banco:**
  - colunas `profiles.terms_version text` e `profiles.terms_accepted_at timestamptz`;
  - RPC `accept_terms(p_version text)`, que aceita só a versão vigente; guarde a versão vigente numa função `public.current_terms_version()`.
- **Cadastro:** a caixa "Li e aceito o termo de uso e a política de privacidade" é obrigatória, com links abrindo em nova aba. O aceite é gravado logo depois do primeiro login (ou na confirmação do e-mail).
- **Usuários existentes ou versão nova:** depois do login, uma tela de aceite bloqueia o app até o aceite. "Sair" continua disponível.
- **Testes:** pgTAP para `accept_terms` (versão errada é recusada) e Playwright para o bloqueio.

---

## 7. Imagens: backup e limpeza de órfãs

Crie o script `scripts/storage_robo.py` (biblioteca padrão; `urllib` para HTTP).

- **Variáveis:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_DB_URL`. O `psql` pode ser chamado por `subprocess` para as consultas.
- **`backup`:** baixa todos os objetos do bucket `evidencias` para uma pasta e grava `manifesto.json` (nome, tamanho e data de cada objeto).
- **`limpar-orfas`:** lista os objetos com mais de 7 dias que nenhum `report_evidences.storage_path` cita.
  - Por padrão só **lista** (`--dry-run`); apaga apenas com `--apagar`.
  - Apaga no máximo 200 por execução, sempre pela API de Storage.
  - Imprime o que apagou.
- **Funções puras testadas com pytest** (crie `scripts/tests/` e inclua no CI):
  - a seleção de órfãs (data e referência);
  - a montagem do manifesto.

**No `robo-diario.yml`:**
- No job `backup` semanal, adicione `python scripts/storage_robo.py backup` e coloque a pasta no mesmo `tar` criptografado, em `imagens/`.
- Crie um job `limpeza` semanal depois do backup, que roda `limpar-orfas --apagar` **só se** o backup do mesmo dia terminou bem (`needs: backup`).
- Fixe a versão da CLI do Supabase (a mesma do `ci.yml`) no lugar de `latest`.
- Documente o novo secret `SUPABASE_SERVICE_ROLE_KEY` no README. Ele fica **só** nos secrets do GitHub, nunca no frontend nem em `.env` versionado.

---

## 8. Bundle inicial menor (RNF03)

Hoje o chunk principal tem cerca de 221 kB gzip. Carregue `browser-image-compression` sob demanda, dentro de `compressReportImage`, como já é feito com o `heic2any`.

- **Meta:** chunk principal ≤ 200 kB gzip.
- Registre no relatório o antes e o depois, com a saída do `vite build`.
- Se não chegar à meta só com isso, liste os maiores módulos do chunk e proponha o próximo corte, sem fazer refatorações grandes.

---

## 9. Preparação do deploy

1. **`frontend/vercel.json`:** mantenha o rewrite e acrescente os cabeçalhos de segurança:
   - `X-Content-Type-Options: nosniff`;
   - `Referrer-Policy: strict-origin-when-cross-origin`;
   - `Permissions-Policy: camera=(self), microphone=(), geolocation=()`;
   - uma `Content-Security-Policy` que permita só o próprio site, `https://cdn.jsdelivr.net` (Pyodide, incluindo `'wasm-unsafe-eval'`), a URL do Supabase do projeto (em `connect-src` e `img-src`), `blob:` e `data:` para imagens e `worker-src 'self' blob:`.

   Valide a CSP no E2E: nenhum erro de CSP no console em `/`, `/diagnostico` e no formulário do relatório. Se a URL do Supabase precisar ficar fixa no arquivo, explique no `docs/PILOTO.md` como trocá-la.
2. **`docs/PILOTO.md`:** checklist numerado e em linguagem simples, para o usuário seguir na ordem:
   - merge e `supabase db push`;
   - rodar `scripts/sql/limpar_seed_nuvem.sql`;
   - variáveis da Vercel;
   - Auth (Site URL e redirects `/entrar` e `/nova-senha`);
   - **e-mail próprio (SMTP)** — sem ele o Supabase só envia e-mail para os membros da equipe do projeto, e os bolsistas não recebem a confirmação de cadastro nem a recuperação de senha. Explique duas opções gratuitas: Brevo, com um remetente verificado, ou Resend, se houver um domínio próprio. Explique também como ajustar o limite de e-mails por hora em Authentication → Rate Limits;
   - modelos de e-mail em português (texto pronto para colar);
   - secrets do robô;
   - teste de fumaça: cadastrar 2 contas de teste, convite, plano, homologação, relatório com foto, revisão;
   - como convidar os 3 a 5 bolsistas;
   - roteiro do teste de uso: observar sem ajudar e anotar onde travam, como diz o planejamento.

---

## 10. Testes obrigatórios

### 10.1 Banco (pgTAP)

| ID | Teste |
|---|---|
| T-DB-1C-01 | Fuso inválido é recusado; só a coordenação titular e o vice mudam o fuso; `plan_today` respeita o fuso (compare dois fusos com `set local timezone`) |
| T-DB-1C-02 | `submit_report` grava `compose_seconds`; valor fora da faixa vira nulo; `resubmit_report` não altera; a assinatura antiga não existe mais |
| T-DB-1C-03 | `editor_last_tab`: o dono grava em `DRAFT`; fora da faixa é recusado; quem não é dono não grava; o snapshot não inclui a coluna |
| T-DB-1C-04 | `pilot_facts`: coordenação e vice recebem; revisor, orientador, pesquisador e estranho são recusados; `enviado_data_local` usa o fuso (envio às 01:30 UTC aparece no dia anterior em Belém) |
| T-DB-1C-05 | `send_feedback`: grava com o `lab_id` certo; a 21ª mensagem na hora é recusada; a coordenação de outro laboratório não lê; insert direto na tabela é recusado |
| T-DB-1C-06 | `accept_terms`: a versão vigente é aceita; outra versão é recusada; não dá para gravar o aceite de outra pessoa |
| T-DB-1C-07 | Regressão: os 181 testes anteriores continuam passando |

### 10.2 Engine e scripts (pytest)

| ID | Teste |
|---|---|
| T-ENG-1C-01 | No prazo: envio no dia do vencimento conta; envio no dia seguinte não conta; `SCOPE_ALERT` conta; prazo futuro sem relatório não entra nos esperados |
| T-ENG-1C-02 | Medianas com número par e ímpar de valores; percentil 75; nulos ignorados; lista vazia devolve `null` e `atingiu = null` |
| T-ENG-1C-03 | Tempo de revisão em horas e contagem de pendentes há mais de 72 h |
| T-ENG-1C-04 | Desistência por aba, com rascunho parado há 6 dias (não conta) e há 7 dias (conta) |
| T-ENG-1C-05 | `api.metricas_piloto` rejeita entrada malformada com mensagem em português |
| T-SCR-1C-01 | Seleção de órfãs: objeto citado nunca entra; objeto com 6 dias não entra; com 8 dias entra; o limite de 200 é respeitado |

Cobertura do engine ≥ 90%.

### 10.3 Frontend

| ID | Teste |
|---|---|
| T-FE-1C-01 (Vitest) | `hojeIsoLocal` e `enviadoComAtraso` com fuso explícito (`America/Belem` e `America/Noronha`) |
| T-FE-1C-02 (Vitest) | O cronômetro do formulário pausa com a aba escondida, retoma, soma o rascunho restaurado e respeita o limite de 7200 s (timers falsos) |
| T-FE-1C-03 (Vitest) | O diálogo "Dar opinião" envia, mostra a confirmação, fecha com Esc e devolve o foco |
| T-FE-1C-04 (Vitest) | O `ErrorBoundary` mostra a tela amigável e abre o diálogo com a mensagem do erro |
| T-FE-1C-05 (Playwright) | Um usuário sem aceite vê a tela de termos, não acessa `/` até aceitar e entra depois do aceite |
| T-FE-1C-06 (Playwright) | A coordenação abre `/lab/:id/piloto` com dados do fluxo T-FE-1B-06 e vê os 4 cartões e a tabela; um pesquisador que tenta abrir recebe "sem permissão" |
| T-FE-1C-07 (Playwright + axe) | Nenhuma violação `serious` ou `critical` em `/termos`, `/privacidade`, na tela de aceite, em `/lab/:id/piloto` e no diálogo de opinião |
| T-FE-1C-08 (Playwright) | Nenhum erro de CSP no console (o servidor de prévia usa os mesmos cabeçalhos do `vercel.json`) |
| T-FE-1C-09 | Regressão: todos os testes das Fases 0, 1A e 1B continuam passando |

---

## 11. Relatório

Crie `docs/relatorios/FASE-1C.md` no mesmo formato das fases anteriores. Inclua:
- a tabela "Pendências herdadas" com o resultado do CI da `fase-1b` depois da auditoria;
- o tamanho do bundle antes e depois;
- uma seção "Pronto para o piloto?", com o que falta o usuário fazer (lista curta, apontando para `docs/PILOTO.md`).

- [ ] F1C-01 · Fuso do laboratório no banco e no frontend, com testes.
- [ ] F1C-02 · `compose_seconds` e `editor_last_tab` gravados, com testes.
- [ ] F1C-03 · `pilot_facts`, `metricas_piloto` e a página do piloto, com testes.
- [ ] F1C-04 · "Dar opinião" e `ErrorBoundary`, com testes.
- [ ] F1C-05 · Termos, privacidade e aceite obrigatório, com testes.
- [ ] F1C-06 · `storage_robo.py` testado, robô atualizado e CLI com versão fixa.
- [ ] F1C-07 · Chunk principal ≤ 200 kB gzip (ou justificativa com números).
- [ ] F1C-08 · `vercel.json` com cabeçalhos e CSP validada no E2E; `docs/PILOTO.md` completo.
- [ ] F1C-09 · CI do pull request `fase-1c` verde nos 4 jobs, com o link.
- [ ] F1C-10 · Nenhum segredo versionado; nada destrutivo na nuvem; relatório com as saídas reais.

Não gere `.zip`: o auditor lê a pasta do projeto direto.
