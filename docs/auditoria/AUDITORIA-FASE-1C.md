# Auditoria da Fase 1C

**Data:** 03/12/2026 · **Base auditada:** `fase-1c` em `5e5d026` · **Correções:** commit `7638d66` (mesma branch)

## Veredito

A entrega confere com o relatório. Reproduzi aqui:
- **banco:** os 657 testes pgTAP (10 arquivos);
- **engine e scripts:** 60 testes Python, com 98,61% de cobertura;
- **frontend:** os 43 do Vitest, o ESLint, o `tsc` e o build (chunk principal com 24,8 kB gzip).

Também conferi um ponto delicado da otimização de desempenho. A Fase 1C trocou as regras de leitura de planos e relatórios por `supervised_plan_ids()`. Rodei a carga de 150 bolsistas no banco emulado e comparei, para cada um dos 186 usuários, a lista de planos que essa função libera com a regra original `can_supervise_plan`. **Deu zero diferença.**

Encontrei um risco de segurança médio e três ajustes menores. Todos foram corrigidos e testados.

## Achados e correções

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| D1 | **Média** | Dava para gerar convite de **revisor** com aprovação automática e até 500 usos. Um QR code de turma gerado com o papel errado daria a qualquer pessoa acesso de revisão a todos os planos e relatórios do projeto | Trigger em `invites`: convite de revisor nunca tem aprovação automática e vale no máximo 10 usos. Na tela, a caixa fica desativada com a explicação e o limite de usos cai para 10 |
| D2 | Baixa | Sobravam escritas diretas da Fase 0:<br>• a coordenação podia inserir participações (incluir alguém sem convite) e apagá-las (pulando a checagem de planos ativos do `remove_member`);<br>• podia criar ou editar convites direto (código escolhido, contador de usos zerado);<br>• podia criar ou apagar prazos fora do `approve_plan` | Políticas removidas e `insert/update/delete` revogados em `memberships` (insert/delete), `invites` e `report_slots`. O app já usava só as RPCs |
| D3 | Baixa | "Próximos prazos" do plano usava a data em UTC: depois das 21h de Belém, um prazo que vence hoje sumia da lista | `hojeIsoLocal()` |
| D4 | Baixa | 13 arquivos fora do padrão do Prettier; o CI não conferia formatação | Arquivos formatados e o passo "Verificar formatação (Prettier)" adicionado ao job `frontend` |

Também ajustei o emulador de banco (`scripts/pg-emulado/bootstrap.sql`): a coluna `storage.objects.metadata`, que existe no Supabase real, faltava ali. Isso não afeta o CI.

## Arquivos

- `supabase/migrations/20261205000001_phase1c_audit_fixes.sql`
- `supabase/tests/011_phase1c_audit.test.sql` (11 testes novos)
- `frontend/src/features/lab/ProjectPage.tsx`, `frontend/src/features/plans/planApi.ts`
- `.github/workflows/ci.yml` e 13 arquivos formatados

## Resultados depois das correções

- Banco (PostgreSQL 16 emulado): **11 arquivos, 668 testes, PASS**.
- Frontend: Prettier, ESLint, `tsc`, Vitest **43/43** e build.
- Engine e scripts: **60/60**.
- E2E e job `perf`: não rodam aqui; ficam para o CI da `fase-1c`.

## Observação para a próxima fase

A interface ainda tem cara de app gerado por IA: as fontes Inter e Space Grotesk, o azul padrão do Tailwind, cartões arredondados e o cabeçalho com 9 itens iguais. A Fase 1D (`docs/prompts/PROMPT-FASE-1D.md`) trata disso. Ela também tira o Google Fonts da CSP, liberado no commit `89c72fb` desta fase.
