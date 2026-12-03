# Relatório — Fase 1C

**Data:** 02/12/2026 · **Branch:** `fase-1c` (a partir de `main` em `3b4fd8f`, após merge do PR #1 da `fase-1b`)

**Execuções de CI verdes por bloco:**
- **Pendências herdadas (`fase-1b` pós-auditoria):** [Execução `#46928871595`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46928871595) (`engine`, `frontend`, `database`, `e2e` — 100% verde)
- **Bloco A (múltiplos laboratórios, níveis, convites em escala, perfil, prazos no servidor e fuso):** [Execução `#46934411070`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46934411070) (`engine`, `frontend`, `database`, `e2e` — 100% verde)
- **Bloco B (medições, `pilot_facts`, `metricas_piloto`, opinião, erros, termos e `/admin`):** [Execução `#46992588040`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46992588040) (`engine`, `frontend`, `database`, `e2e` — 100% verde)
- **Bloco C (compressão, bundle, robô de storage, carga de 150 bolsistas, CSP, workflow de migrações e `PILOTO.md`):** [Execução `#47001362835`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47001362835) (`engine`, `frontend`, `database`, `perf`, `e2e` — 100% verde)

---

## 1. Resumo

A **Fase 1C — Pronto para um piloto real (vários laboratórios, 150 bolsistas, todos os níveis)** foi implementada e validada sequencialmente nos Blocos A, B e C, com CI 100% verde ao fim de cada bloco:

- **Bloco A (`20261204000001_phase1c_block_a.sql` + frontend):** níveis acadêmicos (`IC`, `Mestrado`, `Doutorado`, `Pós-doc`, `Outro`) obrigatórios no cadastro e exibidos/filtrados em todo o app; vários laboratórios por usuário (`/lab` seletor, `/lab/:labId`, home agrupada e `"Meus orientandos"`); convites em escala (`auto_approve`, até 500 usos, QR code SVG sem rede externa via `uqr@0.1.3`, `revoke_invite`, `approve_pending_members`); gestão de membros exclusivamente via RPCs `security definer` (sem `UPDATE` direto em `memberships`); `/perfil` com Lattes, troca de senha, `leave_project` e aviso de nível na orientação; `generate_plan_slots` no servidor com 400 casos de paridade Python×SQL, `approve_plan` sem `p_slots` e prévia por `preview_plan_slots` quando o Pyodide está bloqueado/lento; listas paginadas/filtradas (`review_queue_page`) e fuso do laboratório (`laboratories.timezone`, `plan_today`).
- **Bloco B (`20261204000002_phase1c_block_b.sql` + `engine/piloto.py` + frontend):** cronômetro ativo de preenchimento (`compose_seconds` 1..7200 s, pausando em `visibilitychange`) e `editor_last_tab` (1..6); `pilot_facts` + `metricas_piloto` + `/lab/:labId/piloto` com cartões de meta, tabelas por nível/pesquisador e exportação CSV (BOM UTF-8 + `;`); `app_feedback` (`send_feedback`, limite 20/h) e `client_errors` (`log_client_error`, limite 30/h), diálogo acessível `"Dar opinião"` e `ErrorBoundary`; `/termos`, `/privacidade` (`2026-12`), `accept_terms` e bloqueio de acesso sem aceite; painel agregado `/admin` (`platform_admins`, `platform_overview`, `platform_feedback`, `platform_errors`) sem leitura de conteúdo de relatórios ou planos.
- **Bloco C (`20261204000003_phase1c_perf_indexes.sql` + scripts + workflows + docs):** compressão WebP reduzida para 1280 px / q=0,75 / meta ≤ 150 KB (com retry único em q=0,6) e carregamento sob demanda de `browser-image-compression`; chunk principal reduzido de **228,69 kB → 24,85 kB gzip**; `scripts/storage_robo.py` + `scripts/tests/test_storage_robo.py` + `robo-diario.yml` (backup incremental 8d, retenção 35d, limpeza de órfãs > 7d e `client_errors` > 90d, alerta diário de uso > 70% e Supabase CLI fixo em `3.5.0`); gerador de carga de 150 bolsistas (`scripts/carga/gerar_carga.sql`) + job `perf` (≤ 150 ms) com todas as 7 consultas entre **0,72 ms e 15,86 ms**; cabeçalhos de segurança + CSP em `frontend/vercel.json` e `vite.config.ts` validados em `csp.spec.ts`; workflow de migrações de dois ambientes `.github/workflows/aplicar-migracoes.yml` e checklist completo em [`docs/PILOTO.md`](../PILOTO.md).

---

## 2. Pendências herdadas (`fase-1b` pós-auditoria)

Antes de iniciar a Fase 1C, conferimos o CI da branch `fase-1b` após os commits da auditoria (`957971c`, `4472265`, `d82a88a`):

- **Execução:** [`#46928871595`](https://github.com/TYeshua/Projeto_Lab/actions/runs/46928871595)
- **Resultado:** **4/4 jobs verdes** (`engine`, `frontend`, `database` incluindo `007_phase1b_audit.test.sql` e `e2e` sem nenhuma quebra de fluxo).
- O PR #1 (`fase-1b` → `main`) foi mesclado em `3b4fd8f`, e a branch `fase-1c` foi criada a partir de `main`.
- Durante o Bloco C, ao rodar a suíte `database` na virada de dia UTC (`00:06 UTC` = `21:06` em Belém), identificamos que o teste legado `006_phase1b_reports_and_storage.test.sql` criava o slot corrente com `current_date` (UTC) em vez de `public.plan_today(...)`; o teste foi corrigido em `4ac6c16` para ficar imune à virada de fuso horário.

---

## 3. Bundle e tamanho das imagens (antes e depois — Bloco C1)

### 3.1 Bundle de produção (`npm run build` / Vite 8.4.0)

| Artefato | Antes do C1 (fim do Bloco B, `e8bf50c`) | Depois do C1 (`4ac6c16`) | Variação |
|---|---|---|---|
| **Chunk principal (`index-*.js`)** | **767,29 kB │ 228,69 kB gzip** | **85,71 kB │ 24,85 kB gzip** | **−89,1% gzip** (meta ≤ 200 kB gzip atingida com folga) |
| `browser-image-compression-*.js` | Embutido no chunk principal | **51,91 kB │ 19,86 kB gzip** (carregado sob demanda no upload) | Removido do carregamento inicial |
| `vendor-react-*.js` | Embutido no chunk principal | 284,38 kB │ 89,09 kB gzip | Cache separado de longa duração |
| `vendor-supabase-*.js` | Embutido no chunk principal | 218,88 kB │ 56,77 kB gzip | Cache separado de longa duração |
| `vendor-forms-*.js` | Embutido no chunk principal | 125,24 kB │ 38,44 kB gzip | Cache separado de longa duração |
| `heic2any-*.js` | 1.352,09 kB │ 344,69 kB gzip (lazy) | 1.352,09 kB │ 344,69 kB gzip (lazy) | Inalterado (só carrega para `.heic`/`.heif`) |

### 3.2 Compressão de imagens (`imageCompression.ts`)

| Parâmetro / Cenário | Antes (Fase 1B) | Depois (Fase 1C — C1) |
|---|---|---|
| Lado maior (`maxWidthOrHeight`) | 1600 px | **1280 px** |
| Formato e qualidade inicial | WebP · qualidade `0,80` | **WebP · qualidade `0,75`** |
| Meta máxima por imagem (`maxSizeMB`) | `0,30` (≤ 300 KB) | **`0,15` (≤ 150 KB)** |
| Segunda passada automática | Inexistente | **Refaz 1 vez com qualidade `0,60` se resultado > 150 KB** |
| Projeção de consumo no piloto (150 bolsistas × 3 fotos/sem × 26 sem = 11.700 fotos) | ~3,5 GB (estoura 1 GB em ~7 semanas) | **≤ 1,75 GB no teto (média típica ~70–90 KB ≈ 0,8–1,0 GB em 6 meses)** + limpeza semanal de órfãs |
| Fixture E2E (`tests/e2e/fixtures/foto.jpg`: 1.887 bytes) | Convertida para WebP ≤ 300 KB | Convertida para WebP ≤ 150 KB (retry 180 KB → 120 KB validado em `T-FE-1C-C1`) |

---

## 4. Desempenho com 150 bolsistas (Bloco C3 — `perf` no CI `#47001362835`)

Carga gerada em banco local por `scripts/carga/gerar_carga.sql`: **10 laboratórios** (Lab 1 com **40 bolsistas**), **30 projetos**, **150 bolsistas** nos 5 níveis, **150 planos homologados**, **3.900 prazos semanais**, **3.000 relatórios** (80% `VALIDATED`, 10% `NEEDS_ADJUSTMENT`, 10% `SUBMITTED`), **3.000 evidências** e **2.700 revisões**.

Medições com papel `authenticated` e JWT da coordenação do Lab 1 (40 bolsistas) — exceto `platform_overview`, executada como administrador da plataforma — em mediana de 5 execuções após aquecimento (`supabase/tests/perf/001_carga.test.sql`, job `perf` do CI):

| Consulta | Antes (row-by-row, `#46998279751`) | Depois (set-based + índices, `#47001362835`) | Limite | Índices / otimização aplicados (`20261204000003`) |
|---|---|---|---|---|
| 1. Fila de revisão (`review_queue_page` filtrada) | 150,35 ms | **3,13 ms** | ≤ 150 ms | `idx_periodic_reports_status_plan_sub`, `idx_laboratories_coord_vice` e CTE `sup as materialized` via `supervised_plan_ids()` |
| 2. `my_report_slots` | 1,03 ms | **0,74 ms** | ≤ 150 ms | `idx_report_slots_plan_due (plan_id, due_date)` |
| 3. `supervised_plan_ids` | 73,45 ms | **0,72 ms** | ≤ 150 ms | Reescrita set-based (`UNION` de coord/vice, revisor ativo e orientador ativo) + `idx_work_plans_project_status_upd`, `idx_memberships_user_active_project`, `idx_mentorships_mentor_project_mentee` |
| 4. Lista "Planos que você acompanha" | 175,59 ms (falhou) | **1,70 ms** | ≤ 150 ms | Política `work_plans_select` usando `id in (select public.supervised_plan_ids())` + `idx_work_plans_project_status_upd` |
| 5. `pilot_facts` (4 semanas) | 4,23 ms | **3,17 ms** | ≤ 150 ms | `idx_report_slots_plan_due` + `idx_report_reviews_report_created` |
| 6. `platform_overview` (admin) | 11,33 ms | **7,88 ms** | ≤ 150 ms | `idx_periodic_reports_status_plan_sub`, `idx_report_slots_plan_due`, `idx_report_reviews_report_created` |
| 7. `activity_progress` de um plano | 59,47 ms | **15,86 ms** | ≤ 150 ms | Política `periodic_reports_select` set-based + `idx_periodic_reports_plan_status` + `idx_report_activities_activity_in_scope` |

**Evidência `EXPLAIN (ANALYZE, COSTS OFF)` capturada no job `perf` (`#47001362835`) para `activity_progress`:**
- **Com os índices criados:** `Execution Time: 15.289 ms`
- **Sem índices (`enable_indexscan = off; enable_bitmapscan = off`):** `Execution Time: 466.236 ms` (**30,5× mais lento**, com `Seq Scan` sobre 3.000 `periodic_reports` e `report_reviews`).

Também foi conferido que `can_view_plan`, `can_supervise_plan`, `is_lab_coordinator`, `has_project_role` e `supervised_plan_ids` são todas `language sql stable security definer` e utilizam `(select auth.uid())`.

---

## 5. Checklist de aceite (`F1C-01` a `F1C-15`)

| Critério | Status | Evidência |
|---|---|---|
| F1C-01 · Níveis acadêmicos no cadastro, no perfil, nos selos e nos filtros | **OK** | `handle_new_user`, `SignupPage.tsx`, `RequireAcademicLevel.tsx`, `AcademicLevelBadge`, filtros em `ProjectPage.tsx`, `ReviewQueuePage.tsx`, `HomePage.tsx`, `PilotMetricsPage.tsx` (`T-DB-1C-A1`, `T-FE-1C-A3/A4`) |
| F1C-02 · Vários laboratórios por pessoa: rotas, home agrupada e seletor | **OK** | `/lab` (`LabPage.tsx`), `/lab/:labId` (`LabDetailPage.tsx`), `/lab/:labId/projetos/:id` (`ProjectPage.tsx`), `homeGrouping.ts`, `AppHeader.tsx`, `T-DB-1C-A7` (48 pares × 3 labs), `T-FE-1C-A2/A3` |
| F1C-03 · Convites em escala (auto-aprovação, QR code, revogar, aprovar todos) e gestão de membros por RPC | **OK** | `create_invite` (≤ 500 usos, `auto_approve`), `revoke_invite`, `approve_pending_members`, `InviteQrCode.tsx` (`uqr@0.1.3`), `approve_membership`, `reject_membership`, `set_member_role`, `remove_member`, `reactivate_member` (`T-DB-1C-A2/A3`) |
| F1C-04 · "Meu perfil", sair do projeto, pedido de exclusão e aviso de nível na orientação | **OK** | `ProfilePage.tsx`, `leave_project`, `send_feedback('EXCLUSAO', ...)`, `precisaAvisoNivelOrientacao`, `my_mentees()` (`T-DB-1C-A4`, `T-FE-1C-A1/A4`) |
| F1C-05 · Prazos gerados no servidor com 400 casos de paridade; homologação funciona com o Pyodide bloqueado | **OK** | `generate_plan_slots`, `approve_plan` (5 args, assinatura antiga removida), `preview_plan_slots`, `scripts/gerar_teste_paridade_prazos.py` (seed `20261204`), `008_slots_parity.test.sql` (400/400 ok), `T-ENG-1C-A1`, `T-DB-1C-A5`, `T-FE-1C-A3` (rota `cdn.jsdelivr.net` abortada) |
| F1C-06 · Listas paginadas e filtradas; fuso do laboratório | **OK** | `review_queue_page`, `ReviewQueuePage.tsx`, `laboratories.timezone` (`pg_timezone_names`), `plan_today`, `plan_date_at` (`T-DB-1C-A6`) |
| F1C-07 · Medições, `pilot_facts`, `metricas_piloto` e página do piloto com CSV | **OK** | `compose_seconds`, `editor_last_tab`, `useComposeTimer.ts`, `pilot_facts`, `engine/engine/piloto.py`, `PilotMetricsPage.tsx`, `pilotCsv.ts` (BOM UTF-8 + `;`), `T-DB-1C-B1/B2`, `T-ENG-1C-B1..B5`, `T-FE-1C-B1/B3/B5` |
| F1C-08 · Opinião, registro de erros, `ErrorBoundary`, termos e aceite | **OK** | `app_feedback`/`send_feedback` (20/h), `client_errors`/`log_client_error` (30/h), `FeedbackDialog.tsx`, `ErrorBoundary.tsx`, `TermsPage.tsx`, `PrivacyPage.tsx`, `RequireTermsAcceptance.tsx`, `accept_terms` (`2026-12`), `T-DB-1C-B3/B4`, `T-FE-1C-B2/B4/B6` |
| F1C-09 · Painel `/admin` sem acesso a conteúdo de relatórios | **OK** | `platform_admins` (sem escrita cliente), `platform_overview`, `platform_feedback`, `platform_errors`, `AdminPage.tsx` (`T-DB-1C-B5` verifica chaves e ausência de textos sentinela; `T-FE-1C-B5/B6`) |
| F1C-10 · Imagens ≤ 150 KB; chunk principal ≤ 200 kB gzip | **OK** | `imageCompression.ts` (1280 px, WebP q=0,75, retry q=0,6 > 150 KB, lazy `browser-image-compression`), chunk principal **24,85 kB gzip** (`T-FE-1B-03`, `T-FE-1C-C1`) |
| F1C-11 · `storage_robo.py` testado; robô com backup incremental, limpeza e alerta de uso | **OK** | `scripts/storage_robo.py`, `scripts/tests/test_storage_robo.py` (`T-SCR-1C-C1` 3/3 passando no CI `engine`), `.github/workflows/robo-diario.yml` (CLI `3.5.0`, retenção 35d, `limpeza` `needs: backup`, `uso` diário) |
| F1C-12 · Carga de 150 bolsistas com todas as consultas ≤ 150 ms | **OK** | `scripts/carga/gerar_carga.sql`, `supabase/tests/perf/001_carga.test.sql` (`T-DB-1C-C1`), job `perf` verde em `#47001362835` (todas entre 0,72 ms e 15,86 ms) |
| F1C-13 · CSP validada; workflow de migrações com dois ambientes; `docs/PILOTO.md` completo | **OK** | `frontend/vercel.json`, `frontend/vite.config.ts`, `csp.spec.ts` (`T-FE-1C-C2` 0 erros CSP), `.github/workflows/aplicar-migracoes.yml` (`deploy_log`), `docs/PILOTO.md` (14 passos) e `README.md` |
| F1C-14 · CI do pull request `fase-1c` verde em todos os jobs, com o link | **OK** | Todos os 5 jobs (`engine`, `frontend`, `database`, `perf`, `e2e`) verdes em `#47001362835` e verificados no PR `fase-1c` → `main` |
| F1C-15 · Nenhum segredo versionado; nada aplicado na nuvem; relatório com saídas reais | **OK** | Zero segredos no repositório; nenhuma migração ou script rodado contra a nuvem; saídas reais abaixo |

---

## 6. Saídas reais de verificação

### 6.1 Python (`engine/` + `scripts/` — local e CI `#47001362835`)

```text
$ ruff check --config engine/pyproject.toml engine scripts
All checks passed!

$ mypy --config-file engine/pyproject.toml --strict engine scripts
Success: no issues found in 15 source files

$ pytest engine --cov=engine --cov-report=term-missing --cov-fail-under=90
57 passed in 1.54s · Required test coverage of 90% reached. Total coverage: 98.61%

$ pytest -v scripts/tests
scripts/tests/test_storage_robo.py::test_t_scr_1c_c1_selecao_de_orfas_regras_e_limite_200 PASSED
scripts/tests/test_storage_robo.py::test_t_scr_1c_c1_manifesto_correto PASSED
scripts/tests/test_storage_robo.py::test_t_scr_1c_c1_percentual_uso_e_codigo_saida_69_70_71 PASSED
3 passed in 0.13s
```

### 6.2 Frontend (ESLint, TypeScript, Vitest e Vite Build — local e CI `#47001362835`)

```text
$ npm run lint   -> 0 erros, 0 avisos
$ npm test       -> Test Files 10 passed (10) · Tests 43 passed (43)
$ npm run build  -> ✓ built in 631ms
  dist/assets/browser-image-compression-C_Fr_Xpp.js     51.91 kB │ gzip:  19.86 kB
  dist/assets/index-NO8PvmtX.js                         85.71 kB │ gzip:  24.85 kB
  dist/assets/vendor-forms-BI6S7Pu9.js                 125.24 kB │ gzip:  38.44 kB
  dist/assets/vendor-supabase-CvFWsudI.js              218.88 kB │ gzip:  56.77 kB
  dist/assets/vendor-react-WU2T2jHR.js                 284.38 kB │ gzip:  89.09 kB
  dist/assets/heic2any-DytHSOyi.js                   1,352.09 kB │ gzip: 344.70 kB
```

### 6.3 Banco de dados, desempenho e E2E (CI `#47001362835`)

```text
Job database (2m30s): supabase db reset && supabase test db supabase/tests/0*.sql
  Files=10 (001..010, incluindo 400 casos de paridade de prazos e 48 pares de isolamento 3 labs)
  Tests=657, Result: PASS

Job perf (2m55s): gerar_carga.sql (150 bolsistas) && supabase test db supabase/tests/perf/001_carga.test.sql
  PERF_MEDIAN_MS review_queue_page=3.13 my_report_slots=0.74 supervised_plan_ids=0.72
                 planos_acompanhados=1.70 pilot_facts=3.17 activity_progress=15.86
  PERF_MEDIAN_MS platform_overview=7.88
  Files=1, Tests=8, Result: PASS

Job e2e (5m14s): npx playwright test (Fase 0 + 1A + 1B + Bloco A + Bloco B + CSP)
  14 passed (incluindo axe sem violações serious/critical e 0 erros de CSP)
```

---

## 7. Pronto para o piloto?

**Sim, do ponto de vista de código, segurança, desempenho e automação, o aplicativo está pronto para o piloto.** Falta apenas a etapa operacional de infraestrutura e validação manual feita pelo usuário na nuvem, descrita passo a passo em [`docs/PILOTO.md`](../PILOTO.md):

1. **Criar os 2 projetos no Supabase** (homologação e produção) e cadastrar os secrets no GitHub (`HOMOLOG_DB_URL`, `PROD_DB_URL`, `SUPABASE_DB_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE`) e as variáveis da Vercel por ambiente (`PILOTO.md`, passo 1).
2. **Aplicar as migrações pelo workflow `aplicar-migracoes.yml`:** primeiro em `homologacao`, depois em `producao` (`PILOTO.md`, passo 2).
3. **Configurar Auth, SMTP próprio (Brevo ou Resend), limites de taxa para Wi-Fi de turma e modelos de e-mail em português** (`PILOTO.md`, passos 3 a 6).
4. **Incluir-se em `public.platform_admins`** via SQL Editor e revisar o texto dos termos/privacidade com a coordenação (`PILOTO.md`, passo 7).
5. **Fazer o teste de fumaça em homologação e a observação de uso com 3 a 5 pessoas** antes da sessão de 20 minutos com a primeira turma (`PILOTO.md`, passos 8, 9 e 14).
