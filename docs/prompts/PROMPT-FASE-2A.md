# PROMPT FASE 2A — Perfil completo, 2FA, cronograma Gantt, relatório geral, bolsas, egressos e avisos

Você é o agente de engenharia do **lab-manager** (repositório `TYeshua/Projeto_Lab`). Leia antes de qualquer coisa: `PRODUCT.md`, `README.md`, `docs/PILOTO.md`, os `docs/prompts/PROMPT-FASE-1*.md` (para seguir o mesmo formato de trabalho) e `docs/relatorios/FASE-1E.md`. Responda e escreva em português do Brasil. Siga as skills de design em `.agents/skills` e `docs/design/SKILLS.md`.

## Regras de trabalho (valem para tudo)

1. Uma branch por bloco (`fase-2a-bloco-a`, etc.). Nada de commit direto na `main`. Um PR por bloco.
2. Toda mudança de banco é uma migração nova em `supabase/migrations/` (nome `AAAAMMDD00000N_...`), com RLS, testes em `supabase/tests/` e sem alterar migrações já aplicadas.
3. Regras de papel não mudam: ninguém aprova o próprio plano nem o próprio relatório; vice tem os poderes da coordenação; revisor de projeto e orientador designado seguem como estão.
4. Cada bloco termina com: testes (`vitest` e SQL) passando, `npm run build` limpo, auditoria curta em `docs/auditoria/AUDITORIA-FASE-2A.md` e relatório em `docs/relatorios/FASE-2A.md`, no mesmo formato dos anteriores.
5. Interface: paleta atual (gelo 60%, petróleo 30%, pêssego 10%), IBM Plex, textos diretos em português, sem frases de efeito. Mobile primeiro. Reaproveite os componentes de `frontend/src/components`.
6. Dados pessoais: atualize `PrivacyPage.tsx` e `TermsPage.tsx` para cada dado novo coletado (matrícula, foto, currículo, motivo de saída). Não exponha dados a quem não tem papel no laboratório.
7. Não aplique migração em produção. Pare e liste o que precisa de aprovação humana.

## Verificação já feita no código (estado de partida)

| Pedido | Estado hoje | Evidência |
|---|---|---|
| Upload de currículo | **Não existe.** Só há um campo de link do Lattes, validado para aceitar apenas `lattes.cnpq.br`. | `profiles.lattes_url`; `ProfilePage.tsx`; trigger em `20261204000001_phase1c_block_a.sql` |
| Currículos ORCID, Vitae e outros | **Não existe.** | só `lattes_url` |
| Foto de perfil | **Não existe.** `Avatar.tsx` é só visual (iniciais). | `profiles` não tem coluna de foto; único bucket é `evidencias` |
| Matrícula | **Não existe.** | `profiles` tem `id, full_name, academic_level, lattes_url` |
| Autenticação em dois fatores | **Não existe.** Nenhuma referência a MFA/TOTP no front nem em `supabase/config.toml`. | grep sem resultado |
| Cronograma | **Existe, básico.** `schedule_activities` é uma lista plana por mês (`start_month`, `end_month`, `category`, `step_id`). Sem hierarquia, sem datas, sem dependência, sem Gantt. | `ScheduleGrid.tsx`, `cronograma.ts` |
| Relatório geral do projeto | **Não existe.** Só relatórios periódicos por vaga (`report_slots`, `periodic_reports`). | |
| Bolsas (prazo, valor/mês) | **Não existe.** Há só o campo de texto `grant_type` ("Tipo de bolsa") no plano. | `planTypes.ts` |
| Banco de egressos | **Parcial.** O vínculo tem status `REMOVED` e existem `remove_member`/`reactivate_member`, mas não há data de saída, motivo, nem tela para consultar quem saiu. | `membership_status`, `20261204000001_phase1c_block_a.sql` |
| Avisos e comunicação fora dos relatórios | **Não existe.** `Aviso.tsx` é componente de interface, não funcionalidade. Os comentários existentes ficam presos a campos de plano/relatório. | `field_comments` |
| Gerenciamento de projeto estilo Planner | **Não existe.** `umbrella_projects` agrupa planos, sem tarefas. | |

Reconfirme esta tabela rodando as buscas você mesmo antes de começar e corrija o que divergir.

---

## BLOCO A — Perfil completo e 2FA

### A1. Matrícula e vínculo institucional
- Colunas novas em `profiles`: `matricula text`, `matricula_orgao text` (universidade ou outro órgão vinculado), ambas opcionais.
- Validação no banco por trigger, no mesmo padrão do Lattes: apara espaços, aceita letras, números, ponto, hífen e barra, de 3 a 30 caracteres.
- Campos na tela de perfil e exibição no cadastro do membro para coordenação e vice. Nunca visível a outros pesquisadores.

### A2. Foto de perfil
- Bucket novo `avatares`, privado, limite de 1 MiB, WebP/JPEG/PNG. Caminho `<user_id>/avatar.webp`.
- Políticas de Storage: o dono grava e apaga a própria foto; leitura apenas para quem compartilha laboratório ativo com o dono (função `security definer` no mesmo padrão de `storage_evidence_plan_id`).
- Redimensionar e converter para WebP no navegador antes do envio (máximo 512 px), reaproveitando o que já existe para evidências.
- `Avatar.tsx` passa a mostrar a foto quando houver, com URL assinada de curta duração, e cai para as iniciais.

### A3. Currículos (upload e links)
- Tabela `profile_curricula`: `id`, `profile_id`, `kind` (enum: `LATTES`, `ORCID`, `VITAE`, `GOOGLE_SCHOLAR`, `RESEARCHGATE`, `OTHER`), `url text null`, `file_path text null`, `label text null`, `created_at`. Exige `url` ou `file_path`.
- Validação de URL por tipo (Lattes em `lattes.cnpq.br`; ORCID no formato `0000-0000-0000-000X` com dígito verificador; demais: https).
- Bucket novo `curriculos`, privado, PDF até 5 MiB. Mesmas regras de leitura do avatar, mais coordenação, vice e orientador designado do laboratório.
- Migrar `profiles.lattes_url` para a nova tabela sem perder dados. Manter a coluna antiga até o próximo bloco e marcar como obsoleta.
- Tela "Currículos" no perfil: lista, adicionar link, enviar PDF, remover.

### A4. Autenticação em dois fatores (TOTP)
- Usar o MFA nativo do Supabase Auth (TOTP). O Microsoft Authenticator, o Google Authenticator e o Authy funcionam com TOTP padrão; não há integração específica com a Microsoft e não deve haver. Ative `[auth.mfa.totp]` (enroll e verify) em `supabase/config.toml` e documente o passo equivalente no painel do projeto de produção.
- Fluxo de cadastro: perfil → "Segurança" → QR code e código manual → confirmação com o primeiro código → exibição única de códigos de recuperação (gerar e guardar apenas o hash, em tabela própria com RLS).
- Fluxo de login: após senha, se o usuário tem fator verificado, exigir nível `aal2` antes de entrar no app. Tratar o `aal1` como sessão incompleta em todas as rotas protegidas.
- Obrigatoriedade: coordenação, vice e administrador da plataforma **devem** ter 2FA ativo (bloquear acesso às telas de gestão até ativar). Para pesquisadores e revisores, opcional e incentivado.
- Remover ou trocar o fator exige o código atual ou um código de recuperação. Registrar ativação, remoção e uso de código de recuperação em `audit_log`.
- Testes: login com e sem 2FA, código errado, código de recuperação usado uma vez, bloqueio de rotas de gestão sem `aal2`.

---

## BLOCO B — Cronograma com Gantt e hierarquia

### B1. Modelo
- Evoluir `schedule_activities` (sem quebrar o que existe) com: `parent_id uuid null` (autorreferência), `level` (enum `MACRO`, `ETAPA`, `SUBETAPA`, `MICRO`), `start_date date null`, `end_date date null`, `percent_complete smallint default 0`, `responsible_id uuid null`, `is_milestone boolean default false`.
- Tabela `schedule_dependencies` (`predecessor_id`, `successor_id`, tipo `FS` por padrão). Impedir ciclos por trigger.
- Regra de consistência: filho dentro do intervalo do pai; avanço do pai calculado a partir dos filhos.
- Compatibilidade: atividades antigas (só `start_month`/`end_month`) são convertidas em datas a partir do início da vigência do plano. Escrever a migração de dados e um teste.
- O motor Python (`engine/engine/validacao.py`) deve validar a nova estrutura (hierarquia sem ciclo, datas dentro da vigência, filho dentro do pai) e devolver mensagens em português.

### B2. Interface
- Visão **Gantt** (linha do tempo horizontal, zoom mês/semana, barras por nível, marcos, setas de dependência, linha de "hoje") e visão **Grade** (a atual, mantida). Alternância por abas em `PlanTabs`.
- Criar, editar, mover, redimensionar e excluir atividades; indentar e desindentar para mudar o nível; arrastar para reordenar. Funcionar com teclado e em tela de celular (no celular, lista hierárquica recolhível em vez de arrastar).
- Respeitar o fluxo de homologação: edição só no estado em que o plano é editável; mudanças no cronograma entram no diff de versões (`planDiff.ts`).
- Os slots de relatório devem continuar derivados da vigência, não do cronograma.

---

## BLOCO C — Gerenciamento de projeto estilo Microsoft Planner (engenharia reversa)

### C1. Análise
- Use a skill de engenharia reversa **REA** que está instalada. Alvo: Microsoft Planner (planner.cloud.microsoft e documentação pública da Microsoft). Se a skill não puder acessar o produto, trabalhe com documentação pública e capturas que o usuário fornecer, e diga isso no relatório.
- Entregável da análise em `docs/analises/PLANNER.md`: inventário de funções, modelo de dados inferido (plano, bucket, tarefa, lista de verificação, rótulos, atribuição, prioridade, progresso, datas, anexos, comentários, visões Quadro/Grade/Cronograma/Gráficos), fluxos principais e o que **não** faz sentido para um laboratório de pesquisa.
- Termine com uma tabela "recriar / adaptar / descartar", cada linha justificada pelo uso real do laboratório. Não copie marca, textos nem identidade visual do Planner.

### C2. Implementação (escopo sugerido; ajuste conforme a análise)
- Tarefas por projeto guarda-chuva e por plano: título, descrição, responsável (um ou mais membros ativos), prioridade, datas, progresso (não iniciada, em andamento, concluída), lista de verificação, rótulos do laboratório, anexos (PDF/imagem pequenos), comentários.
- Colunas ("buckets") configuráveis por plano. Visão **Quadro** (Kanban) e visão **Lista**, mais um resumo com contagem por status e por responsável. A visão de cronograma reaproveita o Gantt do Bloco B.
- Ligação opcional da tarefa a uma atividade do cronograma.
- Permissões: coordenação e vice gerenciam tudo; orientador designado gerencia as tarefas dos seus orientandos; pesquisador edita as tarefas atribuídas a ele; revisor de projeto só lê.
- Concluir tarefa **não** conta como entrega: só relatório validado entra no "realizado" do motor. Deixar isso explícito na interface.

---

## BLOCO D — Relatório geral do projeto e folha de resumo

- Nova opção "Relatório geral" no projeto e no plano: consolida do início da vigência até hoje (ou até uma data escolhida).
- Conteúdo: **folha de resumo** na primeira página (identificação, vigência, orientador e orientando, objetivo, percentual planejado × realizado em p.p., relatórios validados/pendentes/em ajuste, atividades concluídas e atrasadas, bolsa vigente, marcos cumpridos), seguida da linha do tempo de relatórios validados com suas imagens e comentários de revisão.
- Só conteúdo validado entra no consolidado; relatório pendente ou em ajuste aparece apenas na contagem.
- Gerar no navegador para impressão/PDF (CSS de impressão A4, sem biblioteca pesada), com cabeçalho e rodapé de página e numeração. Considerar a versão do plano homologada à época de cada relatório.
- Permissão: quem já pode ver o plano. O pesquisador vê o próprio. Registrar a geração em `audit_log`.
- Reaproveitar as agregações do motor Python (planejado, realizado, desvio) para não divergir dos números da tela.

---

## BLOCO E — Bolsas

- Tabela `scholarships`: `id`, `plan_id`, `profile_id` (bolsista), `agency` (CNPq, CAPES, FAPs, institucional, outra), `modality`, `monthly_amount_cents integer`, `start_date`, `end_date`, `status` (`ATIVA`, `ENCERRADA`, `SUSPENSA`), `notes`, `created_at`.
- Valores em centavos, moeda BRL. Validar `end_date >= start_date` e não permitir duas bolsas ativas sobrepostas para o mesmo bolsista no mesmo plano.
- Substituir o campo livre `grant_type` por seleção que alimenta a modalidade, mantendo o texto antigo como observação (migração de dados).
- Tela da bolsa no plano: bolsista, agência, valor mensal, prazo, meses restantes (calculado), total previsto no período. Painel do laboratório lista bolsas por vencimento.
- **Alerta de vencimento**: 90, 60 e 30 dias antes do fim (integrar com o Bloco G).
- Visibilidade: coordenação, vice, orientador designado e o próprio bolsista. Os valores **não** aparecem para outros pesquisadores nem para o revisor de projeto, salvo decisão da coordenação (opção por laboratório, desligada por padrão).
- Regra de negócio a confirmar com o usuário: um membro pode acumular bolsas? Se não houver resposta, bloquear acúmulo por padrão e registrar a decisão no relatório.

---

## BLOCO F — Banco de egressos

- Em `memberships`, adicionar `left_at date`, `left_reason` (enum: `CONCLUSAO`, `DESLIGAMENTO`, `TRANSFERENCIA`, `OUTRO`) e `left_notes text`. `remove_member` passa a exigir a data e o motivo, e preencher esses campos. Migrar os vínculos já `REMOVED` com `left_at = updated_at`.
- Tela "Egressos" no laboratório: lista com nome, nível acadêmico, projeto/plano, período de permanência, motivo, orientador, último relatório validado e contato. Busca e filtros por ano, motivo e projeto.
- Ficha do egresso: planos concluídos, número de relatórios validados e links dos currículos (Bloco A). Os dados de contato só aparecem se a pessoa autorizou, com um campo de consentimento no perfil ("manter meu contato no banco de egressos").
- Exportação CSV apenas para coordenação e vice, com registro em `audit_log`.
- `reactivate_member` continua funcionando e mantém o histórico de saídas (não apagar `left_at` anterior: guardar em tabela de histórico `membership_history`).
- Bloquear saída com plano ativo, como já ocorre.

---

## BLOCO G — Avisos e comunicação fora dos relatórios

- Tabela `announcements`: `id`, `laboratory_id`, `project_id null`, `plan_id null`, `author_id`, `title`, `body` (texto simples, com limite), `audience` (`LAB`, `PROJETO`, `PLANO`, `PAPEL`), `pinned boolean`, `expires_at null`, `created_at`. Tabela `announcement_reads` (leitura por usuário).
- Quem publica: coordenação, vice e orientador designado (este, só para os próprios orientandos). Pesquisador só lê.
- Mural no início do app com avisos não lidos, marcação de lida, fixar e expirar. Contador discreto na navegação.
- Notificações automáticas do sistema usando a mesma estrutura (tabela `notifications`): relatório da vez vencendo, revisão pendente há mais de 72 h, bolsa perto do fim, plano devolvido para ajuste.
- Canais: dentro do app agora. E-mail como segunda etapa, **só** se houver SMTP próprio configurado (hoje não há); deixar a interface pronta e desligada.
- Opcional, se o escopo permitir: conversa por tarefa (já prevista no Bloco C). Não criar chat geral.
- Texto de aviso é conteúdo de usuário: escapar na renderização, sem HTML.

---

## Ordem e cuidados

1. Ordem de execução: **A → E → F → G → B → D → C**. O Bloco C depende do B; o D depende de B e E; G é usado por E.
2. Antes de começar, entregue um plano curto (uma tela) com migrações previstas, riscos e perguntas em aberto, e **espere o "pode seguir" do usuário**. Perguntas já conhecidas: acúmulo de bolsas; se valores de bolsa ficam visíveis ao revisor; se o 2FA obrigatório vale para o administrador da plataforma desde o primeiro dia.
3. Há um PR aberto (#5, agenda e planos compartilhados) com conflito previsto em dois PNGs de linha de base. Não misture este trabalho com ele; faça a branch a partir da `main` depois que o PR for resolvido, ou avise o usuário se ainda estiver pendente.
4. A mudança não commitada em `.github/workflows/aplicar-migracoes.yml` (`--yes`) não faz parte deste escopo. Não a inclua em nenhum commit sem confirmação.
5. O motor Python roda no navegador (Pyodide) e no robô diário. Qualquer regra nova do motor precisa ter teste em `engine/tests` e continuar leve; não adicionar dependências pesadas ao Pyodide.
6. Ao fim de cada bloco, informe: o que foi feito, o que ficou de fora e por quê, migrações para aplicar e o que exige decisão humana.
