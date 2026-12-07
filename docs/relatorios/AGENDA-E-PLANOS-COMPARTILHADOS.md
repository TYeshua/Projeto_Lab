# Relatório — Agenda, Demandas, Avisos e Planos Compartilhados

> **Atualização (07/12/2026, Fase 2A, Bloco G1):** este trabalho entrou na `main` pela branch `fase-2a-bloco-g`. A migração foi renumerada de `20261206000001` para **`20261211000001_agenda_demands_and_shared_plans.sql`**, porque a homologação já tinha as migrações da 2A (`20261210…`), e o `db push` recusa migração fora de ordem. Os testes viraram `026_agenda_and_shared_plans` e `027_agenda_audit`. A reconciliação com a 2A está em `20261211000002_reconcile_2a_and_agenda.sql` e no teste `028`. As referências abaixo ao número antigo são históricas.

- **Data:** 03/12/2026
- **Branch local:** `fase-1d` (alterações ainda não commitadas; nada aplicado ao Supabase em nuvem)
- **Identidade visual seguida:** Fase 1D (*caderno de laboratório de precisão* — tokens OKLCH 60/30/10, fontes IBM Plex, componentes de `frontend/src/components` e regra ESLint `design/sem-cor-solta`)

---

## 1. Objetivo da entrega

Preparar o `lab-manager` para duas necessidades práticas da rotina de laboratórios (especialmente em projetos financiados pela indústria):

1. **Agenda automática do app (`/agenda`)**: criação de **demandas**, **avisos/comunicados** e **reuniões/apresentações/seminários** por coordenação, vice-coordenação, revisores e orientadores, salvos automaticamente na agenda de quem criou e dos encarregados/participantes junto com os prazos de relatórios periódicos.
2. **Planos compartilhados por 2 ou mais encarregados**: suporte a equipes dividindo tarefas no mesmo plano de trabalho, com atribuição de responsáveis por atividade do cronograma e envio compartilhado de relatórios periódicos por prazo.

---

## 2. Decisões funcionais aplicadas

| Ponto | Regra implementada |
|---|---|
| Relatórios em planos com 2+ encarregados | **Relatório compartilhado por prazo**: qualquer encarregado do plano pode editar o rascunho e enviar/reenviar o relatório; cada atividade exibe seus responsáveis. |
| Quem pode criar demandas, avisos e eventos | **Coordenação, vice-coordenação, revisores ativos e orientadores**, estritamente no escopo dos seus laboratórios/projetos (validado em RLS + RPCs `security definer`). |
| O que entra automaticamente na Agenda | **Reuniões/apresentações/seminários, demandas com prazo, avisos com data de referência e prazos de relatórios periódicos**, com filtros por tipo e laboratório. |

---

## 3. O que foi construído

### 3.1 Banco de dados, segurança (RLS) e testes pgTAP
- **`supabase/migrations/20261206000001_agenda_demands_and_shared_plans.sql`**
  - **Planos compartilhados:** tabelas `work_plan_members` (co-encarregados) e `schedule_activity_assignees` (responsáveis por atividade); RPCs `add_plan_member`, `remove_plan_member`, `set_activity_assignees` e `list_project_researchers`.
  - **Regras de permissão atualizadas:** `is_plan_assignee`, `can_view_plan`, `can_edit_plan_content`, `can_supervise_plan`, `supervised_plan_ids` (mantida set-based para preservar desempenho), `enforce_work_plan_update_rules`, `my_plan_permissions`, `submit_plan`, `submit_report`, `resubmit_report`, políticas de `work_plans`, `periodic_reports`, `field_comments`, `report_reviews` e evidências no Storage. Um encarregado continua bloqueado de revisar/homologar o próprio plano.
  - **Agenda, demandas e avisos:** tabelas `lab_demands`, `lab_demand_assignees`, `lab_announcements`, `lab_announcement_targets`, `lab_announcement_reads`, `agenda_events` e `agenda_event_participants`, com escrita exclusiva via RPCs validadas (`create_lab_demand`, `update_lab_demand_status`, `delete_lab_demand`, `create_lab_announcement`, `mark_announcement_read`, `delete_lab_announcement`, `create_agenda_event`, `cancel_agenda_event`) e consulta unificada `my_agenda_items(p_from, p_to, p_lab)`.
- **`supabase/tests/011_agenda_and_shared_plans.test.sql`**
  - 24 asserções pgTAP cobrindo co-encarregados, divisão de atividades, envio compartilhado de relatório, bloqueio de auto-supervisão, criação/atualização de demandas, ciência de avisos, agenda unificada e isolamento entre laboratórios.

### 3.2 Frontend (padrão Fase 1D)
- **Nova área de Agenda (`/agenda`, carregada sob demanda via `lazy()`):**
  - `frontend/src/features/agenda/AgendaPage.tsx`: abas **Calendário e agenda**, **Demandas** e **Avisos**, calendário mensal interativo com seleção por dia, filtros por tipo e laboratório, conclusão de demandas com observação, confirmação de ciência em avisos e exportação `.ics`.
  - `frontend/src/features/agenda/CriarItensDialogs.tsx`: diálogos responsivos (`Dialog` / `Sheet`) para criar demanda, marcar reunião/apresentação e enviar aviso, com seleção de múltiplos encarregados/destinatários.
  - `frontend/src/features/agenda/agendaApi.ts` e `frontend/src/features/agenda/icsExport.ts`: hooks React Query, helpers de calendário e geração de arquivo `.ics` (RFC 5545).
- **Planos compartilhados e divisão de tarefas:**
  - `frontend/src/features/plans/PlanTeamPanel.tsx`: gestão de co-encarregados integrada em `PlanViewPage.tsx` e na aba 1 de `PlanEditorPage.tsx`.
  - `frontend/src/features/plans/PlanTabs.tsx`, `PlanView.tsx`, `planApi.ts`, `planTypes.ts`: checkboxes de responsáveis por atividade no cronograma, coluna **Responsáveis** na visualização do plano e salvamento integrado ao autosave (`set_activity_assignees`).
  - `frontend/src/features/reports/ReportForm.tsx`, `ReportSlotPage.tsx`, `RelatorioDaVezRedirect.tsx` e `frontend/src/features/home/HomePage.tsx`, `homeGrouping.ts`, `MeusPlanosPage.tsx`: co-encarregados veem o plano compartilhado na Home, em *Meus planos* e em *Relatório da vez*, e cada atividade no formulário de relatório indica seus responsáveis.
- **Navegação, atalhos, ícones e mocks:**
  - Item **Agenda** incluído na barra lateral (`navegacao.ts`, `IconeNav.tsx`, `App.tsx`) e atalhos de criação pré-vinculados ao projeto adicionados em **Mais ações** de `ProjectPage.tsx`.
  - 9 novos ícones Phosphor extraídos via `frontend/scripts/extrair-icones.mjs` → `frontend/src/components/icones.ts`.
  - Defaults das novas RPCs adicionados em `frontend/tests/visual/mock.ts` para manter compatibilidade com as telas simuladas.

---

## 4. Verificação local executada

| Verificação | Comando | Resultado |
|---|---|---|
| Formatação | `npm run format:check` | **Aprovado** (0 divergências) |
| Lint + tokens Fase 1D (`T-UI-02`) | `npm run lint` | **Aprovado** (0 erros, 0 avisos) |
| Tipagem estrita | `npx tsc --noEmit` | **Aprovado** (0 erros) |
| Testes unitários + contraste (`T-UI-01`) | `npm test` | **14 arquivos / 152 testes aprovados** (inclui 6 novos testes em `src/features/agenda/agenda.test.tsx`) |
| Build de produção | `npm run build` | **Aprovado** em 1,00 s (`index-*.js`: `8,12 kB` gzip; `index-*.css`: `10,96 kB` gzip; `AgendaPage-*.js`: `10,82 kB` gzip lazy) |

---

## 5. Pendências operacionais antes de subir para produção

1. **Commit e CI completo:** fazer commit/push para executar no GitHub Actions as suítes que dependem de Supabase/Docker (`database` com `011_agenda_and_shared_plans.test.sql`, `perf` e `e2e`).
2. **Linha de base visual (`telas`):** como o item **Agenda** entrou na barra lateral, atualizar os snapshots em `frontend/tests/visual/linha-de-base/` gerados pelo job `telas` no CI (Linux).
3. **Aplicação em homologação/produção:** após o merge, aplicar a migração `20261206000001_agenda_demands_and_shared_plans.sql` pelo fluxo assistido de `docs/PILOTO.md` (primeiro homologação, depois produção).

---

## 6. Ajustes depois da revisão (03/12/2026)

- **Branch própria.** O trabalho saiu da `fase-1d` e foi para `agenda-planos-compartilhados`, rebaseada sobre a `fase-1e`. O rebase entrou sem conflito. O "Mais ações" do projeto ficou com os atalhos da agenda ao lado de "Desativar projeto", e o item "Agenda" é alcançável pela folha "Mais" no celular e no trilho do tablet.
- **Rascunho compartilhado.** Um rascunho guardado no aparelho só é oferecido se for mais novo que a última versão do relatório no servidor (`resubmitted_at` ou `submitted_at`). Assim, um rascunho antigo de uma pessoa não apaga o que outra pessoa encarregada enviou ou reenviou depois. Há teste unitário em `localReportDraft.test.ts`.
- **O banco já protege o envio duplo.** O `submit_report` recusa um segundo envio para o mesmo prazo, e o `resubmit_report` exige ajuste pedido.
- **Tempo de preenchimento:** a ressalva não procede. O `compose_seconds` guarda só o tempo de quem envia, medido no aparelho dessa pessoa, e o reenvio não o altera.
- **Linhas de base visuais.** As 24 do desktop foram removidas porque o item "Agenda" muda a barra lateral; o job `telas` gera de novo no Linux. As do celular ficaram. Se a interface de planos compartilhados mudar alguma, o CI aponta qual, e ela é gerada de novo da mesma forma.
- **Verificação rápida** depois do rebase: `tsc`, `eslint`, `prettier` e `vitest` (155 testes). As suítes `database`, `e2e` e `telas` rodam no CI quando a branch for enviada.
