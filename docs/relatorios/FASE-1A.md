# Relatório — Fase 1A

**Data:** 02/12/2026 · **Branch:** `fase-1a` (a partir de `main` em `47b65fe`) · **Executado por:** Claude (auditor), a pedido do usuário, no lugar do agente de programação.

## 1. Resumo

A Fase 1A está implementada:
- **Correções:** as 8 correções da auditoria da Fase 0.
- **Banco:** a sequência obrigatória de etapas do plano, com troca de status só por funções do banco; os comentários por campo; os convites; o envio, os ajustes, a homologação (que gera os prazos de relatório) e a duplicação de plano.
- **Motor:** o validador do plano em Python, com teste de paridade contra o SQL.
- **Telas:** as do pesquisador e as do coordenador.

Resultados:
- **Banco:** 97 testes pgTAP passam num Postgres 16 que imita o Supabase.
- **Motor:** 39 testes pytest passam, com 100% de cobertura.
- **Frontend:** 27 testes Vitest passam; lint, tipos e build estão limpos.
- **Navegador:** os testes de acessibilidade das páginas públicas passam.

O que **não** foi executado aqui, porque este ambiente não alcança o Supabase nem o CDN do Pyodide:
- o fluxo completo no navegador (T-FE-1A-05 a 08);
- o teste T-FE-05 da Fase 0.

Os dois ficam prontos para rodar no CI do GitHub, que sobe o Supabase local.

## 2. Checklist de aceite

### Correções da auditoria

| ID | Status | Evidência |
|---|---|---|
| C1 | OK | `20261202000001_audit_fixes.sql` usa `pg_trigger_depth()` no lugar da variável de sessão; testes C1a a C1c em `002_audit_fixes.test.sql` |
| C2 | OK | `revoke truncate, references, trigger` (inclusive para tabelas futuras) e triggers `BEFORE TRUNCATE` em `plan_versions` e `audit_log`; testes C2a a C2c. Antes da correção, confirmei que `authenticated` conseguia esvaziar `audit_log` |
| C3 | OK | `report_reviews_insert` exige `pr.researcher_id <> auth.uid()`; testes C3a e C3b |
| C4 | OK | Seed com `crypt('lab-local-123', …)`, aviso de "somente local", A2 com `due_day_of_month = 10` e o script `scripts/sql/limpar_seed_nuvem.sql` (**não executado**: o usuário revisa e roda) |
| C5 | OK | `registrar_heartbeat` com `search_path = ''`; teste C5 |
| C6 | OK | Restrição `work_plans_frequency_when_approved_chk`; testes C6a e C6b |
| C7 | OK | Relatório só em plano `APPROVED`; trigger `enforce_report_activity_same_plan`; testes C7a e C7b |
| C8 | OK | Status só por RPC (`20261202000002_phase1a_plan_workflow.sql`); testes T-DB-1A-01 e 02. O T-DB-07 antigo foi atualizado: agora a troca direta é filtrada pela RLS |

### Critérios da Fase 1A

| Critério | Status | Evidência |
|---|---|---|
| F1A-01 · C1 a C8 implementadas e testadas | OK | Tabela acima |
| F1A-02 · `supabase db reset` e `supabase test db` com Docker | **Parcial** | Rodaram em `scripts/pg-emulado/run.sh` (Postgres 16 imitando o Supabase). Falta a confirmação no CI (job `database`), com o Supabase 17 de verdade |
| F1A-03 · Engine | OK | ruff, mypy --strict e pytest com 100% de cobertura |
| F1A-04 · Frontend: lint, tsc, Vitest e build | OK | Saídas na seção 3 |
| F1A-05 · Playwright T-FE-1A-05 a 08 | **Parcial** | T-FE-1A-07a (páginas públicas) passou. Os testes de 05 a 08 que precisam de login estão escritos, mas foram **pulados** aqui por falta de Supabase acessível |
| F1A-06 · CI do pull request verde | **Pendente** | O repositório não pôde ser acessado desta sessão. Faça push da branch `fase-1a` e abra o PR |
| F1A-07 · Nada destrutivo na nuvem, nenhum seed na nuvem, nenhum segredo | OK | Nenhum comando foi rodado contra a nuvem |
| F1A-08 · README atualizado | OK | Seção "Fase 1A" do README |
| F1A-09 · Relatório completo | OK | Este documento |

## 3. Testes

| ID | Status | Observação |
|---|---|---|
| T-DB-C1 a C8 | Passou | `002_audit_fixes.test.sql` (13 testes) e `003_phase1a_workflow.test.sql` |
| T-DB-1A-01 a 11 | Passou | `003_phase1a_workflow.test.sql` (53 testes) |
| T-DB-1A-06 (paridade) | Passou | `004_validation_parity.test.sql` (7 fixtures), gerado a partir de `engine/tests/fixtures/planos` |
| T-DB-01 a 14 (Fase 0) | Passou | T-DB-07 reescrito para a nova regra |
| T-ENG-1A-01 a 12 | Passou | `engine/tests/test_validacao.py` |
| Paridade Python | Passou | As 7 fixtures, mais um teste que falha se o SQL gerado estiver desatualizado |
| T-FE-1A-01 | Passou | `cronograma.test.ts` |
| T-FE-1A-02 | Passou | `useAutosave.test.tsx` (agrupamento, modo offline e nova tentativa em 10 s, erro sem repetição) |
| T-FE-1A-03 | Passou | `auth.test.tsx` (inclui bloqueio de redirecionamento para fora do app) |
| T-FE-1A-04 | Passou | `invite.test.tsx` |
| Fumaça das 6 abas | Passou | `PlanTabs.test.tsx` (teste extra) |
| T-FE-1A-05, 06, 07b, 08 | Pulado | Precisam do Supabase. Vão rodar no job `e2e` do CI |
| T-FE-1A-07a | Passou | `/entrar`, `/cadastro` e `/recuperar-senha` sem violações graves (axe). O teste encontrou e corrigiu uma: o rótulo do link do logotipo |
| T-FE-05 (Fase 0) | Falhou aqui | O CDN do Pyodide (jsdelivr) está bloqueado neste ambiente, e o motor mostra "Erro". Passou na máquina do usuário na Fase 0; nada no worker mudou além da lista branca |

**Teste de mutação:** desliguei de propósito o trigger que protege o status do plano. Os testes 003 falharam, o que confirma que eles de fato detectam a regra quebrada.

### Saídas reais

```text
$ ./scripts/pg-emulado/run.sh
aplicando 20261201000001_core_schema_and_rls.sql
aplicando 20261201000002_heartbeat.sql
aplicando 20261202000001_audit_fixes.sql
aplicando 20261202000002_phase1a_plan_workflow.sql
aplicando seed.sql
supabase/tests/001_database.test.sql ........... ok
supabase/tests/002_audit_fixes.test.sql ........ ok
supabase/tests/003_phase1a_workflow.test.sql ... ok
supabase/tests/004_validation_parity.test.sql .. ok
All tests successful.
Files=4, Tests=97
Result: PASS

$ ruff check --config engine/pyproject.toml engine scripts
All checks passed!
$ mypy --config-file engine/pyproject.toml --strict engine scripts
Success: no issues found in 9 source files
$ pytest
Name                  Stmts   Miss Branch BrPart  Cover
engine/__init__.py        2      0      0      0   100%
engine/aderencia.py      81      0     38      0   100%
engine/api.py            96      0     18      0   100%
engine/prazos.py         79      0     34      0   100%
engine/validacao.py     123      0     68      0   100%
TOTAL                   381      0    158      0   100%
39 passed

$ npm run lint && npx tsc --noEmit        (sem saída: 0 erros)
$ npx vitest run
 Test Files  6 passed (6)
      Tests  27 passed (27)
$ npm run build
dist/assets/PlanEditorPage-*.js    21.50 kB │ gzip:   6.93 kB
dist/assets/index-*.js            675.11 kB │ gzip: 197.36 kB
✓ built

$ PLAYWRIGHT_CHANNEL=chrome npx playwright test
  ✓ T-FE-1A-07a  ✓ rotas protegidas → /entrar
  - T-FE-1A-05, 06, 07b/08 (pulados: sem Supabase)
  ✗ T-FE-05 (CDN do Pyodide bloqueado neste ambiente)
```

## 4. Versões fixadas (novas nesta fase)

| Pacote | Versão |
|---|---|
| `@tanstack/react-query` | 5.108.4 |
| `react-hook-form` | 7.92.0 |
| `zod` | 4.6.7 |
| `@hookform/resolvers` | 7.0.10 |
| `@axe-core/playwright` (dev) | 4.14.1 |
| Engine | 0.2.0 |

As demais versões continuam as da Fase 0. Os testes desta fase rodaram com Python 3.13 e Postgres 16; o CI usa Python 3.12 e o Supabase com Postgres 17.

## 5. Decisões tomadas

1. **Status só por RPC:** o trigger recusa mudança de `status` quando `current_user` é `authenticated` ou `anon`. As RPCs `security definer` rodam como o dono da função, por isso passam. O coordenador perdeu o UPDATE direto em `work_plans`.
2. **Prazos validados no servidor:** `approve_plan` recebe os prazos calculados pelo engine no navegador do coordenador e confere tudo antes de gravar (início, fim, buracos, sobreposição e vencimento dentro do período). A regra do calendário fica num lugar só, o Python.
3. **Validação em dois lugares:** `validate_plan_snapshot` (SQL) replica **só as regras de erro**. Avisos e completude ficam só no Python. A paridade é garantida pelas fixtures compartilhadas.
4. **RPC extra `my_memberships()`:** quem está com pedido pendente ainda não enxerga o projeto pela RLS, e a tela inicial precisa mostrar "aguardando aprovação em <projeto>".
5. **Convite pendente no `localStorage` (e não no `sessionStorage`), com validade de 24 h:** o link de confirmação de e-mail do Supabase abre uma aba nova, e o `sessionStorage` se perderia.
6. **Comentários:** o autor do comentário também pode marcar como resolvido (além do dono do plano). Ninguém comenta o próprio plano.
7. **Tipos do frontend escritos à mão** (`src/types/domain.ts`), porque a geração exige Docker. Recomendo gerar `database.ts` na próxima fase.
8. **Páginas internas carregadas sob demanda**, para a primeira tela ficar mais leve.
9. **Salvamento automático:** sem rede, tenta de novo a cada 10 s. Em outros erros (ex.: permissão), não fica repetindo.

## 6. Desvios da especificação

1. **Testes de banco:** rodaram num Postgres que imita o Supabase, e não com `supabase start` + Docker.
2. **Testes Playwright de fluxo:** foram escritos, mas não executados aqui.
3. **Persistência do convite pendente:** `localStorage` no lugar de `sessionStorage` (decisão 5).

## 7. Problemas conhecidos e limitações

- **Bundle principal:** 197 kB gzip (supabase-js, React, React Query, Zod). Dá para dividir mais numa fase futura.
- **Prazos curtos no fim da vigência:** um plano que termina numa terça gera um último prazo de 2 dias (achado B2). A regra de fusão fica para a Fase 1B.
- **Um coordenador por laboratório:** é o modelo atual (`coordinator_id`).
- **Edição simultânea:** a regra é "a última gravação vale". Na prática só o dono edita o plano.

## 8. Ações manuais pendentes para o usuário

1. Fazer push da branch `fase-1a` e abrir o PR para `main`. Conferir os jobs `database` e `e2e` no Actions.
2. Revisar e rodar `scripts/sql/limpar_seed_nuvem.sql` no SQL Editor do Supabase (remove as contas de teste da Fase 0).
3. Aplicar as migrações novas na nuvem com `supabase db push` (depois do CI verde).
4. No painel do Supabase, em **Authentication → URL Configuration**: definir o Site URL e acrescentar `/entrar` e `/nova-senha` nas Redirect URLs.

## 9. Perguntas para o usuário

1. Um laboratório pode ter mais de um coordenador? Hoje, não.
2. O revisor deve poder pedir ajustes ou só comentar? Hoje, só comenta; a decisão é do coordenador.

## 10. Arquivos principais adicionados

```text
supabase/migrations/20261202000001_audit_fixes.sql
supabase/migrations/20261202000002_phase1a_plan_workflow.sql
supabase/tests/002_audit_fixes.test.sql
supabase/tests/003_phase1a_workflow.test.sql
supabase/tests/004_validation_parity.test.sql      (gerado)
scripts/gerar_teste_paridade.py
scripts/pg-emulado/{bootstrap.sql,run.sh}
scripts/sql/limpar_seed_nuvem.sql
engine/engine/validacao.py
engine/tests/test_validacao.py
engine/tests/fixtures/planos/*.json                (7)
frontend/src/components/ui.tsx
frontend/src/features/auth/*                       (contexto, rotas protegidas, 4 telas)
frontend/src/features/invites/*                    (convite pendente, página do convite)
frontend/src/features/onboarding/StartPage.tsx
frontend/src/features/lab/*                        (laboratório, projetos, membros, convites)
frontend/src/features/home/*                       (início por papel, novo plano)
frontend/src/features/plans/*                      (editor 6 abas, autosave, cronograma, verificação, visualização, revisão, homologação)
frontend/tests/e2e/{helpers.ts,acessibilidade.spec.ts,fluxo-fase1a.spec.ts}
docs/auditoria/AUDITORIA-FASE-0.md
docs/prompts/PROMPT-FASE-1A.md
```

---

## Adendo — papéis de supervisão (02/12/2026)

Decisões do usuário depois da Fase 1A: o laboratório tem coordenador e vice; o coordenador pode designar uma pessoa mais experiente para orientar outra (ex.: pós-doc → IC); e o revisor tem liberdade total de revisão.

**Interpretação aplicada** (`20261202000003_vice_mentors_supervision.sql`):

| Papel | Pode |
|---|---|
| Coordenador(a) titular | Tudo no laboratório; é o único que define coordenador e vice |
| Vice-coordenador(a) (`laboratories.vice_coordinator_id`) | Os mesmos poderes da coordenação (projetos, convites, membros, orientações, planos) |
| Revisor(a) do projeto | Sobre os planos e relatórios do projeto: ver, comentar, pedir ajustes, homologar, mudar status, validar relatórios. **Não** administra convites, membros nem projetos |
| Orientador(a) designado(a) (`mentorships`) | Os mesmos poderes de revisão, mas só sobre os planos e relatórios do(a) orientando(a) naquele projeto. Perde o acesso se deixar de ser membro ativo |
| Qualquer pessoa | Não supervisiona o próprio plano |

A regra fica numa função só, `can_supervise_plan`. Ela é usada por `can_view_plan`, pelas RPCs `request_plan_revision`, `approve_plan` e `set_plan_status` e pelas políticas de `field_comments` e `report_reviews`. O frontend pergunta ao banco por meio de `my_plan_permissions(plan)` e `supervised_plan_ids()`.

**Telas novas:**
- aba "Orientações" no projeto (designar e encerrar);
- escolha da vice na página do laboratório (só a coordenação titular altera);
- cartão "Mudar a situação do plano" (suspender, retomar, concluir ou cancelar, com motivo);
- seção "Planos que você acompanha" no início.

**Testes:**
- `005_supervision_roles.test.sql`: 24 testes;
- T-DB-1A-03c ajustado: quem é barrado agora é um colega sem orientação designada, porque o revisor passou a poder homologar.

Total: **121 testes pgTAP**, todos passando no Postgres emulado. Frontend: lint, tipos, 27 testes Vitest e build passam.

**Pendências:** os testes de navegador para orientação e vice ainda não existem. A regra está coberta pelos testes de banco.
