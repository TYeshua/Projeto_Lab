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
| Gemini como assistente | ESPEC-IA C5 | O Gemini só aceita apps MCP personalizados para maiores de 18 anos nos EUA | A ajuda diz "Ainda não disponível no Brasil" |
| Logotipo do assistente na tela de consentimento | IA-2 | O `logo_uri` vem do registro dinâmico, sem verificação; mostrar a imagem ajudaria um impostor | Hoje a tela mostra o nome e o domínio de retorno |
| Login com Microsoft (ESPEC A1) | IA-4; o Google entrou na Fase 2B (H0.3) | Não pedido na 2B | Exige a declaração `xms_edov` no app do Entra para ligar contas pelo e-mail |
| Outlook e Microsoft Teams | IA-4 | Decisão do responsável: depois, numa etapa própria | Precisa de app no Microsoft Entra |
| Selo da sincronização na reunião ("No seu Google Agenda", "tentar de novo") | IA-4 | As RPCs existem; falta a tela | `my_event_sync_status`, `retry_agenda_sync` |
| Conversas em grupo | Fase 2B (H4) | A 2B entrega só mensagens diretas | — |
| Contador de mensagens na barra de baixo do celular | Fase 2B (H4) | A barra tem só 3 ou 4 destinos por papel; "Mensagens" fica em "Mais" | No celular, o sino conta o aviso de mensagem nova |
| Trocar a chave `service_role` legada do `agenda-sync` e do `enviar-emails` | Configuração do H5 na homologação (10/12/2026) | O pg_cron chama as funções com a chave legada (JWT `eyJ…`), e o Supabase vai aposentá-la | Fazer antes da aposentadoria anunciada pelo Supabase: chave nova `sb_secret_…` e a função conferindo o cabeçalho, sem `verify_jwt` |
| Retenção de mensagens (apagar depois de N meses) | Fase 2B (H4) | Pede decisão de prazo e de LGPD | — |
| Tema por projeto | Fase 2B (H7) | A paleta é por laboratório | — |
| Notificações push | Fase 2B (H5) | O e-mail cobre o aviso fora do app nesta fase | Exige service worker com push e chaves VAPID |
