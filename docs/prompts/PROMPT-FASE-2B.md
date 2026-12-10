# PROMPT FASE 2B — Poder da coordenação, vários laboratórios, mensagens, e-mail, identidade visual e acesso

Você é o agente de engenharia do **lab-manager** (`TYeshua/Projeto_Lab`). Responda e escreva em português do Brasil. Leia antes: `PRODUCT.md`, `docs/PILOTO.md`, `docs/relatorios/FASE-2A.md`, `docs/BACKLOG.md`, `docs/CONEXOES.md` e os prompts em `docs/prompts/`. As regras de trabalho da Fase 2A continuam: uma branch e um PR por bloco, migração nova sempre (a partir do maior número em `supabase/migrations/`), RLS, RPC `security definer` com `set search_path = ''`, testes pgTAP, de front e uma linha de base visual por tela nova, auditoria curta e relatório em `docs/relatorios/FASE-2B.md`. Nada é aplicado em produção.

Esta fase **muda uma regra de fundação** do produto (ninguém aprova o próprio plano; o conteúdo do plano é do bolsista). A mudança é pedida pelo responsável e está descrita no Bloco H1. Atualize `PRODUCT.md`, os manuais dentro do app (`features/ajuda`), `/termos` e `/privacidade` para refletir a nova regra.

---

## 0. Estado de partida (confirmado no código em `main` = `502a8cd`; confira de novo)

| Pedido | Estado hoje | Onde |
|---|---|---|
| Coordenação cria o plano e convida o bolsista com ele pronto | **Não existe.** A política `work_plans_insert` exige `researcher_id = auth.uid()` e papel `RESEARCHER`. O convite (`invites`) é por projeto, com código de até 20 usos, sem plano. | `20261202000002`, `invites` |
| Coordenação modifica o plano do bolsista | **Não existe.** `can_edit_plan_content` só libera o responsável e co-responsáveis em `DRAFT`/`NEEDS_REVISION`; o trigger `enforce_work_plan_update_rules` recusa qualquer outra pessoa ("Sem permissão para alterar este plano de trabalho"). | `20261211000001` |
| Coordenação altera tudo de todos no laboratório | **Não existe.** Coordenação e vice (`is_lab_coordinator`, que exige `aal2`) gerenciam membros, convites, homologação e tarefas, mas não editam plano, relatório nem perfil de outros. | |
| Uma pessoa em vários laboratórios e planos | **Parcial.** O vínculo é por projeto (`memberships`, único por projeto e pessoa), então vários laboratórios e vários planos já cabem no modelo. Falta: papel de **colaborador sem plano** (`member_role` só tem `REVIEWER` e `RESEARCHER`), troca clara de laboratório na interface e um teste com uma pessoa em três laboratórios com papéis diferentes. | `member_role` |
| Atividades fora do plano | **Parcial.** Existem demandas (`lab_demands`, nível laboratório, projeto ou plano) e tarefas (`tasks`, sempre com `project_id`, plano opcional). Falta: tarefa no nível do laboratório sem projeto, e atribuir a quem não tem plano. | |
| Mensagens diretas | **Não existe.** | |
| E-mail para cada notificação | **Não existe.** `notifications` existe só dentro do app. O único e-mail é o convite, enviado pelo Gmail de quem convida (`20261213000003`). Não há serviço de e-mail próprio. | `20261211000003` |
| Logo e banner do laboratório | **Não existe.** `laboratories` não tem imagem; buckets atuais: `evidencias`, `avatares`, `curriculos`, `tarefas`. | |
| Paleta personalizada | **Não existe.** `lib/tema.ts` só alterna claro, escuro e sistema. Há `design/contraste.test.ts`. | |
| 2FA pedida de novo depois de um dia | **A investigar.** `jwt_expiry = 3600` e rotação de refresh token com `refresh_token_reuse_interval = 10`. A sessão renovada mantém `aal2`; voltar a pedir indica que a sessão **terminou** e houve novo login. | `config.toml`, `AuthProvider.tsx`, `sessaoIncompleta.ts` |
| Login com Google | **Não existe.** Ficou de fora da ESPEC-IA (A1). `/entrar` está a 0,5 kB do teto de JS. | `FASE-2A.md` |
| Botão "?" de ajuda | **Não existe.** Há `components/dica.ts` (dica de nome de ícone, não explicação) e os manuais em `features/ajuda`. | |

---

## Decisões do responsável (padrões; ele pode ter trocado alguma antes de colar)

1. A coordenação **pode homologar um plano que ela mesma escreveu ou alterou**. Toda alteração dela fica no histórico de versões, no `audit_log`, e o bolsista recebe aviso e dá **ciência** (não precisa concordar para valer).
2. A coordenação **pode corrigir relatórios** de qualquer pessoa do laboratório, inclusive validados, sempre com versão anterior guardada, motivo obrigatório e aviso ao autor. O texto original nunca é apagado.
3. **Limites do "controle total"** (por segurança, não por regra de negócio): a coordenação **não** troca senha, e-mail de login, fatores de 2FA nem códigos de recuperação de ninguém; **não** lê mensagens diretas de outras pessoas; **não** vê nem altera dados de outro laboratório. Pode editar o perfil acadêmico (nome exibido, nível, matrícula, currículos, foto) com aviso à pessoa.
4. Mensagens diretas: entre quem compartilha um laboratório ativo, com coordenação, vice e orientador falando com qualquer membro e qualquer membro respondendo ou iniciando com eles. Pesquisador com pesquisador: **desligado** por padrão, com interruptor por laboratório.
5. E-mail: serviço transacional gratuito **Brevo** (300 e-mails por dia, remetente verificado), usado também como SMTP do Supabase Auth. A alternativa é o Resend, que exige domínio próprio. A chave fica em secret de Edge Function.
6. Aparelho confiável: 30 dias, revogável em "Segurança".

---

## BLOCO H0 — Acesso: 2FA sem repetição e login com Google (fazer primeiro)

### H0.1 Diagnóstico
Descubra por que a verificação volta depois de um dia. Verifique, nesta ordem, e registre o achado no relatório:
- Configuração de sessão do projeto na nuvem (Authentication → Sessions: "time-box" e "inactivity timeout"). Escreva o passo para o responsável conferir, porque você não tem acesso ao painel.
- Revogação por reúso de refresh token: várias abas, o app instalado (PWA) e o navegador disputando o mesmo token. Confira o `storageKey`, se há mais de um cliente Supabase com a mesma chave e se `autoRefreshToken` está ligado em todos.
- Saída explícita em `AuthProvider.tsx` (`setExplicitSignOut`) e qualquer `signOut()` disparado por erro de rede ou 401 ao voltar do segundo plano.
- No iPhone, limpeza do armazenamento do site pelo Safari (ITP, 7 dias sem uso) e diferença entre aba e app instalado.
Corrija a causa encontrada. Teste: sessão `aal2` aberta, relógio avançado 3 dias, app reaberto, continua `aal2` sem novo código.

### H0.2 Aparelho confiável ("Não pedir o código neste aparelho por 30 dias")
- Caixa marcada por padrão na tela de verificação.
- Ao verificar com TOTP, o app gera um segredo do aparelho (32 bytes), guarda no aparelho e registra só o hash em `trusted_devices` (`user_id`, `device_hash`, `label` (navegador e sistema), `created_at`, `last_used_at`, `trusted_until`), sem grants.
- Num novo login com senha ou Google nesse aparelho, a RPC `trust_session_from_device(p_secret)` confere o hash, a validade e o usuário, e registra o `session_id` atual como confiável (mesmo padrão de `ai_trusted_consents`). `session_aal()` passa a tratar essa sessão como `aal2`, e `sessaoIncompleta` consulta o mesmo estado (sem decodificar só o JWT).
- "Segurança" lista os aparelhos confiáveis, com "Remover" e "Remover todos". Remover o 2FA, trocar a senha ou usar código de recuperação apaga todos os aparelhos confiáveis.
- Tudo no `audit_log`. Testes: segredo errado, vencido, de outro usuário, aparelho removido, sessão confiável passa nas guardas da coordenação.

### H0.3 Entrar com Google
- `signInWithOAuth({ provider: 'google' })` com escopos só de identidade (`openid email profile`), conforme a seção A1 da ESPEC-IA (`docs/prompts/PROMPT-AGENTE-IA-E-CONEXOES.md`), incluindo `handle_new_user` com o nome do Google e o passo de nível acadêmico e termo.
- Conta já existente com o mesmo e-mail: liga automaticamente.
- Sessão persistente: quem entrou com Google continua entrado até sair (sem pedir de novo), e com aparelho confiável não pede o código.
- **Orçamento de `/entrar`:** o botão não pode estourar o teto. Use SVG inline mínimo e carregue o código de OAuth só no clique (`import()` dinâmico). Se ainda assim estourar, tire peso de outro lugar da tela antes de mexer no teto, e registre os números antes e depois.
- Documente no `docs/CONEXOES.md` o que falta no painel (provedor Google ligado e URLs de retorno dos dois ambientes). O cliente OAuth do Google já existe para a agenda; reaproveite.

---

## BLOCO H1 — Poder da coordenação sobre planos

### H1.1 Plano criado pela coordenação, com convite pessoal
- A coordenação (e o vice) cria um plano completo (as seis partes, cronograma, frequência de relatório, bolsa) para:
  - um membro que já está no projeto; ou
  - uma pessoa que **ainda não tem conta**, por um **convite pessoal** ligado ao plano.
- Modelo: `work_plans.researcher_id` passa a aceitar nulo **só** enquanto o plano aguarda o bolsista (`check`: responsável presente ou `pending_invite_id` presente). `invites` ganha `plan_id`, `invited_email` (opcional) e `max_uses = 1` quando há plano.
- `accept_invite` com plano: cria o vínculo, define o responsável do plano e notifica a coordenação. Convite com plano não pode ser usado por quem já tem plano ativo **no mesmo projeto** sem confirmação da coordenação.
- O plano criado pela coordenação pode nascer **homologado** (escolha na tela: "Enviar já homologado" ou "Deixar para o bolsista revisar"). Se nascer homologado, os prazos de relatório são gerados quando o bolsista aceitar.
- O envio do convite por e-mail usa o Bloco H5 (ou o Gmail de quem convida, como hoje, se o H5 ainda não estiver pronto).

### H1.2 Coordenação edita qualquer plano do laboratório, em qualquer estado
- `can_edit_plan_content` passa a liberar também `is_lab_coordinator` do laboratório do plano, em **qualquer** estado, inclusive `APPROVED`, `SUSPENDED` e `COMPLETED`.
- O trigger `enforce_work_plan_update_rules` ganha o ramo da coordenação: ela altera conteúdo, frequência, dia de corte, exigência de imagem, vigência e o próprio status (por RPC, não por `update` direto). Trocar o bolsista responsável passa a ser possível **só** por RPC `transfer_plan(p_plan, p_new_researcher, p_reason)`, com auditoria.
- Toda alteração da coordenação em plano já homologado cria uma **nova versão** em `plan_versions` (o diff de `planDiff.ts` mostra quem mudou o quê), notifica o bolsista e pede **ciência**. Mudança de vigência ou frequência regenera os prazos futuros sem apagar relatórios já enviados.
- O motor (`engine/`) recalcula planejado e realizado com a versão vigente em cada período, como já faz.
- A regra "ninguém aprova o próprio plano" continua para **bolsista, orientador e revisor**. A exceção é só da coordenação e do vice, e fica registrada.

### H1.3 Coordenação edita o resto
- Relatórios: RPC `coordinator_edit_report(p_report, p_patch, p_reason)` em qualquer estado, com versão anterior guardada, motivo obrigatório e aviso ao autor. Evidências: a coordenação pode adicionar e remover imagens.
- Perfil acadêmico de membros do seu laboratório (decisão 3). Bolsas, tarefas, demandas, agenda, cronograma e egressos: liberar edição total à coordenação onde ainda não houver.
- Tela: em cada item editável pela coordenação, um selo discreto "Editando como coordenação" e o campo de motivo quando a mudança afeta trabalho já homologado ou validado.
- Testes: coordenação de **outro** laboratório recebe 42501 em tudo; vice tem os mesmos poderes; coordenação sem `aal2` (nem aparelho confiável) é recusada; nenhuma rota permite à coordenação mexer em senha, e-mail de login, 2FA ou mensagens alheias.

---

## BLOCO H2 — Vários laboratórios, papéis diferentes, trabalho sem plano

- Novo papel `COLLABORATOR` em `member_role`: participa de tarefas, demandas, agenda, avisos e mensagens; não tem plano nem relatório periódico; não conta no semáforo nem nas métricas do piloto. Convite com papel colaborador.
- Um bolsista pode ter planos em mais de um projeto e em mais de um laboratório. Remova qualquer suposição de "um plano por pessoa" no front (procure por `[0]` sobre listas de planos e por consultas com `single()` ou `maybeSingle()` em planos).
- Interface:
  - seletor de laboratório no topo da barra lateral (com logo do Bloco H6), lembrado no aparelho, e a opção "Todos";
  - "Início" e "Minhas pendências" juntam tudo de todos os laboratórios, com o nome do laboratório em cada item;
  - em cada laboratório, o papel da pessoa aparece claro ("Bolsista", "Colaborador", "Revisor", "Coordenação").
- Seed e teste de ponta a ponta com uma pessoa em três laboratórios: bolsista com plano no 1, colaborador sem plano no 2, coordenador no 3. Confira que as permissões de um laboratório não vazam para o outro (incluindo a IA, `ai_*`, e o feed ICS).

---

## BLOCO H3 — Atividades fora do plano

- `tasks.project_id` passa a aceitar nulo, com `lab_id` obrigatório (preencher pelos dados atuais). Quadro do laboratório: "Atividades do laboratório", com as mesmas visões do quadro do projeto.
- Atribuição a qualquer membro ativo do laboratório, inclusive colaborador e quem não tem plano. Quem pode atribuir: coordenação, vice e orientador (aos orientandos).
- Botão único "Atribuir atividade" no perfil da pessoa (Pessoas) e no quadro, com escolha entre **tarefa** (organização do trabalho) e **demanda** (pedido com prazo), mantendo os dois tipos separados como decidido na 2A.
- Continua valendo: concluir tarefa ou demanda **não** é entrega e não muda o avanço do plano.

---

## BLOCO H4 — Mensagens diretas

- Tabelas `conversations` (`id`, `lab_id`, `created_at`), `conversation_members`, `messages` (`id`, `conversation_id`, `author_id`, `body` até 4.000 caracteres, `created_at`, `edited_at`, `deleted_at`), `message_reads`. Escrita só por RPC; leitura só por membros da conversa. Coordenação **não** lê conversas de que não participa.
- Quem pode iniciar: decisão 4. Conversa 1:1 nesta fase; grupos ficam no backlog.
- Tempo real pelo Supabase Realtime (canal por conversa, com autorização pela RLS). Sem Realtime disponível, consulta a cada 20 s com a aba visível.
- Anexos: reaproveite o bucket `tarefas` ou crie `mensagens` (PDF e imagem até 5 MiB), com a mesma regra de leitura.
- Tela "Mensagens" na navegação, com contador de não lidas; botão "Mandar mensagem" no perfil da pessoa e no plano. Texto puro, escapado.
- Cada mensagem recebida gera notificação (Bloco H5). A IA (`mcp`) **não** lê mensagens nesta fase; atualize os termos.
- Excluir a conta ou sair do laboratório: mensagens ficam com "Ex-membro". Retenção a decidir; padrão: mantidas enquanto o laboratório existir.

---

## BLOCO H5 — Notificações também por e-mail

- Edge Function `enviar-emails` que lê uma fila `email_outbox` (preenchida por trigger em `notifications`), envia pela API do Brevo (decisão 5), com tentativas e recuo, e marca enviado. Chamada pelo `pg_cron`, como o `agenda-sync`, e logo após criar a notificação.
- Todas as notificações geram e-mail: atividade e demanda atribuídas, reunião marcada, alterada ou cancelada, mensagem recebida, @menção, relatório vencendo ou atrasado, revisão pendente, plano devolvido, alteração da coordenação em plano ou relatório (H1), bolsa vencendo, convite.
- Preferências por pessoa em "Meu perfil → Notificações": por tipo, **Na hora**, **Resumo diário** (um e-mail às 7h no fuso do laboratório) ou **Só no app**. Padrão: na hora para mensagens, reuniões e atribuições; resumo diário para o resto. Mensagens seguidas da mesma conversa em 10 minutos viram um só e-mail.
- E-mail sem dado sensível: sem valores de bolsa e sem texto de relatório. Mensagem direta: mostra quem enviou e o começo do texto (até 140 caracteres), com link para o app. Link de descadastro de um clique por tipo.
- Configure o mesmo serviço como SMTP do Supabase Auth (recuperação de senha e confirmação), e escreva o passo a passo em `docs/CONEXOES.md` (conta, remetente verificado, SPF/DKIM se houver domínio, secrets `BREVO_API_KEY` e `EMAIL_REMETENTE`). Cuide do limite de 300 por dia: conte os envios e, perto do limite, mande só o que é "na hora" e adie o resumo.
- Testes: trigger enfileira, preferência "Só no app" não enfileira, deduplicação, falha e nova tentativa, varredura de que nenhum e-mail leva valor de bolsa.

---

## BLOCO H6 — Logo e banner do laboratório

- `laboratories` ganha `logo_path` e `banner_path`. Bucket `laboratorios` (privado, WebP/JPEG/PNG; logo até 1 MiB, banner até 2 MiB). Gravação pela coordenação e vice; leitura por participantes do laboratório e pela página do convite (URL assinada curta por RPC).
- Logo quadrado, exibido redondo; banner 4:1 (por exemplo 1584 × 396), como no LinkedIn. Recorte e ajuste no navegador antes de enviar, convertendo para WebP, reaproveitando o fluxo da foto de perfil.
- Onde aparece: cabeçalho da página do laboratório (banner com o logo sobreposto no canto inferior esquerdo), seletor de laboratório, página do convite, relatório geral (cabeçalho) e e-mails (logo pequeno).
- Sem imagem: banner com a cor de destaque da paleta e o logo com as iniciais.

---

## BLOCO H7 — Paletas de cores (60 / 30 / 10)

### H7.1 Paletas prontas
Cada paleta tem **base 60%** (fundos e superfícies), **principal 30%** (barra lateral, cabeçalhos, botões principais, texto forte) e **destaque 10%** (item da vez, selos, chamadas). Estes são os valores de partida; gere a partir deles a escala completa de tokens que `index.css` já usa (gelo-2, gelo-3, linha, hover, tinta, link, versões escuras) e **ajuste a luminosidade** até passarem no `contraste.test.ts` (texto normal ≥ 4,5:1, texto grande e ícones ≥ 3:1) nos temas claro e escuro.

| Nome | Base 60% | Principal 30% | Destaque 10% |
|---|---|---|---|
| Petróleo e pêssego (atual, padrão) | `#F2F8FA` | `#053C4B` | `#F4C1A5` |
| Grafite e âmbar | `#F5F5F4` | `#2B2F36` | `#E8A33D` |
| Floresta e areia | `#F4F6F1` | `#1F4D3A` | `#E3C98F` |
| Marinho e coral | `#F3F6FB` | `#1B2F5B` | `#F08A6C` |
| Vinho e creme | `#FAF6F2` | `#5A1E2C` | `#E9B872` |
| Ardósia e menta | `#F2F5F7` | `#34495E` | `#8FD3B6` |
| Terracota e salva | `#FBF7F3` | `#7A3B24` | `#B5C9A8` |
| Ameixa e lima | `#F7F5FA` | `#3D2A5C` | `#C9E27A` |

As cores de estado (alerta, atenção, sucesso) **não** mudam com a paleta.

### H7.2 Onde vale
- **Pessoal:** em "Meu perfil → Aparência", a pessoa escolhe a paleta e o tema (claro, escuro, sistema). Guardar no perfil (vale em todos os aparelhos), com cópia local para carregar sem piscar.
- **Do laboratório:** a coordenação define a paleta do laboratório. Ela é aplicada às páginas do laboratório para quem não escolheu paleta pessoal, e aparece como opção "Paleta do laboratório" para os membros.
- Pré-visualização ao vivo antes de salvar. "Voltar ao padrão" sempre visível.

### H7.3 "Sugerir paleta a partir da imagem"
- Botão ao lado do envio da foto de perfil e do logo do laboratório.
- No navegador (sem servidor e sem biblioteca pesada): reduzir a imagem para cerca de 64 × 64 em `canvas`, agrupar as cores em OKLab (k-médias, k = 5), descartar quase-brancos, quase-pretos e cinzas, escolher a cor dominante como **principal** e a mais distante em matiz com croma suficiente como **destaque**; gerar a **base** como a principal com luminosidade de 0,97 a 0,98 e croma de 0,005 a 0,012.
- Escurecer a principal e clarear o destaque até passar no contraste; se não houver cor aproveitável (imagem cinza), dizer isso e sugerir a paleta pronta mais próxima.
- Mostrar a sugestão em pré-visualização com "Usar esta paleta", "Ajustar" (três seletores de cor) e "Descartar".
- Testes da função pura (imagens sintéticas: logo azul e laranja, foto em tons de cinza, imagem com fundo branco).

---

## BLOCO H8 — Botão "?" de ajuda nas partes principais

- Componente `Ajuda` (botão pequeno com "?" ao lado do título de uma seção) que abre um painel curto: **o que é**, **como usar** (2 a 4 passos) e "Ver no manual" (link para a seção do manual em `features/ajuda`). No celular, abre como folha inferior.
- Acessível: botão com `aria-label="Ajuda: <nome da seção>"`, painel com foco preso e fechamento por Esc. Não confundir com `dica.ts`, que continua só para nomes de ícones.
- Textos num único arquivo (`features/ajuda/textosDeAjuda.ts`), com chave por seção, para revisar e traduzir num lugar só. Escreva os textos em linguagem direta, sem frases de efeito, adaptando ao papel da pessoa quando fizer diferença (bolsista e coordenação).
- Onde colocar, no mínimo: Início, cada uma das seis partes do plano, Cronograma (grade e Gantt), Homologação, Relatório periódico, Fila de revisão, Relatório geral, Quadro de tarefas, Demandas, Agenda, Avisos e notificações, Mensagens, Bolsas, Egressos, Pessoas, Laboratório, Convites, Perfil (Currículos, Segurança, Aparência, Notificações, Conexões, Assistentes de IA), Métricas do piloto.
- Carregar o conteúdo da ajuda sob demanda (não pesar no pacote inicial nem em `/entrar`).
- Teste: cada chave usada no código existe no arquivo de textos e vice-versa.

---

## Ordem, entrega e paradas

1. Ordem: **H0 → H1 → H2 → H3 → H5 → H4 → H6 → H7 → H8.** O H5 vem antes do H4 para que as mensagens já nasçam com e-mail. Uma branch e um PR por bloco, CI verde antes do próximo.
2. Antes de começar, entregue um plano de uma tela (migrações previstas, riscos, impacto em funções existentes, como cada bloco afeta a IA e o feed ICS) e **espere o "pode seguir"**.
3. **Pare e pergunte** se: a causa da 2FA repetida estiver no painel da nuvem (diga o que mudar); H1 exigir quebrar um teste de segurança da 2A que não seja o da regra "ninguém aprova o próprio plano"; o limite do Brevo não couber no uso do piloto.
4. Toda função alterada por mais de um bloco (por exemplo `can_edit_plan_content`, `session_aal`, `my_agenda_items`, `_agenda_items_for`) é redefinida uma vez por migração e coberta por teste que liste todos os casos, para que um bloco não apague a regra do outro.
5. A IA (`supabase/functions/mcp` e RPCs `ai_*`): nenhuma ferramenta nova nesta fase. Garanta que as novas permissões da coordenação **não** passam para a IA como ações (a IA continua sem editar plano, relatório, membros ou papéis), e que mensagens, paletas e aparelhos confiáveis ficam fora dela. Estenda as varreduras de chaves sensíveis.
6. Ao fim de cada bloco: o que foi feito, o que ficou de fora e por quê, migrações para aplicar em ordem, testes novos e totais, JS de `/entrar`, e o que o responsável precisa fazer no painel do Supabase, no Google Cloud ou no Brevo.
7. Itens para `docs/BACKLOG.md`: conversas em grupo, retenção de mensagens, tema por projeto, notificações push.
