# Auditoria da Fase 1B

**Data:** 02/12/2026 · **Base auditada:** `fase-1b` em `cc56428` · **Correções:** commit `957971c` (mesma branch)

## Veredito

A entrega está sólida e o relatório confere com o código: reproduzi os 164 testes pgTAP no banco emulado, os 45 testes do engine (100% de cobertura) e os 32 do Vitest. A fusão de períodos curtos passou em 12 mil cenários aleatórios sem buraco, sobreposição ou período curto nas pontas.

Encontrei um problema importante de segurança herdado da Fase 0, que a Fase 1B tornou relevante, e cinco ajustes menores. Todos foram corrigidos e testados.

## Achados e correções

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| A1 | **Alta** | As políticas da Fase 0 ainda deixavam o pesquisador gravar direto em `periodic_reports`, `report_activities` e `report_evidences`. Provei no banco: dava para criar relatório de período futuro, sem atividade e sem a imagem obrigatória, anexar 8 links `javascript:` e trocar o texto depois de enviado. Isso contornava todas as regras de `submit_report` e `resubmit_report` | Escrita só pelas RPCs (mesmo princípio do C8 para planos): políticas de escrita removidas e `insert/update/delete` revogados para `anon` e `authenticated` |
| A2 | Média | O pesquisador podia apagar do bucket uma imagem já citada num relatório em revisão; e podia enviar imagens para um prazo com relatório `SUBMITTED` (só gera arquivo órfão) | Apagar só o que nenhum relatório cita; upload só sem relatório ou com ajuste pedido |
| A3 | Média | `resubmit_report` não exigia plano `APPROVED` (o envio e o upload exigem) | Reenvio exige plano homologado |
| A4 | Baixa | Atividade ou imagem repetida no mesmo relatório era aceita; `mime_type` vinha do navegador sem conferência | Recusa repetidos; `mime_type` só WebP, JPEG ou PNG |
| A5 | Baixa | Duas revisões ao mesmo tempo no mesmo relatório passavam as duas (a última ganhava) | O trigger só muda status de relatório `SUBMITTED`; a segunda revisão é recusada com mensagem clara |
| A6 | Média | `enviadoComAtraso` comparava a data em UTC: um relatório enviado às 22h de Belém no dia do prazo aparecia como atrasado | Compara a data no fuso local; teste fixa `America/Belem` e falha no código antigo |

## Arquivos

- `supabase/migrations/20261203000001_phase1b_audit_fixes.sql`
- `supabase/tests/007_phase1b_audit.test.sql` (17 testes novos)
- `supabase/tests/002_audit_fixes.test.sql` e `006_...` (C1a, C1b, C7b e T-DB-1B-06 ajustados: agora o cliente recebe `42501`)
- `frontend/src/features/reports/reportUtils.ts` e `reportUtils.test.ts`

## Resultados depois das correções

- Banco (PostgreSQL 16 emulado): **7 arquivos, 181 testes, PASS**.
- Frontend: Prettier, ESLint, `tsc` e Vitest **35/35**.
- Engine: **45/45**, 100% de cobertura.
- E2E: não roda aqui (sem Supabase local); fica para o CI da `fase-1b`.

## Respostas às perguntas do relatório

1. **Limpeza de imagens órfãs:** sim. Entra na Fase 1C, junto com o backup das imagens.
2. **Relatório com desvio de escopo (`SCOPE_ALERT`):** continua final, sem reenvio. Conta como **entregue** para pontualidade, mas o progresso dele **não** conta (só relatório validado conta, RN04). O caminho para trabalho fora do plano é o aditivo de plano (RN01), numa fase futura.
