# Backlog

Itens conhecidos que ficaram fora das etapas entregues, com a origem e o motivo. Cada um precisa de decisão ou de uma etapa própria antes de entrar.

| Item | Origem | Por que ficou fora | Observação |
|---|---|---|---|
| Modelos de plano de trabalho por laboratório | Análise do Planner (`docs/analises/PLANNER.md`, proposta 7) | Decisão do usuário (07/12/2026): fora do fechamento da 2A | Se vier, só a coordenação publica. O progresso não é copiado |
| Histórico da tarefa na tela | Bloco C (tarefas) | Pede decisão de privacidade: quem vê o histórico de quem | O `audit_log` já registra atribuições e exclusões |
| Repetição de tarefa | Bloco C | Os prazos de relatório já são recorrentes; a repetição de tarefa pode esperar | Útil para rotinas de bancada |
| Cópia de tarefa | Bloco C | Entra junto com os modelos | — |
| Arrastar cartões no toque | Bloco C | O arraste nativo do navegador não funciona em tela de toque | No celular, mover é pelo menu do cartão ("Mover para…") |
| Paleta de comandos (Ctrl+K) e atalhos globais | Análise do Planner (proposta 14) | Fora do escopo da 2A | — |
| Desfazer em ações reversíveis | Análise do Planner (proposta 9) | Fora do escopo da 2A | Exclusões já pedem confirmação |
| "Virar tarefa do quadro" a partir de uma demanda | Prompt de fechamento, decisão 4 | Opcional | Demandas e tarefas continuam separadas |
| Limpeza periódica de anexos órfãos no Storage | Auditoria do Bloco C (risco 1) | Excluir plano ou projeto em cascata não apaga os arquivos | Uma rotina de limpeza resolve |
| Tirar o `supabase-js` de `/entrar` (login por `fetch` direto ao Auth) | ESPEC-IA A0 (meta de ≤ −8% do JS de `/entrar`) | Mudança de segurança no login; merece etapa própria | Hoje: 178,8 kB, com teto de 180 |
