# PROMPT — Fechamento da Fase 2A + Agente de IA e conexões (lab-manager)

Você é o agente de engenharia do **lab-manager** (`TYeshua/Projeto_Lab`). Responda e escreva em português do Brasil. Este prompt **substitui o antigo Bloco G** e **incorpora** a especificação `docs/prompts/PROMPT-AGENTE-IA-E-CONEXOES.md` (chamada abaixo de **ESPEC-IA**). Leia, nesta ordem: `PRODUCT.md`, `docs/PILOTO.md`, `docs/relatorios/FASE-2A.md` (se existir), `docs/analises/PLANNER.md`, `docs/auditoria/AUDITORIA-AGENDA.md` (na branch `agenda-planos-compartilhados`) e a ESPEC-IA inteira.

Onde este prompt e a ESPEC-IA divergirem, **vale este prompt**. Onde ele nada diz, vale a ESPEC-IA. As regras de trabalho da Fase 2A continuam (uma branch e um PR por bloco, migração nova sempre, RLS, testes, auditoria curta, relatório, nada aplicado em produção).

---

## 0. Estado de partida e decisões do usuário

**Estado confirmado no repositório (confira antes de começar):**
- `main` está em `e94df9d` (PR #13, Bloco C, mesclado). Migrações da 2A: `20261210000001` a `20261210000006`. Homologação tem A, E, F, B e D aplicadas; a `…06` (Bloco C) ainda não.
- Produção **não** recebeu a 2A (falta o segredo `PROD_DB_URL`).
- O PR #5 (`agenda-planos-compartilhados`) está aberto, com a migração `20261206000001_agenda_demands_and_shared_plans.sql`, **mais antiga** que as já aplicadas.
- **Não existe** `supabase/functions/`. O 2FA (TOTP) já existe (Bloco A).

**Decisões do usuário (padrões abaixo; o usuário confirma ou troca antes de colar este prompt):**
1. **Segredo `PROD_DB_URL`:** o usuário cadastra sozinho (GitHub → Settings → Environments → `producao` → Secrets). Você **não** tem acesso a segredos e **não** aplica nada em produção. Deixe o passo a passo em `docs/PRODUCAO-2A.md` (ordem das migrações, o que verificar antes e depois, como voltar atrás).
2. **Migração `20261210000006` na homologação:** **autorizado** aplicar, pelo workflow `aplicar-migracoes`, ambiente homologação.
3. **PR #5:** **autorizado** renumerar a migração e mesclar (Parte 1).
4. **Demandas × tarefas:** ficam **separadas**. Demanda é pedido com prazo feito por quem supervisiona; tarefa é organização do trabalho no quadro. Agenda, Minhas pendências, feed ICS e a IA mostram as duas, com ícone e rótulo `tipo` diferentes. Um botão "Virar tarefa do quadro" na demanda é opcional, só se sobrar tempo.
5. **Modelos de plano de trabalho:** **fora desta etapa**. Registre em `docs/BACKLOG.md`. Se vierem depois, só a coordenação publica.

---

## PARTE 1 — Bloco G revisto: integrar o PR #5 e fechar avisos

**Descoberta:** o PR #5 já traz boa parte do que o Bloco G pedia: `lab_announcements` (com gravidade, alvos e leitura), `create_lab_announcement`, `mark_announcement_read`, `list_my_announcements`, mais demandas e `agenda_events`. **Não recrie avisos.** O Bloco G passa a ser: integrar, reconciliar e acrescentar notificações automáticas.

### G1. Integrar o PR #5
1. Branch `fase-2a-bloco-g` a partir da `main` atual. Traga o conteúdo do PR #5 (merge da `main` na branch dele, resolvendo conflitos; **não** use diff da `main` contra a branch como guia, a branch está muito atrás).
2. **Renumere** a migração para `20261211000001_agenda_demands_and_shared_plans.sql`, **antes** de qualquer tentativa de aplicar. Nunca altere migrações já aplicadas.
3. **Sobreposição conhecida:** `supervised_plan_ids()` é redefinida no PR #5 **e** no Bloco A da 2A (`20261210000001`). A mais nova vence e apagaria a outra. Compare as duas definições, escreva **uma** versão que seja a soma das regras (orientador designado, vice, coordenação, revisor e co-responsáveis do PR #5) e cubra com teste que lista os casos. Faça o mesmo para qualquer outra função que as duas pontas tenham alterado; rode a verificação com `comm` entre os nomes de `create or replace function` das duas migrações e registre o resultado.
4. Conflito nos dois PNGs de linha de base: fique com a versão da `main` (`git checkout main -- <arquivos>`) e deixe o CI regenerar.
5. Rode **todos** os testes (banco, motor, front, E2E) depois da fusão. Nada vermelho.

### G2. Notificações automáticas (o que falta de verdade)
- Tabela `notifications` (`id`, `user_id`, `lab_id`, `kind`, `ref_table`, `ref_id`, `title`, `body`, `created_at`, `read_at`), sem grants de escrita; leitura só do próprio usuário por RPC `my_notifications()`, marcação por `mark_notification_read`.
- Tipos: relatório da vez vencendo (2 dias) ou atrasado; revisão pendente há mais de 72 h; bolsa a 90, 60 e 30 dias do fim; plano devolvido para ajuste; **tarefa atribuída**; **@menção** em comentário de tarefa (resolver `@nome` contra membros que a pessoa já pode ver; guardar menções numa tabela, não no texto).
- Geração por função SQL `generate_notifications()` idempotente (não duplica no mesmo dia). Chamada pelo `robo-diario` por RPC protegida **ou** por `pg_cron` quando a extensão existir; documente a escolha.
- Visibilidade de bolsa: o aviso de vencimento só vai a quem já vê a bolsa (Bloco E). **Nunca** coloque valor em reais no título ou corpo.
- Interface: contador discreto na navegação, lista "Notificações" com marcar como lida, e integração com o mural de avisos já existente (um só lugar para ler, dois tipos de item). E-mail continua **desligado**.
- Texto de usuário é escapado; sem HTML.

### G3. Entrega
Um PR para G1 e outro para G2, ambos com CI verde. Atualize `docs/relatorios/FASE-2A.md` com o fechamento dos Blocos C e G e a lista do que o usuário precisa fazer na nuvem.

---

## PARTE 2 — Agente de IA e conexões (ESPEC-IA, com ajustes)

### Ajustes à ESPEC-IA (valem sobre o texto dela)

**Base e numeração.** Parta da `main` depois da Parte 1 mesclada. O PR #5 e o G já foram tratados; ignore as frases da ESPEC-IA §0.1 sobre eles. A migração `20261206000001` citada na ESPEC-IA é, agora, `20261211000001`. Novas migrações começam em `20261212000001`.

**Nova ordem de execução** (muda a da ESPEC-IA para entregar valor antes de depender de contas externas). Uma branch e um PR por etapa, CI verde antes da próxima:

| Etapa | Branch | Conteúdo (seções da ESPEC-IA) | Depende de conta externa? |
|---|---|---|---|
| IA-1 | `fase-2a-ia-1-ics` | A0 (orçamento de JS), A3 (feed ICS), A5 (workflow `publicar-funcoes`), pasta `supabase/functions` com `_shared`, `config.toml` e **job de CI para as funções** (Deno test + varredura de `service_role`) | não |
| IA-2 | `fase-2a-ia-2-mcp` | Bloco C inteiro (servidor MCP somente leitura) | só o OAuth Server do Supabase |
| IA-3 | `fase-2a-ia-3-acoes` | Bloco D, **sem** Meet e Teams (chamada = `nenhuma` ou `link`) | não |
| IA-4 | `fase-2a-ia-4-conexoes` | A1, A2, A4 e Bloco B (login social, conexões, sincronização Google/Microsoft) | Google Cloud e Microsoft Entra |
| IA-5 | `fase-2a-ia-5-fecho` | Habilitar `meet` e `teams` em D, Bloco E (roteiro, ajuda, relatório) | não |

Motivo: o feed ICS e a IA em leitura funcionam sem verificação do Google (limite de 100 pessoas) nem editor verificado da Microsoft. A sincronização, que depende disso, vem depois e não bloqueia o resto.

**Integração com o que a 2A já entregou (obrigatório):**

1. **2FA.** Entrar com Google ou Microsoft gera sessão `aal1`. Para coordenação, vice e administrador, as rotas de gestão continuam exigindo `aal2` e o cadastro de TOTP; o login social **não** contorna isso. A página `/oauth/consentir` exige `aal2` quando o usuário tem fator verificado, e para os papéis em que o 2FA é obrigatório. As ferramentas que expõem dados de supervisão (`andamento_bolsista`, `relatorio_andamento_equipe`, `revisoes_pendentes`) recusam token emitido sem `aal2` para esses papéis. Teste cada caso.
2. **Dados novos da 2A são sensíveis e ficam fora da IA.** Nenhuma RPC `ai_*` devolve: valor, prazo ou agência de bolsa; matrícula e órgão; currículos e links deles; foto ou URL de foto; motivo e observação de saída de egressos; contato do banco de egressos; qualquer dado de 2FA. Estenda o teste T-AI-C05 para varrer **essas chaves** além de e-mail e telefone. A IA pode saber que a pessoa é egressa **apenas** se isso for necessário para não listá-la como ativa; prefira excluí-la.
3. **Tarefas (Bloco C da 2A).** `minhas_demandas` vira **`minhas_pendencias`**: devolve demandas **e** tarefas, com campo `tipo` (`demanda` | `tarefa`), título, prazo, prioridade, status e quem pediu ou o plano. Acrescente a `_agenda_items_for` e `my_agenda_items` as tarefas com prazo (ícone próprio), e portanto também ao feed ICS e à `minha_agenda`. Em D, acrescente `propor_status_tarefa` (mesmas regras de `tasks`; **concluir tarefa não é entrega**, e a descrição da ferramenta diz isso). Resultado: **9 ferramentas de leitura** em vez de 8 (conte de novo nos testes T-AI-C07 e C09), e o teste que garante que o avanço do plano não muda ao concluir tarefa também cobre a via da IA.
4. **Relatório geral e Gantt.** Não criar ferramenta para gerar o relatório geral. A IA lê `andamento_bolsista` e escreve o texto, como prevê D3.
5. **Egressos e vínculos.** `ai_find_person` e as demais só enxergam vínculos `ACTIVE`.
6. **Termos e privacidade.** A seção "Assistentes de IA externos e agendas conectadas" também lista o que **não** é entregue à IA (item 2 acima). Continue sem subir `current_terms_version`.
7. **Interruptor do laboratório.** `allow_external_ai` começa `false`. Além do interruptor da coordenação, o consentimento individual no momento de conectar (C1/B4) é mantido. Registre cada mudança no `audit_log`.
8. **Notificações (G2).** Reaproveite a tabela `notifications` para avisar "reunião criada pelo assistente" (`created_via = 'ASSISTENTE'`) ao organizador, no próprio app, como transparência.
9. **Funções e CI.** Como `supabase/functions` não existe, crie a estrutura (`_shared/cofre.ts`, `agenda-ics`, `agenda-sync`, `conexoes-oauth`, `mcp`), o `deno.json` e o job de CI que roda os testes das funções e a varredura estática. Mantenha o job barato (cache do Deno) e o conjunto de CI atual verde.
10. **Orçamento de JS de `/entrar`** (A0): meça **antes** (valor real de hoje, pode ter mudado com a 2A) e registre; as metas da ESPEC-IA valem como teto relativo (≤ −8% antes dos botões novos e ≤ +3 kB depois), caso o valor de hoje seja diferente de 179,7 kB. Não aumente o teto do CI sem avisar.
11. **Limites e ajustes de API.** Continuam valendo "siga a documentação oficial atual" e "registre a diferença". O OAuth Server do Supabase é recurso novo: confirme na documentação do dia que está disponível no plano em uso e registre a versão da especificação MCP e do SDK. Se não estiver, **pare a IA-2**, entregue as outras etapas e descreva a alternativa no relatório.

### Itens da ESPEC-IA que ficam como estão
Fora do escopo (§ "Fora do escopo"), regras de segredo e `service_role` (§0.4), RPCs `security definer` com `set search_path = ''`, `ai_*` com limite de 300 leituras e 20 escritas por dia, proposta em dois passos com confirmação de 10 minutos, `allow_external_ai`, ICS por token com hash, cofre AES-GCM, `agenda_sync_outbox`, idempotência, todos os testes T-CX e T-AI (com os ajustes acima), skill em `docs/assistente/lab-manager/SKILL.md` (≤ 150 linhas, atualizada para `minhas_pendencias`) e `INSTRUCOES-CHATGPT.md`.

---

## PARTE 3 — Regras de parada e entrega

- **Pare e pergunte** apenas se: (a) o OAuth Server do Supabase não estiver disponível; (b) a fusão do PR #5 exigir mudar uma regra de permissão da 2A; (c) alguma etapa precisar de segredo ou conta que você não tem. Fora isso, siga.
- **Nunca** aplique migração ou publique função em produção. Em homologação, só o que o usuário autorizou na seção 0 (migração `…06` e as da Parte 1) e, depois, as das etapas IA, **uma por vez, depois de pedir autorização na mensagem final da etapa**.
- Cada etapa termina com: o que foi feito, o que ficou de fora e por quê, migrações para aplicar (em ordem), testes novos e total, JS de `/entrar`, e **o que o usuário precisa fazer** (contas, segredos, cliques).
- Fechamento da 2A: depois da IA-5, atualize `docs/relatorios/FASE-2A.md` e `docs/CONEXOES.md`, inclua o roteiro de produção (`docs/PRODUCAO-2A.md`) e liste, em ordem, tudo o que falta na nuvem (segredo `PROD_DB_URL`, migrações de homologação e produção, contas Google e Microsoft, secrets das funções, OAuth Server, extensões).
- Pendências já conhecidas que **não** fazem parte desta etapa: modelos de plano de trabalho, histórico da tarefa na tela, repetição e cópia de tarefa, arrastar no toque. Vão para `docs/BACKLOG.md`.
