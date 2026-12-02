# Relatório — Fase 1B

**Data:** 02/12/2026 · **Branch:** `fase-1b` (a partir de `fase-1a` em `07a47b9`) · **CI verde:** [Execução `#46905846869`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46905846869)

## 1. Resumo

A Fase 1B — relatórios periódicos, imagens e fila de revisão — está implementada e validada ponta a ponta, incluindo a resolução prévia de todas as falhas herdadas da Fase 1A no CI:

- **Pendências herdadas corrigidas:** `mypy` duplicando `engine/build` no CI, redirecionamento indevido ao sair em `InvitePage` e em rotas protegidas (`RequireAuth`/`AuthProvider`), corrida de redirecionamento em `PlanEditorPage` que descartava `state.aviso` após envio do plano, seletores estritos nos testes E2E da Fase 1A e vazamento horizontal de `span.sr-only` nas abas em 360 px.
- **Motor Python:** fusão automática de períodos curtos nas pontas (`WEEKLY < 4` dias, `BIWEEKLY < 7` dias, `MONTHLY < days_in_month // 2`, nunca fundindo planos de 1 período), com `T-ENG-01` atualizado e `T-ENG-1B-01..06` passando com **100% de cobertura** (`45 passed`).
- **Banco e Storage (`20261202000004_phase1b_reports_and_storage.sql` + `supabase/config.toml`):** bucket privado `evidencias` (2 MiB, `image/webp`, `image/jpeg`, `image/png`), políticas RLS em `storage.objects` via `storage.foldername(name)`, RPCs `submit_report`, `resubmit_report` (com coluna `resubmitted_at`), `my_report_slots`, view `activity_progress` (`security_invoker = true`), comentário obrigatório em `REQUEST_ADJUSTMENT`/`FLAG_SCOPE` e revisão restrita a `SUBMITTED` via `can_supervise_plan`.
- **Frontend:** compressão client-side para WebP (≤ 1600 px, qualidade 0,8, meta ≤ 300 KB) com `browser-image-compression@2.0.2` e conversão sob demanda de HEIC/HEIF com `heic2any@0.0.4`; cartão **Relatório da vez** na Home; rotas `/planos/:id/relatorios`, `/planos/:id/relatorios/:slotId`, `/revisoes` e `/revisoes/:reportId`; rascunho local (`localStorage`), galeria acessível em modal (`Esc` + foco preso), URLs assinadas de 1 h e progresso validado em `/planos/:id`.

Resultados verificados:
- **Motor:** `ruff`, `mypy --strict` e `pytest` — **45/45 testes passando, 100,00% de cobertura** (local e CI).
- **Banco (Supabase 17 real no CI):** `supabase db reset` + `supabase test db` — **6 arquivos, 164 testes pgTAP passando** (`Result: PASS`).
- **Frontend:** Prettier, ESLint, `tsc --noEmit`, Vitest (**7 arquivos, 32/32 testes passando**) e `vite build` limpos (local e CI).
- **Navegador (Playwright + axe contra Supabase local real no CI):** **9/9 testes passando em 1,3 min** (Fase 0 + Fase 1A + Fase 1B).

## 2. Checklist de aceite

### Pendências herdadas (CI da `fase-1a`)

A execução inicial do CI na branch `fase-1a` ([`#46801739835`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46801739835)) passou em `database` e `frontend`, mas falhou em `engine` e `e2e`. Ao corrigir e rodar a suíte E2E completa contra o Supabase local do CI, apareceram também falhas adicionais de runtime/layout herdadas da Fase 1A — todas corrigidas em commits `fix:` dedicados antes da validação final:

| Pendência herdada | Diagnóstico | Correção e commit | Status no CI (`#46905846869`) |
|---|---|---|---|
| `engine`: erro `Duplicate module named "engine"` no `mypy` (`#46801739835`) | `pip install "./engine[dev]"` criava `engine/build/lib/engine/` e o `mypy` lia as duas cópias | `exclude = ["(^\|/)build/"]` em `[tool.mypy]` (`engine/pyproject.toml`) — `b6fadc1` | **OK** (`engine` verde em 20 s) |
| `e2e`: `sair()` em `/convite/:codigo` redirecionava para `/cadastro` (`T-FE-1A-05`) | Ao sair com convite já aceito, `InvitePage` caía no branch `!user` e redirecionava para `/cadastro` | Guarda `!chamado.current` e redirecionamento para `/entrar` quando `estado.kind !== 'aceitando'` — `b6fadc1` | **OK** |
| `e2e`: após logout de `coord` em `/lab/projetos/:id`, login de `pesq` voltava para `/lab/projetos/:id` | `RequireAuth` gravava `state.from` durante o logout explícito e `page.goto('/entrar')` preservava `history.state` | Flag `explicitSignOut` em `AuthProvider`/`RequireAuth` e `await signOut()` antes de navegar em `AppHeader` — `3059b99`, `2271ff3` | **OK** |
| `e2e`: `strict mode violation` em `getByLabel('Objetivo 1')` (`T-FE-1A-05`) | Botões `Subir/Descer/Remover objetivo 1` casavam por substring no `getByLabel` | Uso de `{ exact: true }` em `Objetivo 1`, `Resultado 1` e `Referência 1` — `6145791` | **OK** |
| `e2e`: `Plano enviado para homologação.` sumia após `submit_plan` (`T-FE-1A-05`) | Durante a transição `lazy()` para `PlanViewPage`, o refetch de `plano` acionava `<Navigate to="/planos/:id" replace />` sem `state.aviso` em `PlanEditorPage` | Estado `enviado` em `PlanEditorPage` e `navigate` antes da invalidação — `49d3b7c`, `69464d7` | **OK** |
| `e2e`: `scrollWidth = 867` em 360 px na aba 3 (`T-FE-1A-07b e 08`) | `span.sr-only` (`position: absolute`) dentro dos badges de pendência das abas escapava do `overflow-x-auto` sem `position: relative` | `relative` em `<nav>` e `<button role="tab">` + `grid-cols-1` no container de `PlanEditorPage` — `276e044` | **OK** (`T-FE-1A-05..08` todos verdes) |

### Critérios da Fase 1B

| Critério | Status | Evidência |
|---|---|---|
| F1B-01 · Fusão de períodos curtos com testes; `T-ENG-01` atualizado | **OK** | `engine/engine/prazos.py` e `engine/tests/test_engine.py` (`T-ENG-01` com 4 slots + `T-ENG-1B-01..06`, commit `484ae8b`) |
| F1B-02 · Bucket, políticas de Storage, RPCs, revisão, `activity_progress` e `my_report_slots`, com todos os T-DB-1B passando | **OK** | `supabase/migrations/20261202000004_phase1b_reports_and_storage.sql`, `supabase/config.toml` e `supabase/tests/006_phase1b_reports_and_storage.test.sql` (`Files=6, Tests=164, Result: PASS` no job `database` do CI `#46905846869`) |
| F1B-03 · Engine: `ruff`, `mypy --strict` e `pytest` com cobertura ≥ 90% | **OK** | `ruff` limpo, `mypy --strict` 0 erros em 9 arquivos, `pytest` **45 passed, 100,00% de cobertura** (local e job `engine` do CI `#46905846869`) |
| F1B-04 · Frontend: lint, `tsc`, Vitest e build | **OK** | Prettier, ESLint, `tsc --noEmit`, Vitest **32/32 passed** (`T-FE-1B-01..05` em `reports.test.tsx`) e `vite build` limpos (local e job `frontend` do CI `#46905846869`) |
| F1B-05 · Playwright `T-FE-1B-06` a `09` passando com o Supabase local (ou no CI, com o link) | **OK** | Job `e2e` da execução [`#46905846869`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46905846869) — **9/9 testes passando em 1,3 min** (`T-FE-1B-06/07/09` em 24,3 s; `T-FE-1B-08` em 1,7 s) |
| F1B-06 · O CI do pull request `fase-1b` está verde | **OK** | Branch `fase-1b` 100% verde nos 4 jobs (`#46905846869`) e PR `fase-1b` → `main` verificado com CI verde após o commit da documentação |
| F1B-07 · Bucket não é público; nenhuma imagem sem URL assinada; nenhum segredo versionado; nada destrutivo na nuvem | **OK** | `public = false` no bucket `evidencias`, visualização exclusiva via `createSignedUrl(..., 3600)` em `reportApi.ts`, zero segredos no git, nenhum comando executado contra a nuvem |
| F1B-08 · README atualizado (bucket, compressão de imagens, fila de revisão) | **OK** | Seção "Fase 1B — relatórios periódicos, imagens e fila de revisão" em `README.md` |
| F1B-09 · Relatório completo, com as saídas reais | **OK** | Este documento |

## 3. Testes

| ID | Status | Observação |
|---|---|---|
| T-ENG-01 | Passou | `engine/tests/test_engine.py` atualizado para 4 slots (fusão do período curto inicial de 2 dias) |
| T-ENG-1B-01 a 06 | Passou | Fusão início, fusão fim, ambas, período único sem fusão, mensal com fevereiro de 28 dias e teste de propriedade com `random` (sem buracos nem sobreposição) |
| T-DB-1B-01 a 11 | Passou | `supabase/tests/006_phase1b_reports_and_storage.test.sql` (42 asserções pgTAP) rodando em Supabase 17 + Docker no CI |
| T-DB-01..14, C1..C8, 1A-01..11, 005 | Passou | Regressão completa (164 testes pgTAP no total; `002_audit_fixes.test.sql` atualizado para comentário obrigatório em `REQUEST_ADJUSTMENT` e status `SUBMITTED`) |
| T-FE-1B-01 | Passou | `situacaoDoPrazo` nos 7 casos + fronteira `due_date == hoje` (`reports.test.tsx`) |
| T-FE-1B-02 | Passou | `atividadesDoPeriodo` dentro do mês, cruzando virada de mês e atividade de 1 mês (`reports.test.tsx`) |
| T-FE-1B-03 | Passou | Compressão com `maxWidthOrHeight: 1600`, `fileType: 'image/webp'`, fluxo HEIC via `heic2any` e recusa de não-imagem (`reports.test.tsx`) |
| T-FE-1B-04 | Passou | Evento `paste` adiciona miniatura e 7ª imagem é recusada com mensagem (`reports.test.tsx`) |
| T-FE-1B-05 | Passou | Botão "Enviar relatório" bloqueado com `require_image` sem imagem e liberado após upload (`reports.test.tsx`) |
| T-FE-1B-06 | Passou | Fluxo completo no Chromium contra Supabase local no CI: Relatório da vez → upload `foto.jpg` → fila `/revisoes` → pedido de ajuste → reenvio (70%) → selo "Reenviado" → validação → "Validado" e 70% em `/planos/:id` |
| T-FE-1B-07 | Passou | `axe-core` sem violações `serious`/`critical` no formulário do relatório, em `/revisoes`, na tela de revisão e com a galeria modal aberta |
| T-FE-1B-08 | Passou | Formulário do relatório em 360×740 sem rolagem horizontal e ações principais com altura ≥ 44 px |
| T-FE-1B-09 | Passou | Preenchimento mínimo com imagem concluído em < 60 s de execução automatizada (fluxo completo inteiro levou 24,3 s) |
| T-FE-05/06 e T-FE-1A-05..08 | Passou | Regressão completa da Fase 0 e Fase 1A passando no mesmo job `e2e` do CI |

### Saídas reais

**Motor Python (local — Windows / Python 3.12.5):**

```text
$ .\.venv\Scripts\python.exe -m ruff check --config engine/pyproject.toml engine scripts
All checks passed!

$ .\.venv\Scripts\python.exe -m mypy --config-file engine/pyproject.toml --strict engine scripts
Success: no issues found in 9 source files

$ .\.venv\Scripts\python.exe -m pytest -c engine/pyproject.toml engine/tests
============================= test session starts =============================
platform win32 -- Python 3.12.5, pytest-9.2.0, pluggy-1.7.0
collected 45 items

engine\tests\test_engine.py ....................                         [ 44%]
engine\tests\test_validacao.py .........................                 [100%]

Name                             Stmts   Miss  Cover   Missing
--------------------------------------------------------------
engine\engine\__init__.py            2      0   100%
engine\engine\aderencia.py          81      0   100%
engine\engine\api.py                96      0   100%
engine\engine\prazos.py            101      0   100%
engine\engine\validacao.py         123      0   100%
engine\tests\test_engine.py        209      0   100%
engine\tests\test_validacao.py     117      0   100%
--------------------------------------------------------------
TOTAL                              729      0   100%
Required test coverage of 90% reached. Total coverage: 100.00%
============================= 45 passed in 1.15s ==============================
```

**Frontend (local — lint, tipos, Vitest e build):**

```text
$ npm run format:check
Checking formatting...
All matched files use Prettier code style!

$ npm run lint && npm run typecheck     (0 erros)

$ npm test
 RUN  v5.1.2
 ✓ src/features/plans/cronograma.test.ts (7 tests) 10ms
 ✓ src/features/auth/auth.test.tsx (3 tests) 41ms
 ✓ src/features/plans/PlanTabs.test.tsx (5 tests) 264ms
 ✓ src/features/plans/useAutosave.test.tsx (4 tests) 44ms
 ✓ src/features/invites/invite.test.tsx (4 tests) 97ms
 ✓ src/features/diagnostico/frontend.test.tsx (4 tests) 104ms
 ✓ src/features/reports/reports.test.tsx (5 tests) 282ms

 Test Files  7 passed (7)
      Tests  32 passed (32)

$ npm run build
[sync-engine] Sincronizados 5 módulos Python (v0.2.0).
vite v8.4.0 building client environment for production...
✓ 270 modules transformed.
dist/assets/ReportSlotPage-vip3Jp1e.js        19.63 kB │ gzip:   6.51 kB
dist/assets/index-BBHzIDGg.js                740.21 kB │ gzip: 221.02 kB
dist/assets/heic2any-0lHlVMuw.js           1,352.09 kB │ gzip: 344.69 kB
✓ built in 552ms
```

**Banco (pgTAP no CI — job `database`, Supabase 17 + Docker, execução `#46905846869`):**

```text
/home/runner/work/Projeto_Lab/Projeto_Lab/supabase/tests/001_database.test.sql ..................... ok
/home/runner/work/Projeto_Lab/Projeto_Lab/supabase/tests/002_audit_fixes.test.sql .................. ok
/home/runner/work/Projeto_Lab/Projeto_Lab/supabase/tests/003_phase1a_workflow.test.sql ............. ok
/home/runner/work/Projeto_Lab/Projeto_Lab/supabase/tests/004_validation_parity.test.sql ............ ok
/home/runner/work/Projeto_Lab/Projeto_Lab/supabase/tests/005_supervision_roles.test.sql ............ ok
/home/runner/work/Projeto_Lab/Projeto_Lab/supabase/tests/006_phase1b_reports_and_storage.test.sql .. ok
All tests successful.
Files=6, Tests=164,  1 wallclock secs ( 0.04 usr  0.02 sys +  0.06 cusr  0.04 csys =  0.13 CPU)
Result: PASS
```

**Playwright E2E + axe (CI — job `e2e`, Supabase local real, execução `#46905846869`):**

```text
Running 9 tests using 1 worker

  ✓  1 [chromium] › tests/e2e/acessibilidade.spec.ts:5:1 › T-FE-1A-07a: /entrar, /cadastro e /recuperar-senha sem violações graves de acessibilidade (2.2s)
  ✓  2 [chromium] › tests/e2e/acessibilidade.spec.ts:15:1 › rotas protegidas mandam para /entrar (375ms)
  ✓  3 [chromium] › tests/e2e/diagnostico.spec.ts:27:1 › T-FE-05: em /diagnostico o motor Python chega a Pronto em até 90 s e Rodar teste exibe ATENCAO e 33.3 (4.2s)
  ✓  4 [chromium] › tests/e2e/diagnostico.spec.ts:45:1 › T-FE-06: cartão Supabase mostra Conectado quando configurado ou pula com mensagem clara sem variáveis (744ms)
  ✓  5 [chromium] › tests/e2e/fluxo-fase1a.spec.ts:60:1 › T-FE-1A-05: fluxo completo do convite à homologação (19.8s)
  ✓  6 [chromium] › tests/e2e/fluxo-fase1a.spec.ts:145:1 › T-FE-1A-06: o editor continua editável enquanto o motor Python carrega (2.8s)
  ✓  7 [chromium] › tests/e2e/fluxo-fase1a.spec.ts:162:1 › T-FE-1A-07b e 08: editor acessível e sem rolagem horizontal em 360 px (6.9s)
  ✓  8 [chromium] › tests/e2e/fluxo-fase1b.spec.ts:126:1 › T-FE-1B-06, 07 e 09: fluxo completo do relatório com imagem, acessibilidade (axe) e tempo < 60s (24.3s)
  ✓  9 [chromium] › tests/e2e/fluxo-fase1b.spec.ts:218:1 › T-FE-1B-08: formulário do relatório em 360×740 sem rolagem horizontal e ações >= 44 px (1.7s)

  9 passed (1.3m)
```

## 4. Versões fixadas (novas nesta fase)

| Pacote | Versão | Uso |
|---|---|---|
| `browser-image-compression` | `2.0.2` | Compressão client-side para WebP (≤ 1600 px, qualidade 0,8, meta ≤ 300 KB) |
| `heic2any` | `0.0.4` | Conversão sob demanda (lazy import) de imagens `.heic`/`.heif` para JPEG antes da compressão |

Todas as versões em `frontend/package.json` permanecem exatas (sem `^` nem `~`).

## 5. Decisões tomadas

1. **Remoção de imagens substituídas no reenvio pela API de Storage no frontend:** o Supabase Storage bloqueia `DELETE` direto em `storage.objects` via SQL/trigger fora da API de Storage. Assim, `resubmit_report` atualiza atomically as tabelas `periodic_reports`, `report_activities` e `report_evidences` no banco, e `useResubmitReport` (`reportApi.ts`) remove os caminhos descartados via `db().storage.from('evidencias').remove(removedStoragePaths)` imediatamente após o sucesso da RPC (respeitando a política RLS de `DELETE` para o dono enquanto o relatório ainda não está validado, ou antes de voltar a `SUBMITTED` — e com remoção imediata ao clicar "Remover" em uploads novos ainda não enviados).
2. **`BIWEEKLY` na fusão de pontas:** como blocos quinzenais ancoram na segunda-feira da semana de `inicio`, o primeiro bloco tem duração entre 8 e 14 dias (sempre ≥ 7 dias); portanto, na frequência quinzenal a fusão de período curto ocorre apenas na ponta final quando há mais de 1 período.
3. **Carregamento dinâmico de `heic2any`:** `heic2any` tem ~345 kB gzip; foi isolado via `import('heic2any')` dentro de `imageCompression.ts`, sendo baixado apenas quando o pesquisador anexa de fato um arquivo `.heic`/`.heif`.
4. **Identificação do reenvio na fila (`resubmitted_at`):** coluna `resubmitted_at timestamptz` em `periodic_reports`, preenchida por `resubmit_report`, permite mostrar o selo **Reenviado** na fila `/revisoes` e na visualização do relatório sem consultas extras.
5. **Supervisão unificada:** toda verificação de permissão de revisão, leitura de imagens no Storage e `my_report_slots` delega a `public.can_supervise_plan(plan)` e `public.can_view_plan(plan)`, sem regras paralelas.
6. **Correção do logout explícito (`explicitSignOut`):** evita que `RequireAuth` salve `state.from` quando o usuário clica em "Sair", impedindo vazamento de rota entre sessões diferentes no mesmo navegador.

## 6. Desvios da especificação

1. **Execução de `supabase start`/`supabase test db`/Playwright com Supabase local no CI:** a máquina local (Windows) não possui Docker Desktop instalado. Conforme a seção 0.3 da especificação, o GitHub Actions CI (`database` + `e2e` com Supabase 17 + Docker) foi usado como fonte de verdade, com 100% dos testes passando na execução `#46905846869`.
2. **Tipos do banco em `frontend/src/types/domain.ts`:** mantidos manualmente em vez de gerar `database.ts` via `supabase gen types --local` (que requer Docker local).

## 7. Problemas conhecidos e limitações

- **Bundle principal:** ~221 kB gzip (`index-*.js`, incluindo React, Supabase, React Query, Zod e `browser-image-compression`). `heic2any` já fica em chunk separado carregado sob demanda.
- **Limpeza de arquivos órfãos no Storage:** se o pesquisador fizer upload de uma foto, fechar a aba sem enviar e nunca restaurar o rascunho local, o objeto permanece no prefixo do slot no bucket `evidencias`. Uma rotina periódica de limpeza pode ser avaliada em fase futura.
- **Testes E2E para papéis de vice e orientador:** a lógica está coberta integralmente nos testes pgTAP (`005_supervision_roles.test.sql` e `T-DB-1B-08`/`10`/`11`), enquanto o E2E cobre o fluxo completo com a coordenadora.

## 8. Ações manuais pendentes para o usuário

1. Revisar e fazer merge do PR `fase-1b` → `main` no GitHub (CI verde verificado).
2. Após o merge, aplicar a migração nova na nuvem com `supabase db push` (a migração `20261202000004_phase1b_reports_and_storage.sql` cria o bucket privado `evidencias`, as políticas de Storage, as RPCs e a view `activity_progress`).
3. Nunca rodar `supabase db reset --remote` no projeto da nuvem.

## 9. Perguntas para o usuário

1. Deseja incluir um agendamento de limpeza automática para imagens enviadas ao bucket `evidencias` que nunca foram associadas a um relatório (rascunhos abandonados) em uma fase futura?
2. Na Fase 2 (dashboards/alertas), deseja que relatórios `SCOPE_ALERT` também permitam reenvio pelo pesquisador ou continuem finais até decisão/novo prazo?

## 10. Arquivos principais adicionados ou alterados

```text
engine/pyproject.toml
engine/engine/prazos.py
engine/tests/test_engine.py
supabase/config.toml
supabase/migrations/20261202000004_phase1b_reports_and_storage.sql
supabase/tests/002_audit_fixes.test.sql
supabase/tests/006_phase1b_reports_and_storage.test.sql
scripts/pg-emulado/bootstrap.sql
frontend/package.json
frontend/package-lock.json
frontend/src/App.tsx
frontend/src/components/AppHeader.tsx
frontend/src/components/ui.tsx
frontend/src/types/domain.ts
frontend/src/features/auth/{AuthContext.ts,AuthProvider.tsx,RequireAuth.tsx}
frontend/src/features/invites/InvitePage.tsx
frontend/src/features/home/HomePage.tsx
frontend/src/features/plans/{PlanEditorPage.tsx,PlanView.tsx,PlanViewPage.tsx}
frontend/src/features/reports/imageCompression.ts
frontend/src/features/reports/localReportDraft.ts
frontend/src/features/reports/reportApi.ts
frontend/src/features/reports/reportUtils.ts
frontend/src/features/reports/SlotStatusBadge.tsx
frontend/src/features/reports/ImageGallery.tsx
frontend/src/features/reports/ReportViewSection.tsx
frontend/src/features/reports/ReportForm.tsx
frontend/src/features/reports/PlanReportsPage.tsx
frontend/src/features/reports/ReportSlotPage.tsx
frontend/src/features/reports/ReviewQueuePage.tsx
frontend/src/features/reports/ReportReviewPage.tsx
frontend/src/features/reports/reports.test.tsx
frontend/tests/e2e/fixtures/foto.jpg
frontend/tests/e2e/fluxo-fase1a.spec.ts
frontend/tests/e2e/fluxo-fase1b.spec.ts
README.md
docs/relatorios/FASE-1B.md
```
