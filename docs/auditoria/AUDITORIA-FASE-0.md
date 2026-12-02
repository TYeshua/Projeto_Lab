# Auditoria — Fase 0

**Data:** 02/12/2026 · **Commit auditado:** `47b65fe` (branch `main`)
**Veredito:** **Aprovada com ressalvas.** O código está bem feito e os testes que reproduzi passam. Três pontos de banco e de operação precisam ser corrigidos no início da Fase 1A (itens C1 a C8).

## 1. O que o auditor verificou

| Verificação | Como | Resultado |
|---|---|---|
| Engine: ruff, mypy --strict, pytest | Reexecutado em ambiente Linux limpo (Python 3.13) | 14 testes passaram, cobertura de 100%, sem avisos |
| Regras de prazos (casos extras fora da suíte) | Script próprio: BIWEEKLY, início no sábado, MONTHLY com início no meio do mês, silêncio | Comportamento idêntico à especificação |
| Frontend: lint, tsc, Vitest, build | `npm ci` limpo e as quatro suítes | Tudo passou; bundle de 492 kB (142 kB gzip) |
| Worker do Pyodide | Leitura do código | Lista branca, SHA-256 por arquivo e nenhum `runPython`: correto |
| Migrações, RLS e triggers | Leitura linha a linha das 1.261 linhas | Sólido, com os achados abaixo |
| Testes pgTAP | Leitura do arquivo | Cobrem T-DB-01 a 14. **Não reexecutados** (o auditor não tem Docker) |
| Segredos no histórico do git | Busca em todos os commits | Nenhum segredo encontrado |
| CI no GitHub | Não foi possível acessar | **Pendente de confirmação pelo usuário** |

## 2. Achados

### Alta prioridade

**A1. `supabase db reset --remote` rodou em um projeto chamado "thiagoyeshua01@gmail.com's Project", marcado como `production` pela CLI.**
Esse comando apaga o banco inteiro do projeto na nuvem. Se esse projeto guardava dados de outro trabalho, eles foram perdidos. Daqui para a frente: um projeto **só** de desenvolvimento (`lab-manager-dev`), e comandos destrutivos na nuvem ficam proibidos sem autorização explícita.

**A2. O seed criou na nuvem 5 contas com e-mail confirmado e o mesmo hash de senha fixo, que está publicado no repositório.**
Uma delas é coordenadora de laboratório. O seed deve rodar só localmente, e essas contas precisam ser removidas da nuvem.

**A3. A trava do status do relatório depende de uma variável de sessão (`lab_manager.review_trigger`).**
Hoje ela não é explorável pela API, mas qualquer RPC futura ou acesso por SQL que chame `set_config` libera a troca de status. Troque por `pg_trigger_depth()`, que não pode ser falsificado.

### Média prioridade

- **M1.** O papel `authenticated` herda o privilégio `TRUNCATE` (padrão do Supabase), e o `TRUNCATE` ignora RLS e triggers de linha. Revogue `TRUNCATE`, `REFERENCES` e `TRIGGER` e acrescente um trigger `BEFORE TRUNCATE` em `plan_versions` e `audit_log`.
- **M2.** O coordenador consegue pular etapas do plano (de `DRAFT` direto para `APPROVED`) sem gerar a versão congelada. A máquina de estados precisa ficar no banco, por RPC (Fase 1A).
- **M3.** Dá para enviar relatório de um plano que não foi aprovado, e `report_activities` aceita atividade de outro plano.
- **M4.** Revisor ou coordenador pode validar o próprio relatório.
- **M5.** Depois de "ajuste solicitado", o pesquisador não tem como reenviar o relatório, porque o status fica travado. Isso será resolvido na Fase 1B, com uma RPC.
- **M6.** Plano aprovado pode ficar sem frequência e sem dia de corte. A pergunta 2 do agente acertou; a regra só vale a partir de `APPROVED`, porque é o coordenador quem define esses campos na homologação. O seed tem um plano `MONTHLY` sem `due_day_of_month`.

### Baixa prioridade

- **B1.** Em `registrar_heartbeat`, troque `search_path = public` por `''`. O erro veio da especificação, não do agente.
- **B2.** Períodos-toco de 1 a 2 dias (por exemplo, um início num sábado) viram uma obrigação de relatório inteira. A regra de fusão será definida na Fase 1B.
- **B3.** O Pyodide 0.27.5 é antigo. Avalie atualizar numa fase futura, sem urgência.
- **B4.** O projeto está dentro do OneDrive: `node_modules` e `.venv` são sincronizados e o git pode conflitar. Mova para `C:\dev\lab-manager`.
- **B5.** O relatório diz branch `fase-0`, mas o trabalho está em `main`. A partir de agora, use uma branch por fase com pull request.

## 3. Respostas às perguntas do agente

1. **`audit_log`:** fica sem política `SELECT`. Quando houver uma tela de auditoria (Fase 3), ela será exposta por uma RPC `security definer` filtrada por laboratório.
2. **Restrição de frequência:** sim, mas condicionada a `status in ('APPROVED','COMPLETED','SUSPENDED')`, e não a "diferente de DRAFT".

## 4. Situação dos critérios de aceite

F0-03, F0-04, F0-05, F0-07, F0-08 e F0-10 estão confirmados. **F0-01, F0-02 e F0-06 continuam parciais** até o job `database` do CI passar no GitHub (ou até rodarem com Docker local). F0-09 está OK.
