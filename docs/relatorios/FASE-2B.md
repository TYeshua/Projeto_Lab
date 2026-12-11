# Relatório da Fase 2B — Poder da coordenação, vários laboratórios, mensagens, e-mail, identidade visual e acesso

Prompt: `docs/prompts/PROMPT-FASE-2B.md`. Ordem dos blocos: H0 → H1 → H2 → H3 → H5 → H4 → H6 → H7 → H8, uma branch e um PR por bloco. Nada foi aplicado em produção. Na homologação, as migrações de cada bloco foram aplicadas uma por vez, com a autorização do responsável.

Os robôs (`robos.yml` e `simulacao.yml`) foram desligados em 09/12/2026 a pedido do responsável: os testes desta fase são manuais. O `robo-diario` (manutenção, avisos e cópias) continua ligado.

---

## H0 — Acesso: 2FA sem repetição e login com Google

**Data:** 09/12/2026 · **Branch:** `fase-2b-h0` · **Migração:** `20261214000001_h0_aparelho_confiavel.sql`

### H0.1 Diagnóstico: por que o código voltava depois de um dia

| Onde | O que foi conferido | Resultado |
|---|---|---|
| Painel (Authentication → Sessions) | "Time-box" e "Inactivity timeout" | **0 (nunca)**, conferido pelo responsável. No plano gratuito nem podem mudar (são do Pro). Não é a causa. |
| `lib/supabase.ts` | Clientes, `storageKey`, `autoRefreshToken` | Um único cliente real, com a chave padrão e `autoRefreshToken: true`. O cliente da demonstração usa outra chave (`CHAVE_SESSAO_DEMO`) e não renova. Nenhum conflito no código. |
| `AuthProvider.tsx` | `signOut()` disparado por erro | Só há saída explícita (menu, termo recusado, "Sair" da verificação). Nenhum `signOut` em erro de rede ou 401. |
| `config.toml` | Token e rotação | `jwt_expiry = 3600`, rotação ligada, reúso tolerado por 10 s. A sessão renovada mantém `aal2`. |
| Celular | iPhone e app instalado | O Safari apaga os dados do site após 7 dias sem uso (ITP). O app instalado tem armazenamento separado do Safari: um link aberto do e-mail ou do WhatsApp cai no Safari, sem a sessão do app, e pede senha e código. |

**Conclusão:** a sessão **termina** (não perde o `aal2`). Pelo código, as causas possíveis são a revogação por reúso do token de renovação (várias abas, app instalado e navegador ao mesmo tempo, fora dos 10 s) e o armazenamento separado ou apagado no celular. A confirmação depende dos registros de Auth da nuvem, que eu não leio. Por isso:

1. **Diagnóstico gravado:** quando o Supabase avisa `SIGNED_OUT` sem a pessoa ter tocado em "Sair", o app anota a hora, se a aba estava visível e se estava online. No login seguinte, isso vai para **Painel da plataforma → Erros de cliente**. Um "Sair" em outra aba não conta (o "Sair" fica anotado por 60 s).
2. **Teste da sessão longa (E2E):** sessão `aal2`, relógio do navegador 3 dias à frente, app reaberto: continua no app, com o token `aal2` (o supabase-js renova o token vencido e o nível é mantido).
3. **Aparelho confiável (H0.2):** resolve o sintoma em qualquer das causas. Mesmo que a sessão termine, o novo login nesse aparelho não pede o código.

A causa não está no painel, então não houve parada.

### H0.2 Aparelho confiável

- Tela de verificação: caixa **"Não pedir o código neste aparelho por 30 dias"**, marcada. Ela fica **antes** do campo do código, porque o campo envia sozinho no sexto número. No modo "código de recuperação" ela não aparece.
- Ao confirmar o código, o app gera 32 bytes aleatórios (base64url), guarda no `localStorage` por pessoa e chama `register_trusted_device(p_secret, p_label)`. O banco guarda só `sha256(user_id:segredo)`, o rótulo ("Chrome no Windows", "App instalado no Android") e as datas.
- Novo login (senha ou Google) nesse aparelho: a sessão nasce `aal1`; o `AuthProvider` chama `trust_session_from_device(p_secret)` e, enquanto o banco confere, a sessão fica "carregando" (sem piscar a tela de verificação). Com `true`, o `session_id` do token fica em `trusted_sessions` e `session_aal()` passa a responder `aal2`. `sessaoIncompleta(sessao, confiaveis)` usa o mesmo estado: só considera confiável a sessão que o banco confirmou.
- Recusa (removido, vencido, 2FA ou senha trocados): o app apaga o segredo local e pede o código.
- **Perfil → Segurança → Aparelhos confiáveis:** lista com "Este aparelho", último uso e validade; **Remover** e **Remover todos**. Remover o aparelho da sessão atual, numa sessão que entrou por ele, recarrega e pede o código na hora.
- **Revogação automática:** remover o último fator (Desativar, Trocar de aplicativo, código de recuperação) e trocar a senha (gatilho em `auth.users.encrypted_password`) apagam todos os aparelhos e as sessões elevadas por eles.
- **O que continua pedindo o código digitado** (token `aal2`, não basta o aparelho): gerar códigos de recuperação (`generate_mfa_recovery_codes` endurecida; a tela pede o código antes), registrar outro aparelho e autorizar um assistente de IA (`ai_register_consent` continua exigindo o token `aal2`; a tela de consentimento manda para a verificação com `state.confirmar`). Desativar e trocar o aplicativo já pediam o código.
- `my_mfa_status()` ganhou `code_verified` e `trusted_device`.
- **IA:** sessões com `client_id` (servidor OAuth) nunca usam aparelho confiável (`session_aal`, `trust_session_from_device` e `register_trusted_device` recusam). A varredura de chaves sensíveis das RPCs `ai_*` (T-AI-C05a) passou a procurar também `trusted`, `device` e `aparelho`.
- **audit_log:** `APARELHO_CONFIAVEL_ADICIONADO`, `SESSAO_CONFIADA_PELO_APARELHO` (uma vez por sessão), `APARELHO_CONFIAVEL_REMOVIDO`, `APARELHOS_CONFIAVEIS_REMOVIDOS` (com o motivo: `PEDIDO_DA_PESSOA`, `MFA_REMOVIDO`, `SENHA_TROCADA`).
- Limite de 20 aparelhos por pessoa (sai o usado há mais tempo); vencidos são limpos a cada registro.

**`session_aal()` (redefinida uma vez, casos listados no teste 039):**
1. token `aal2`;
2. token OAuth vinculado a consentimento dado em `aal2` (IA-3b);
3. sessão direta do app elevada por aparelho confiável dentro do prazo;
4. senão, `aal1`.

### H0.3 Entrar com Google

- Botão **Entrar com Google** abaixo do formulário de `/entrar`, com "ou"; **Criar conta com Google** em `/cadastro`. Marca oficial em SVG estático (`public/marcas/google.svg`), fora do pacote de JS e sem cores soltas nos `.tsx` (T-UI-02).
- O código de OAuth (`entrarComGoogle.ts`) só carrega no clique. Antes de sair para o Google, ele confere em `/auth/v1/settings` se o provedor está ligado; desligado, mostra "A entrada com o Google ainda não está ligada neste servidor" em vez da página de erro do Supabase.
- Escopos: `openid email profile`. Volta para `/entrar`; o convite pendente (guardado no aparelho) continua valendo.
- Erro ou cancelamento na volta: "Entrada com o Google cancelada" ou "Não foi possível entrar com o Google…".
- `handle_new_user` aceita `full_name` ou `name`. Nível acadêmico e termo ficam nulos e são pedidos no primeiro acesso (1C A1 e B4).
- Conta existente com o mesmo e-mail: o Supabase liga sozinho quando o e-mail está confirmado. Com 2FA, o login pelo Google passa pela verificação (ou pelo aparelho confiável), igual à senha.
- A sessão do Google é a mesma do Supabase (renovada até "Sair").

### Migração

1. `20261214000001_h0_aparelho_confiavel.sql`: `trusted_devices`, `trusted_sessions` (sem grants), `_trusted_device_hash`, `session_aal()`, `_revoke_trusted_devices`, `register_trusted_device`, `trust_session_from_device`, `list_my_trusted_devices`, `remove_trusted_device`, `remove_all_trusted_devices`, `audit_mfa_factor_change()` (revoga aparelhos), gatilho de senha em `auth.users`, `generate_mfa_recovery_codes()` (exige o código), `my_mfa_status()` (dois campos novos), `handle_new_user()` (nome do Google).

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `039_h0_aparelho_confiavel` | 48: tabelas fechadas; registro exige `aal2` e sessão direta; só o hash; segredo errado, vencido, de outra pessoa e removido; a sessão confiável passa nas guardas da coordenação; token OAuth com o `session_id` de uma sessão confiável continua `aal1`; recuperação exige o código; remover o 2FA e trocar a senha apagam; "Remover todos"; casos de `session_aal()` com a IA-3b; anon sem acesso; conta nova pelo Google |
| pgTAP `031` | T-AI-C05a procura também `trusted`, `device`, `aparelho` |
| Vitest | 264 no total (era 254 + os da 2A). Novos: T-FE-2B-H0a a H0f (sessão confiável em `sessaoIncompleta`, caixa marcada e antes do campo, `state.confirmar`, segredo base64url por pessoa, rótulo do aparelho) e o consentimento da IA numa sessão do aparelho |
| E2E `fluxo-fase2b-h0` | Código com a caixa marcada → sair → senha sem código → "Este aparelho" na lista → Remover pede o código na hora → relógio 3 dias à frente e recarregar: continua `aal2` |
| E2E (ajuste) | O ajudante `confirmarSegundaEtapa` desmarca a caixa por padrão, para os testes da 2A continuarem pedindo o código |
| Telas | Linhas de base de `/entrar` (4) refeitas pelo CI por causa do botão do Google |

### JS de `/entrar`

175,6 kB antes do bloco → 176,2 kB com o aparelho confiável → **176,5 kB** com o botão do Google (teto 180). CSS 14,9 kB.

### O que ficou de fora

- Microsoft (Azure) no login: não foi pedido nesta fase.
- Linha de base visual da tela de verificação: o banco de telas não tem sessão com fator; a tela foi coberta pelo Vitest e pelo E2E.
- Versão dos termos: o texto de privacidade ganhou o parágrafo do aparelho confiável e do Google, mas a versão (`2027-01`) só sobe no H1, junto com a mudança de regra, para pedir um único aceite novo.

### Para o responsável

**Supabase (homologação):**
1. Autorizar a aplicação da migração `20261214000001` (pedido na mensagem de entrega).
2. Authentication → Sign In / Providers → **Google**: ligar com o Client ID e o Client Secret do cliente da agenda.
3. Authentication → URL Configuration: em Redirect URLs, acrescentar `https://projeto-lab-iota.vercel.app/entrar`.
4. Se a 2FA voltar a ser pedida sem motivo, olhar **Painel da plataforma → Erros de cliente** ("Sessão encerrada sem Sair") e, na mesma hora, **Authentication → Logs**.

**Google Cloud** (mesmo cliente OAuth da agenda): acrescentar `https://qwdbdiokhafrvcwairjc.supabase.co/auth/v1/callback` às URIs de redirecionamento.

Passo a passo completo em `docs/CONEXOES.md` §4.5 e §4.6.

---

## H1 — Poder da coordenação sobre planos

**Data:** 09/12/2026 · **Branch:** `fase-2b-h1` · **Migrações:** `20261215000001_h1_poder_sobre_planos.sql`, `20261215000002_h1_relatorios_e_perfil.sql`

Esta etapa muda uma regra de fundação, a pedido do responsável. Nenhum teste de segurança da 2A precisou ser quebrado. Um teste da 1A (T-DB-1A-02j, "rascunho do bolsista não é homologado direto") continuou valendo: a homologação direta do rascunho ficou só para o plano **criado pela coordenação**, como pede o H1.1. Dois testes antigos mudaram: o da versão dos termos (T-DB-2A-A5), que sobe para `2027-02`, e o T-DB-07b da Fase 1A, que dizia que a coordenação não altera o título do plano. Essa é exatamente a regra que o H1 muda; o teste agora confirma que ela altera (T-DB-07b e 07c), e o status direto continua recusado (T-DB-07a).

### Quem pode o quê

Uma função decide o "poder da coordenação" sobre um plano: `coordinates_plan(plano)`. Ela é verdadeira quando a pessoa:

- é coordenação ou vice do laboratório do plano, com `aal2` (código ou aparelho confiável);
- **não** é responsável nem co-responsável pelo plano (no próprio plano, ela é bolsista);
- não está num token do assistente de IA (`client_id` nulo).

`can_edit_plan_content` (redefinida uma vez, casos no teste 040):
1. responsável ou co-responsável, em rascunho ou ajuste;
2. `coordinates_plan`, em qualquer situação.

Orientador e revisor não editam. "Ninguém aprova o próprio plano" continua: `can_supervise_plan` segue excluindo responsável e co-responsáveis.

### H1.1 Plano criado pela coordenação

- `coordinator_create_plan(projeto, título, pessoa?, e-mail?, dias?)`:
  - para um pesquisador ativo do projeto (avisado com `PLANO_ATRIBUIDO`); ou
  - sem pessoa: convite pessoal de **uso único** (`invites.plan_id`, `invited_email`, `max_uses = 1`), e o plano fica com `researcher_id` nulo e `pending_invite_id` (check: um dos dois presente).
- `renew_plan_invite`: novo link (o anterior deixa de valer).
- `accept_invite` com plano: a pessoa entra **ativa** (a coordenação escolheu), vira responsável, a coordenação é avisada (`CONVITE_DE_PLANO_ACEITO`) e, se o plano já estava homologado, os prazos nascem agora. Quem já tem plano ativo no mesmo projeto recebe "peça à coordenação para confirmar"; a confirmação é a transferência (`transfer_plan`).
- `approve_plan` aceita rascunho ou ajuste quando quem homologa tem `coordinates_plan` **e** o plano foi criado pela coordenação (`created_by`); valida as seis partes como o envio do bolsista. Auditoria: `HOMOLOGADO_PELA_COORDENACAO`.
- Tela: **Projeto → Mais ações → Criar plano para alguém**; o editor abre direto. Na página do plano, **Coordenação do plano → Aguardando o bolsista** mostra o link, **Copiar o link** e **Gerar outro link**; **Enviar já homologado** usa o mesmo painel de homologação de sempre. Quem aceita vê **Ver o meu plano**.
- E-mail do convite: copiar e enviar como preferir (o H5 trará o envio pelo app).

### H1.2 Coordenação edita qualquer plano

- Política `work_plans_update` e o gatilho `enforce_work_plan_update_rules` ganharam o ramo da coordenação: conteúdo, frequência, dia de corte, imagem e vigência; status só por RPC; responsável só por `transfer_plan`; a última aba do editor (`editor_last_tab`) é do bolsista e não muda.
- Num plano homologado (inclusive suspenso, concluído ou cancelado), a mudança da coordenação marca `coordinator_changes_pending_at` (também pelas partes: objetivos, metodologia, cronograma, referências e dependências). **Registrar alteração** (`coordinator_publish_plan_changes`, motivo de 10 a 1000 caracteres):
  - guarda nova versão em `plan_versions`;
  - refaz os prazos **futuros** sem relatório (em andamento ou suspenso), respeitando "acompanhar a partir de"; nada enviado é apagado;
  - cria o pedido de **ciência** (`plan_acknowledgements`) para responsável e co-responsáveis e avisa (`PLANO_ALTERADO_PELA_COORDENACAO`);
  - audita com o motivo.
- `coordinator_set_report_rules`: frequência, dia e imagem de plano homologado, já registrando.
- `transfer_plan`: troca o responsável (pesquisador ativo do projeto, nunca a própria coordenação), com motivo; revoga convite pendente; os dois são avisados.
- `set_plan_status`: a coordenação passa livremente entre homologado, suspenso, concluído e cancelado; os demais supervisores mantêm as transições de antes.
- Ciência: `acknowledge_plan_change`; o bolsista vê **A coordenação alterou este plano** na página do plano, com o motivo e **Estou ciente**.
- Tela: **Editar como coordenação** (editor com o aviso "Editando como coordenação" e **Concluir edição**), painel **Coordenação do plano** (registrar, regras de relatório, transferir) e situações completas no cartão de situação.
- Motor: sem mudança. Ele já recalcula com a versão vigente em cada período.

### H1.3 Coordenação edita o resto

- `coordinator_edit_report(relatório, patch, motivo)`: texto e avanço das atividades, em qualquer estado (inclusive validado). A versão anterior vai para `report_versions` (o texto original nunca é apagado), o autor é avisado (`RELATORIO_CORRIGIDO`, com link para a página do relatório) e a auditoria guarda o antes.
- Evidências: `coordinator_add_evidence` e `coordinator_remove_evidence` (versão guardada e aviso). No Storage, a coordenação do plano envia imagem para qualquer relatório do plano, e o arquivo só sai do bucket quando nenhum relatório o cita.
- Perfil acadêmico: `coordinator_update_member_profile` para quem tem vínculo **ativo** no laboratório: nome, nível, matrícula, órgão, links de currículo e retirada da foto (o arquivo sai pela API do Storage, política `avatares_delete_coordenacao`). Pedir `email`, `password`, `mfa`, `factors`, `recovery_codes`, `trusted_devices` ou `terms_version` devolve 42501.
- Tela: quadro **Correção pela coordenação** na página do relatório (correção, incluir e retirar imagem, versões anteriores) e **Editar perfil (coordenação)** na ficha da pessoa.
- Bolsas, tarefas, status e exclusão de demandas, cancelamento de reuniões e egressos já davam controle total à coordenação (verificado). Não existe edição do texto de demanda ou de reunião para ninguém; isso seria um recurso novo, não uma permissão, e ficou de fora.

### IA

Nenhuma ferramenta nova. Todas as RPCs novas recusam token com `client_id`, e `coordinates_plan` também, então a sessão do assistente vinculada em `aal2` (IA-3b) continua sem editar plano, relatório, perfil ou membros (testes T-H1-15, T-H1-16, T-H1R-16, T-H1R-17).

### Termos e privacidade

Versão `2027-02` (`current_terms_version()` na migração 1 e `CURRENT_TERMS_VERSION`): o quadro "O que mudou" lista o poder da coordenação e o aparelho confiável. `/termos` descreve o que a coordenação pode e o que nunca pode. Todo mundo aceita de novo no próximo acesso.

### Migrações (aplicar em ordem)

1. `20261215000001_h1_poder_sobre_planos.sql`
2. `20261215000002_h1_relatorios_e_perfil.sql`

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `040_h1_poder_sobre_planos` | Edição em qualquer estado, pendência e registro com versão, prazos refeitos sem apagar relatório, ciência, aviso e auditoria; status; plano para membro e por convite; uso único; plano ativo pede confirmação; transferência; homologar o rascunho criado pela coordenação; bolsista e revisor sem o poder novo; a coordenação no próprio plano é bolsista; outro laboratório, sem `aal2` e pela IA recebem 42501; vice com os mesmos poderes |
| pgTAP `041_h1_relatorios_e_perfil` | 33: correção de relatório validado com versão e aviso; evidência incluída e retirada; Storage; perfil com nível, matrícula e links; dados de acesso recusados; o próprio perfil e pessoa sem vínculo fora; outro laboratório, sem `aal2` e IA recebem 42501; nenhuma RPC `coordinator_*` de senha, e-mail, 2FA ou mensagens |
| pgTAP `020` | T-DB-2A-A5 na versão `2027-02` |
| Vitest | 5 novos (registrar alteração, "Enviar já homologado" só no plano criado pela coordenação, link do convite, ciência, situações da coordenação) |
| E2E `fluxo-fase2b-h1` | Coordenação com 2FA cria o laboratório, cria o plano por convite e vê o link; a pessoa abre o link, cria a conta e já é responsável pelo plano |

### JS de `/entrar`

176,5 kB (sem mudança).

### O que ficou de fora

- Linha de base visual do painel da coordenação: as fixtures do banco de telas não trazem as permissões novas. O E2E e o Vitest cobrem o painel.
- Edição do texto de demandas e de reuniões (não existe para ninguém).
- Upload de currículo em PDF e de foto pela coordenação (ela edita os links e retira a foto).

### Para o responsável

Autorizar, na homologação e uma por vez, `20261215000001` e depois `20261215000002`. Nada no painel do Supabase, no Google Cloud ou no Brevo.

---

## H2 — Vários laboratórios, papéis diferentes, trabalho sem plano

**Data:** 10/12/2026 · **Branch:** `fase-2b-h2` · **Migrações:** `20261216000001_h2_papel_colaborador.sql`, `20261216000002_h2_colaborador_e_varios_labs.sql`

Antes deste bloco, as migrações `20261214000001`, `20261215000001` e `20261215000002` foram aplicadas na homologação (10/12/2026), uma por vez, com autorização do responsável.

### O que já existia

O vínculo é por projeto, então várias pessoas em vários laboratórios e vários planos já cabiam no banco, e o Início já agrupava por laboratório. Faltavam o papel de colaborador, a escolha do laboratório na tela e o teste de que nada vaza de um laboratório para outro.

### Papel de colaborador

- `member_role` ganhou `COLLABORATOR`, sozinho na migração 1 (um valor novo de enum só pode ser usado depois de confirmado).
- O colaborador participa de tarefas, demandas, agenda e avisos. Demandas, agenda e avisos já valiam para qualquer membro ativo. Nas tarefas, `can_create_task`, `can_comment_task` e `my_task_board_permissions` passaram a aceitar o colaborador como o pesquisador. Mensagens entram no H4.
- Não tem plano nem relatório: a política de criar plano e as regras de co-responsável continuam só para `RESEARCHER`. Por isso fica fora do semáforo e das métricas do piloto, que contam planos e pesquisadores.
- `set_member_role`: quem ainda é responsável por plano ativo no projeto não vira colaborador ("transfira ou encerre o plano antes").
- `list_lab_people` mostra "Colaborador(a)"; o assistente de IA (`ai_whoami`, "quem sou eu") mostra "colaboracao" em vez de "pesquisa".
- Convite com papel de colaborador e troca de papel na aba Membros.

### Interface

- **Seletor no topo da navegação** (barra lateral; no celular, no topo de "Mais"): "Todos os laboratórios" ou um deles, com o papel da pessoa em cada um ("Lab X · Bolsista", "· Colaborador", "· Revisor", "· Coordenação"). Aparece para quem tem dois ou mais laboratórios e fica guardado no aparelho. Escolher um laboratório que a pessoa coordena também o coloca em foco na seção de coordenação.
- **Início:** junta tudo de todos os laboratórios ou mostra só o escolhido; cada laboratório traz o papel com esses nomes; com vários laboratórios, o relatório da vez e o plano em edição mostram o nome do laboratório; o colaborador vê "Onde você colabora", com os quadros de tarefas dos projetos.
- **"Um plano por pessoa":** a busca por `[0]` e `single()` em planos achou um caso. O atalho "Relatório da vez" levava ao primeiro plano homologado; com mais de um, agora abre "Meus planos" para a pessoa escolher.
- "Minhas pendências" não existe como tela no app (é a ferramenta do assistente); no app, o Início faz esse papel.

### Seed e testes

- **Seed** (`supabase/seed.sql`, IDs próprios, senha `lab-local-123`): a Marina (`tres.labs@lab.local`) é bolsista no Lab H2 Um (com plano em rascunho), colaboradora no Lab H2 Dois e coordenadora do Lab H2 Três.
- **pgTAP `042_h2_varios_laboratorios`** (25), com outra pessoa em três laboratórios e um quarto laboratório onde ela não está:
  - no A, vê o próprio plano e não o dos outros;
  - no B, cria e comenta tarefas e não cria plano;
  - no C, tem o poder da coordenação, que não vale para os planos do A nem para o próprio plano;
  - no D, não vê nada;
  - IA: `ai_whoami` traz os três papéis e não traz o D; `ai_researcher_progress` recusa o bolsista do A;
  - feed ICS: entra a reunião do B, não a do D;
  - `set_member_role` e `list_lab_people` com o colaborador.
- **Vitest** (3 novos): papéis por laboratório, agrupamento do colaborador no Início e o escopo guardado no aparelho.
- **E2E `fluxo-fase2b-h2`**: a Marina entra, ativa a 2FA (coordenadora), vê os três laboratórios com os papéis, escolhe o Lab H2 Dois (só ele, sem o plano do Um), recarrega e a escolha continua, volta a "Todos".

### JS de `/entrar`

176,5 kB (sem mudança: o seletor e o escopo ficam na área logada).

### O que ficou de fora

- Logo do laboratório no seletor: entra com o H6.
- Tela "Minhas pendências" própria (o Início cobre; a do assistente continua igual).

### Para o responsável

Autorizar, na homologação e uma por vez: `20261216000001` e depois `20261216000002`. Nada no painel do Supabase, no Google Cloud ou no Brevo.

---

## H3 — Atividades fora do plano

**Data:** 10/12/2026 · **Branch:** `fase-2b-h3` · **Migração:** `20261217000001_h3_atividades_do_laboratorio.sql`

### Modelo

- `tasks` e `task_buckets` ganharam `lab_id` obrigatório, preenchido a partir do projeto nas linhas que já existiam. `project_id` passou a aceitar nulo. Um check garante que plano exige projeto.
- Tarefa sem projeto é uma **atividade do laboratório**. Nas linhas com projeto, os gatilhos mantêm `lab_id` igual ao laboratório do projeto, e uma tarefa não muda de laboratório.
- As funções de escopo do quadro passaram a receber laboratório, projeto e plano: `can_view_board`, `can_manage_board` e `can_create_task_in`. As políticas de colunas e de tarefas usam essas funções.
- Redefinidas uma vez, com o ramo do laboratório: `can_manage_task`, `is_task_assignee_or_mentor`, `can_view_task`, `can_comment_task`, as regras de coluna, de tarefa, de responsável e de rótulo, e `_user_can_view_task` (menções).

### Quem pode o quê no quadro do laboratório

| Ação | Quem |
|---|---|
| Ver e comentar | Quem participa do laboratório (coordenação, vice e membros ativos de qualquer projeto dele, inclusive colaborador e revisor) |
| Organizar as colunas | Coordenação e vice |
| Criar atividade | Coordenação, vice e orientador |
| Atribuir | Coordenação e vice, a qualquer membro ativo do laboratório; o orientador, só aos orientandos (ou a si) |
| Editar a situação | Quem gerencia e os responsáveis (e o orientador deles) |
| Excluir | Coordenação, vice e quem criou |

Outro laboratório não vê nada. Uma atividade do laboratório não se liga a atividade de cronograma: concluir continua **não** sendo entrega.

### Funções que achavam o laboratório pelo projeto

Copiadas da versão vigente, com só os trechos de tarefa trocados (o gerador confere que cada troca acontece uma vez). Passam a usar `tasks.lab_id`:

- agenda e feed ICS: `my_agenda_items`;
- avisos: `my_notifications`, aviso de tarefa atribuída e `comment_task`;
- assistente de IA: `ai_my_pending`, `ai_propose_task_status` e `ai_confirm_action`.

O link da atividade do laboratório é `/lab/<lab>/atividades?tarefa=<id>`.

### Interface

- **Atividades do laboratório** (`/lab/:labId/atividades`): o mesmo quadro do projeto (quadro, lista, resumo e cronograma). As colunas iniciais são criadas quando a coordenação abre o quadro (`ensure_lab_task_board`).
  - Coordenação: na seção Laboratório da barra lateral.
  - Membros: no Início, em cada laboratório.
- **Atribuir atividade**, no quadro e na ficha da pessoa:
  - escolhe entre **Tarefa** (vai para o quadro do laboratório) e **Demanda** (pedido com prazo, `create_lab_demand`), mantendo os dois tipos separados;
  - a lista de pessoas vem de `lab_assignable_people`, que mostra só quem a pessoa pode escolher;
  - na ficha de alguém que você não pode atribuir, aparece o aviso, sem o botão de enviar.
- **Minhas tarefas** mostra a atividade do laboratório com o nome do laboratório e o link para o quadro.

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `043_h3_atividades_do_laboratorio` | 26 |
| Vitest | 3 |
| E2E `fluxo-fase2b-h3` | 1 fluxo com o seed do H2 |

- **pgTAP:**
  - colunas iniciais;
  - atribuição à colaboradora, com aviso e link certos;
  - responsável de fora recusado;
  - plano sem projeto recusado;
  - a colaboradora vê e conclui, mas não exclui nem cria;
  - o revisor vê e não cria;
  - o orientador cria e atribui só ao orientando;
  - outro laboratório não vê;
  - agenda, feed ICS e assistente mostram a atividade;
  - tarefa de projeto continua igual e herda o laboratório;
  - atividade do laboratório não se liga a cronograma.
- **Vitest:** tarefa sem projeto no quadro do laboratório, demanda pelo RPC próprio e aviso para quem não pode receber.
- **E2E:** a coordenação do Lab H2 Um abre o quadro e atribui uma tarefa à Marina.

### JS de `/entrar`

Sem mudança (o quadro fica na área logada).

### Para o responsável

Autorizar, na homologação: `20261217000001`. Ela preenche `lab_id` nas tarefas e colunas que já existem antes de tornar a coluna obrigatória. Nada no painel do Supabase, no Google Cloud ou no Brevo.

---

## H5 — Notificações também por e-mail

**Data:** 10/12/2026 · **Branch:** `fase-2b-h5` · **Migração:** `20261218000001_h5_email.sql` · **Função nova:** `enviar-emails`

### Como funciona

1. Todo aviso novo em `notifications` passa por um gatilho que olha a preferência da pessoa para aquele tipo.
   - **Só no app:** nada vai para a fila.
   - **Na hora:** o e-mail entra na fila e a função de envio é chamada na hora (pelo pg_net, se ligado). Avisos do mesmo assunto em 10 minutos viram um e-mail só, com "e mais N avisos".
   - **Resumo diário:** o aviso espera o resumo das 7h, no fuso do laboratório da pessoa. É um e-mail com até 20 títulos e a contagem do resto.
2. A função `enviar-emails` (Deno) monta os resumos que já venceram e reserva até 20 e-mails "na hora". Depois envia pela API do Brevo e registra o resultado.
   - Em falha, o e-mail volta para a fila com recuo de 2, 4, 8… minutos.
   - Depois de 5 tentativas, fica como `FALHOU`, com o erro guardado.
3. O pg_cron chama a função a cada 10 minutos, nos mesmos passos do `agenda-sync`.

### Padrões e o que gera e-mail

| Na hora | Resumo diário |
|---|---|
| Tarefa, demanda e plano atribuídos, reunião marcada ou cancelada (inclusive pelo assistente), menção e, no H4, mensagem | Relatório vencendo ou atrasado, revisão pendente, plano devolvido, alteração da coordenação em plano, relatório ou perfil (H1), bolsa vencendo, avanço pedido ou decidido, convite de plano aceito |

- **Demanda atribuída** ganhou um aviso próprio (`DEMANDA_ATRIBUIDA`); antes não avisava.
- **Convite pessoal do plano (H1)** com e-mail informado sai por e-mail, com o link do convite (o envio que o H1 deixou para o H5).
- **Reunião alterada:** o app não tem edição de reunião (só marcar e cancelar), então não há esse aviso.

### Limite de 300 por dia (a parada do prompt)

O Brevo gratuito manda 300 e-mails por dia, contando avisos e os e-mails do login (se o SMTP do Auth também for o Brevo). A conta para o piloto:

| | Por dia |
|---|---|
| Resumos (no máximo 1 por pessoa com aviso pendente) | ~40 num laboratório de 40 bolsistas |
| "Na hora" (atribuições, reuniões, menções, mensagens) | dezenas, com o agrupamento de 10 minutos |
| E-mails do login (recuperação, confirmação) | poucos |

Cabe com folga num laboratório, e em dois de tamanho parecido. O banco conta os envios do dia.
- A partir de 270, os resumos não são montados, e só sai o que é "na hora".
- Em 300, nada mais sai até o dia seguinte. Nada se perde: fica na fila.

Se o piloto crescer para vários laboratórios grandes ao mesmo tempo, o limite passa a apertar, e a saída é um plano pago do Brevo. Por isso não houve parada.

### Privacidade e segurança

- O e-mail leva só o título e o texto curto do aviso, que já nunca traziam valor de bolsa nem texto de relatório, e o link para o app. Os dois testes conferem que nenhum e-mail tem "R$".
- **Descadastro de um clique por tipo.** O link leva a `/descadastrar?t=…` (página pública) e muda aquele tipo para "só no app".
  - O token tem 24 bytes aleatórios; o banco guarda só o hash.
  - O e-mail também leva o cabeçalho `List-Unsubscribe`.
- **Contas dos robôs da simulação** (`robo-…`, `…+robo-…`) nunca recebem e-mail.
- **Acesso à fila:** a fila e os tokens ficam fechados. Só o `service_role` reserva e registra; a pessoa lê e muda só as próprias preferências, e o assistente de IA (`client_id`) não vê.
- **Chave de serviço:** a função `enviar-emails` usa a chave de serviço, como o `agenda-sync`. A regra das fases anteriores listava três funções com essa chave; o H5 pede um carteiro igual ao `agenda-sync`, então ela é a quarta. A varredura do CI passou de "nunca na `mcp`" para uma **lista fechada** (`agenda-ics`, `agenda-sync`, `conexoes-oauth`, `enviar-emails`): uma função nova com a chave quebra o CI.
- Política de privacidade e o "O que mudou" dos termos citam o Brevo. A versão continua `2027-02`, que só existe na homologação.

### Telas

- **Meu perfil → Notificações por e-mail:** um seletor por tipo (Na hora, Resumo diário, Só no app), com o padrão marcado.
- **`/descadastrar`:** página pública que confirma o descadastro e leva às preferências.

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `044_h5_email` | 29 |
| Deno (`enviar-emails`) | 5 |
| Vitest | 3 |

- **pgTAP:**
  - fila fechada; padrões; preferência só da própria pessoa;
  - na hora entra, só no app não entra, resumo espera;
  - agrupamento em 10 minutos; robô fora;
  - reserva com destinatário e token (só o hash no banco);
  - falha com recuo, desistência após 5, enviado;
  - descadastro sem entrar e token errado;
  - resumo depois das 7h; limite (resumo adiado, só 1 envio no fim do dia, nada depois);
  - convite pessoal por e-mail; demanda atribuída avisa;
  - nenhum "R$"; o assistente não vê preferências.
- **Deno:** envio com remetente, link e descadastro; o HTML escapa o texto; falha do Brevo volta para a fila; agrupamento; convite sem descadastro; nada em reais.
- **Vitest:** preferências (padrão marcado, troca salva) e a página de descadastro (válido e inválido).

### JS de `/entrar`

Sem mudança relevante (as telas novas são carregadas sob demanda).

### Para o responsável

- **Brevo:** conta gratuita, remetente verificado e chave da API (CONEXOES §5.1).
- **Supabase:**
  - secrets `BREVO_API_KEY` e `EMAIL_REMETENTE`;
  - autorizar a migração `20261218000001` e publicar as funções;
  - no Vault e no pg_cron, os segredos `enviar_emails_url` e `enviar_emails_key` e o agendamento (§5.2).
- **Opcional:** o mesmo Brevo como SMTP do login (§5.3).

Sem a chave, nada é enviado. Os e-mails ficam na fila, e quando a chave for cadastrada saem os da fila (os resumos, uma vez por dia).

---

## H4 — Mensagens diretas

**Data:** 10/12/2026 · **Branch:** `fase-2b-h4` · **Migrações:** `20261219000001_h4_tipo_mensagem.sql` e `20261219000002_h4_mensagens.sql`. O tipo de aviso `MENSAGEM` tem uma migração própria porque o valor novo do enum só pode ser usado depois de gravado.

### Como funciona

- **Tabelas:**
  - `conversations`: uma por par de pessoas e laboratório;
  - `conversation_members`;
  - `messages`: texto até 4.000 caracteres, `edited_at`, `deleted_at` e anexo opcional;
  - `message_reads`: até quando cada pessoa leu a conversa, uma linha por pessoa e conversa em vez de uma por mensagem.
- **Escrita só por RPC:** `start_conversation`, `send_message`, `edit_message`, `delete_message` e `mark_conversation_read`.
- **Leitura:** `my_conversations`, `conversation_messages`, `my_unread_messages_count` e `my_message_contacts`. A única leitura direta é a de `messages`, para o Realtime, e a RLS a limita a quem está na conversa.
- **Quem conversa com quem (decisão 4):**
  - coordenação, vice e orientação (revisor ativo ou orientador num projeto do laboratório) falam com qualquer pessoa do laboratório, e qualquer pessoa fala com elas;
  - pesquisador com pesquisador (e colaborador) só com o interruptor do laboratório ligado. O interruptor fica em **Mensagens → Conversa entre pesquisadores**, só para a coordenação e a vice, e vem desligado;
  - a regra vale a cada envio: com o interruptor desligado, as conversas entre pesquisadores ficam só para leitura.
- **Anexos:** bucket novo `mensagens` (PDF e imagem até 5 MiB), no caminho `<conversa>/<quem enviou>/<uuid>.<ext>`.
  - Lê quem está na conversa.
  - Envia só quem ainda pode mandar mensagem, e só na própria pasta.
  - O banco confere o arquivo antes de aceitar a mensagem.
- **Tempo real:** `messages` entrou na publicação `supabase_realtime`, que respeita a RLS. A tela assina a conversa aberta. Enquanto o canal não liga, ela consulta a cada 20 s, só com a aba visível, e mostra "Atualiza a cada 20 segundos".
- **Telas:**
  - **Mensagens** na navegação, com o número das não lidas;
  - **Nova conversa**, que só lista as pessoas permitidas;
  - **Mandar mensagem** na ficha da pessoa e no plano, para falar com a pessoa responsável pelo plano;
  - texto puro, escapado pelo React, com as quebras de linha;
  - editar e apagar a própria mensagem;
  - "Lida" quando a outra pessoa abriu a conversa.

### Aviso e e-mail

Cada mensagem recebida atualiza o aviso **"Mensagem de Fulano"** da conversa.

- O aviso nasce na primeira mensagem não lida. As seguintes só mudam a contagem ("3 mensagens novas") até a pessoa abrir a conversa, o que marca o aviso como lido.
- O e-mail (H5, padrão **Na hora**) sai só quando o aviso nasce. Assim uma conversa animada não gasta o limite de 300 e-mails por dia.
- O aviso e o e-mail dizem só quem escreveu, **nunca o texto**. O texto da mensagem não passa pelo Brevo.

### Privacidade e segurança

- **Coordenação:** não lê conversas de que não participa, nem pela RPC, nem pela tabela, nem pelos anexos (decisão 3). Os testes conferem os três caminhos.
- **Assistente de IA (`client_id`):** não lê conversas, contatos nem anexos e não começa conversa. A ferramenta `minhas_notificacoes` deixou de trazer os avisos de mensagem.
- **Varreduras estendidas:**
  - a T-AI-C05a agora barra as chaves `mensag`, `message`, `convers`, `anexo` e `attachment` nas respostas `ai_*`;
  - a varredura estática (`verificar_segredos.ts`) barra qualquer tabela, RPC ou bucket de mensagens na função `mcp`.
- **Ex-membro:** quem sai do laboratório, ou tem a conta excluída, aparece como "Ex-membro". Essa pessoa deixa de ler as conversas daquele laboratório, e quem ficou continua lendo.
- **Retenção:** as mensagens ficam enquanto o laboratório existir, o padrão do prompt. O prazo de retenção está no backlog.
- **Freio de envio:** no máximo 30 mensagens por minuto por pessoa.
- **Termos:** a privacidade, os termos e o "O que mudou" citam as mensagens. A versão continua `2027-02`, que só existe na homologação.

### O que ficou de fora

- **Conversas em grupo e retenção:** estão no backlog, como pedia o prompt.
- **Contador de mensagens na barra de baixo do celular:** a barra tem só 3 ou 4 destinos, e "Mensagens" fica em "Mais". O sino conta o aviso de mensagem nova. Está no backlog.
- **"Mandar mensagem" para quem é responsável pelo plano:** no próprio plano, o botão não aparece para essa pessoa. Para falar com a orientação, ela usa **Nova conversa**.

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `045_h4_mensagens` | 59 |
| Vitest | 7 |
| E2E `fluxo-fase2b-h4` | 1 |
| Banco de telas | tela `mensagens` (chave): linha de base nova; axe, reflow e foco nas quatro variações |

- **pgTAP:**
  - tabelas fechadas e escrita só por RPC;
  - contatos por papel, com o interruptor desligado e ligado, e nada de outro laboratório;
  - a mesma conversa volta, dos dois lados;
  - texto vazio e acima de 4.000 caracteres;
  - um aviso e um e-mail por leva de não lidas, sem o texto e com o link da conversa;
  - não lidas, marcar como lida e o aviso lido junto;
  - a coordenação e a colega não leem, nem pela tabela, e não escrevem;
  - o assistente de IA não lê nem começa conversa, e `minhas_notificacoes` não traz mensagem;
  - editar e apagar só a própria mensagem;
  - anexo sem arquivo, fora da pasta e válido;
  - anexo visto por quem está na conversa e não pela coordenação;
  - interruptor só da coordenação, e conversa só para leitura depois de desligar;
  - Ex-membro;
  - publicação do Realtime.
- **Vitest:**
  - prévia na lista;
  - texto puro (`<b>` aparece como texto);
  - abrir marca como lida;
  - envio pela RPC;
  - conversa só para leitura;
  - aviso de consulta a cada 20 s sem tempo real;
  - "Mandar mensagem" só para quem pode receber;
  - interruptor da coordenação.
- **E2E:** o pesquisador do Lab H4 não vê o colega na lista e manda mensagem à orientadora, com marcas HTML que aparecem como texto. A orientadora vê o contador, lê, responde e encontra o aviso "Mensagem de…". O axe roda na conversa.

### Linhas de base

O item novo na navegação muda a barra lateral de todas as telas de computador com login. As 20 linhas de base do computador foram apagadas, e o CI gerou as novas. As do celular não mudam, porque "Mensagens" fica em "Mais".

"Mensagens" ganhou um ícone próprio (`ChatsCircle`, duas falas). O ícone de um balão só já era o de "Dar opinião".

### JS de `/entrar`

176,9 kB gzip, contra 176,6 kB antes, dentro do teto de 180 kB. A tela de mensagens é carregada sob demanda.

### Seed local

O Lab H4 tem a coordenação `coord.h4@`, a orientadora (revisora) `orient.h4@` e os pesquisadores `pesq.h4@` e `pesq2.h4@`, com a senha `lab-local-123`, que só vale no seed local.

### Para o responsável

- **Migrações:** autorizar `20261219000001` e depois `20261219000002` na homologação, uma por vez.
- **Supabase:**
  - o **Realtime** vem ligado no projeto, e a migração põe `messages` na publicação. Sem ele, a conversa atualiza a cada 20 s;
  - o bucket `mensagens` é criado pela migração.
- **Brevo:** nada novo. O e-mail de mensagem usa a fila do H5.

---

## H6 — Logo e banner do laboratório

**Data:** 10/12/2026 · **Branch:** `fase-2b-h6` · **Migração:** `20261220000001_h6_identidade_do_laboratorio.sql`

### Como funciona

- **Colunas:** `laboratories.logo_path` e `banner_path` guardam o caminho no bucket privado novo `laboratorios`. Uma restrição impede que um laboratório aponte para a imagem de outro.
- **Bucket:** aceita WebP, JPEG e PNG. O logo pode ter até 1 MiB e o banner até 2 MiB.
- **Nome do arquivo:** muda a cada troca (`<lab>/logo-<uuid>.webp`), para o navegador e o e-mail não mostrarem a imagem antiga.
- **Quem troca:** só a coordenação e a vice, com a segunda etapa, pela RPC `set_lab_image`.
  - A RPC confere o caminho, se o arquivo existe e o tamanho.
  - Ela devolve o caminho antigo, que o app apaga.
  - Cada troca fica no `audit_log`.
- **Quem vê:** as pessoas do laboratório e quem pediu entrada por convite (vínculo pendente). As imagens abrem por URL assinada de 10 minutos.
- **Recorte no navegador:** arrastar, zoom de 1 a 4 vezes e setas do teclado (Shift anda mais). O logo é quadrado e o círculo mostra o que fica visível. O banner é 4:1. A saída é WebP: logo com 512 × 512 e banner com 1584 × 396. A qualidade baixa até a imagem caber no limite.
- **Onde aparece:**
  - topo da página do laboratório, com o banner e o logo sobreposto no canto inferior esquerdo;
  - seletor de laboratório, com o logo do laboratório escolhido;
  - página do convite, depois do pedido de entrada, pela RPC `invite_lab_identity`;
  - topo do relatório geral do plano e capa do relatório do projeto;
  - e-mails, com o logo pequeno e o nome do laboratório do aviso. A `email_claim` devolve o logo, e a `enviar-emails` assina um link de 30 dias. Se a assinatura falhar, o e-mail sai sem o logo.
- **Sem imagem:**
  - o logo mostra as iniciais do laboratório;
  - o banner vira uma **faixa curta (64 px) na cor de destaque**, com o logo por cima.

### Desvio do prompt: a faixa curta

O prompt pede, sem imagem, "banner com a cor de destaque". Um bloco 4:1 inteiro em pêssego deixou a página do laboratório com **22,9% de destaque**, e o teto da regra 60/30/10 é 12% (T-UI-12). A faixa curta mantém a cor de destaque e passa na medição. Com um banner enviado, o formato 4:1 volta.

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `046_h6_identidade_do_laboratorio` | 23 |
| Deno (`enviar-emails`) | 2 |
| Vitest | 6 |
| E2E `fluxo-fase2b-h6` | 1 |

- **pgTAP:**
  - quem troca: o pesquisador, a coordenação sem a segunda etapa e a de outro laboratório não trocam;
  - caminho de outro laboratório, logo no lugar do banner, arquivo inexistente e logo acima de 1 MB são recusados;
  - trocar devolve o caminho antigo, e cada troca fica no histórico;
  - uma restrição impede um laboratório de apontar para a imagem de outro;
  - quem vê: as pessoas do laboratório veem, e as de outro laboratório não;
  - o vínculo pendente vê, pela página do convite e pela imagem;
  - remover a imagem funciona;
  - o e-mail sabe o laboratório e o logo do aviso.
- **Deno:** o e-mail mostra o logo (com o link escapado) e o nome; sem logo, ou com falha na assinatura, sai sem a imagem.
- **Vitest:**
  - as contas do recorte: encaixe, zoom e limites do arraste;
  - a pré-visualização usa a mesma conta do recorte;
  - sem imagem, aparecem as iniciais e a cor de destaque;
  - com imagem, o app pede a URL assinada;
  - a seção da coordenação troca e remove a imagem, e remover apaga o arquivo antigo.
- **E2E:** a coordenação do Lab H4 ativa a segunda etapa e envia um PNG. Ela ajusta o recorte com o teclado e salva (WebP no bucket e `set_lab_image`). O logo aparece no banner, e o axe roda na página.
- **Contraste:** as iniciais do logo usam as cores do avatar "petróleo". `bg-petroleo` com `text-sobre-petroleo` falhava no axe do tema escuro.

### Linhas de base

As 4 linhas de base da página do laboratório (tela-chave) foram refeitas pelo CI, por causa da faixa e do logo.

### JS de `/entrar`

177,0 kB gzip, contra 176,9 kB antes, dentro do teto de 180 kB.

### Para o responsável

- **Migração:** autorizar a `20261220000001` na homologação.
- **Funções:** publicar de novo as funções, porque a `enviar-emails` mudou (logo no e-mail).
- **Painel do Supabase:** nada a configurar. O bucket `laboratorios` é criado pela migração.

---

## H7 — Paletas de cores (60 / 30 / 10)

**Data:** 10/12/2026 · **Branch:** `fase-2b-h7` · **Migração:** `20261221000001_h7_paletas.sql`

### H7.1 Paletas prontas

As oito paletas do prompt estão em `lib/paletas.ts`. A primeira, "Petróleo e pêssego", é a padrão: com ela não se gera CSS, e vale o `index.css` de antes.

Para cada paleta, o app gera a escala completa de tokens que o `index.css` usa, no claro e no escuro: `gelo-2`, `gelo-3`, `linha`, `linha-forte`, `hover`, `tinta`, `tinta-suave`, `link`, `tint`, faixa e "sobre".

- A conta é em OKLCH (`lib/cor.ts`), sem biblioteca no pacote do app. Os testes conferem a conta contra o culori, que é só de desenvolvimento.
- Em seguida, o app **ajusta a luminosidade** até cada par de uso passar no contraste: texto ≥ 4,5:1, controles e foco ≥ 3:1. Os pares são os mesmos do T-UI-01.
- As cores de estado (aguardando, ajuste, atrasado, desvio) não mudam com a paleta.
- O T-UI-01 (`contraste.test.ts`) passou a gerar as oito paletas e conferir todos os pares nos dois temas: são 16 testes novos.

### H7.2 Onde vale

- **Pessoal:** em **Meu perfil → Aparência**, a pessoa escolhe a paleta e o tema.
  - Os dois ficam em `profiles.palette` e `profiles.theme` e valem em todos os aparelhos.
  - O tema escolhido no menu da conta também vai para o perfil.
- **Cópia local, sem piscar:** o CSS gerado fica guardado no aparelho e entra na página antes da primeira pintura (`lib/paletaNaTela.ts`). O gerador não entra em `/entrar`.
- **Do laboratório:** a coordenação e a vice definem a paleta em **Laboratório → Paleta do laboratório** (`laboratories.palette`, RPC `set_lab_palette`, com a segunda etapa e registro no histórico).
  - Ela vale nas páginas do laboratório (`/lab/:id`) para quem não escolheu paleta pessoal.
  - Ela aparece como opção **Paleta do laboratório** no perfil. Fora das páginas de um laboratório, essa opção usa a paleta do primeiro laboratório da pessoa que tiver uma.
- **Pré-visualização ao vivo:** escolher uma paleta muda o app inteiro na hora. **Salvar** guarda, e sair da página sem salvar desfaz. **Voltar ao padrão** fica sempre à vista.
- **Formato:** `pronta` com um id da lista, `laboratorio` (só no perfil) ou `propria` com três cores `#rrggbb`. Ele é validado pela restrição das tabelas e pelas RPCs. O assistente de IA não muda a aparência, e a varredura T-AI-C05a passou a barrar a chave `palet`.

### H7.3 "Sugerir paleta a partir da imagem"

- **Onde fica:** ao lado da paleta, no perfil (a partir da foto) e no laboratório (a partir do logo). A imagem é baixada do Storage (sem "sujar" o canvas) e reduzida para cerca de 64 × 64.
- **Como agrupa as cores:** k-médias em OKLab, com k = 5 e início determinístico pelos pontos mais distantes. Quase-brancos, quase-pretos e cinzas ficam de fora.
- **Como monta a paleta:**
  - a dominante vira a **principal**;
  - a de matiz mais distante, com croma ≥ 0,06, vira o **destaque**; se só houver uma cor, o destaque é o complemento dela;
  - a **base** é a principal com luminosidade 0,975 e croma de 0,005 a 0,012;
  - a principal escurece e o destaque clareia até passarem no contraste.
- **Sem cor aproveitável** (imagem cinza): o app avisa e sugere a paleta pronta mais próxima.
- **Na tela:** a sugestão aparece com **Usar esta paleta**, **Ajustar** (três seletores de cor) e **Descartar**.

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `047_h7_paletas` | 20 |
| Vitest (contraste das paletas e conta de cor) | 17 |
| Vitest (sugestão, seletor, aplicação) | 9 |
| E2E `fluxo-fase2b-h7` | 1 |
| Banco de telas | tela `paleta-floresta` (chave): linha de base nova; axe, reflow e foco nas quatro variações |

- **pgTAP:**
  - paleta pronta, própria, do laboratório e padrão;
  - id inexistente, cor fora do formato, campo a mais e tema inválido são recusados, também pela tabela;
  - o assistente de IA não muda a aparência;
  - só a coordenação do próprio laboratório muda a paleta dele, e o laboratório não aponta para si mesmo;
  - cada troca fica no histórico, e os membros leem a paleta.
- **Vitest:**
  - as imagens sintéticas pedidas no prompt: logo azul e laranja, foto em tons de cinza e logo em fundo branco;
  - os tokens da paleta sugerida passam no contraste;
  - as oito opções aparecem, com a padrão marcada;
  - "Paleta do laboratório" e "Própria" aparecem quando existem;
  - a paleta entra na página e é relida do aparelho;
  - o CSS cobre os três blocos (claro, escuro do sistema e escuro escolhido);
  - a resolução da escolha (pronta, própria, do laboratório, padrão).
- **E2E:** a pesquisadora escolhe "Floresta e areia" e a página muda na hora. Ela salva, roda o axe e recarrega, e a paleta continua. Depois volta ao padrão.

### JS de `/entrar`

177,3 kB gzip, contra 177,0 kB antes, dentro do teto de 180 kB. Só o aplicador da cópia local entra na abertura. O gerador e a sugestão vêm com a área logada.

### Para o responsável

- **Migração:** autorizar a `20261221000001` na homologação.
- **Painel:** nada a configurar.

---

## H8 — Botão "?" de ajuda nas partes principais

**Data:** 11/12/2026 · **Branch:** `fase-2b-h8` · **Sem migração**

### Como funciona

- **Componente `Ajuda`** (`features/ajuda/Ajuda.tsx`): um botão pequeno com "?" ao lado do título.
  - O rótulo é `aria-label="Ajuda: <nome da parte>"`.
  - O botão abre um painel com **O que é**, **Como usar** (de 2 a 4 passos) e **Ver no manual**.
  - O painel usa o `Dialog` do app (`<dialog>` com `showModal`): o foco fica preso, Esc fecha e o foco volta ao botão. No celular, ele abre como folha inferior.
  - O componente `dica.ts` continua só para os nomes dos ícones.
- **Textos num único arquivo** (`features/ajuda/textosDeAjuda.ts`), com uma chave por parte, em linguagem direta.
  - Quando o texto muda para a coordenação, há uma variação `coordenacao`. Ela vale para quem coordena ou supervisiona e troca os passos ou a seção do manual.
  - O arquivo só é carregado quando alguém abre um painel. Ele não pesa no pacote inicial nem em `/entrar`.
- **Ver no manual:** o link leva a `/ajuda?manual=…#seção`, e a página de Ajuda agora rola até a seção. A âncora usa a mesma função `slug` dos manuais, que foi para `lib/slug.ts`.
- **Onde está (29 pontos):**
  - início;
  - as seis partes do plano no editor, com o cronograma em grade e Gantt;
  - homologação;
  - relatório periódico;
  - fila de revisão;
  - relatório geral, na barra de impressão;
  - quadros de tarefas (plano, projeto, laboratório e Minhas tarefas);
  - demandas e avisos, no topo das abas da agenda;
  - agenda;
  - notificações;
  - mensagens;
  - bolsas;
  - egressos;
  - ficha da pessoa;
  - laboratório;
  - convites, na aba do projeto;
  - no perfil: currículos, segurança, aparência, notificações por e-mail, conexões e assistentes de IA;
  - métricas do piloto.
- **Onde encaixa:** a `Section` ganhou a prop `ajuda`. No cabeçalho, o botão entra em `aoLado`, com a versão clara sobre a faixa.

### Testes

| Suíte | Novos |
|---|---|
| Vitest (`textosDeAjuda.test.tsx`) | 5 |

- **T-FE-2B-H8a**, o teste pedido: varre o código (`<Ajuda chave="…">` e `chaveDeAjuda('…')`) e confere que as chaves usadas são exatamente as do arquivo de textos, nos dois sentidos.
- **T-FE-2B-H8b:** todas as partes da lista mínima do prompt têm ajuda.
- **T-FE-2B-H8c:** cada texto tem de 2 a 4 passos, e cada "Ver no manual" aponta para um título que existe no manual, nas versões do bolsista e da coordenação.
- **T-FE-2B-H8d e H8e:** o botão tem o rótulo, o painel abre e o link vai ao manual certo; para a coordenação, valem o texto e o manual da coordenação.
- **Banco de telas:** axe, reflow e foco passaram em todas as telas com o botão novo.

### Linhas de base

10 linhas de base foram refeitas pelo CI, onde o "?" mexeu no layout:
- editor do plano: 4;
- página do laboratório: 4;
- formulário do relatório no celular: 2.

### JS de `/entrar`

177,4 kB gzip, contra 177,3 kB antes, dentro do teto de 180 kB.

### Para o responsável

Nada a aplicar: o H8 não tem migração nem função.

---

## Fechamento da Fase 2B

### Entregue

| Bloco | PR | Migrações | Homologação |
|---|---|---|---|
| H0 — Acesso: aparelho confiável e Google | #39 | `20261214000001` | aplicada; Google ligado e testado |
| H1 — Poder da coordenação | #40 | `20261215000001`, `20261215000002` | aplicadas |
| H2 — Vários laboratórios e colaborador | #41 | `20261216000001`, `20261216000002` | aplicadas |
| H3 — Atividades fora do plano | #42 | `20261217000001` | aplicada |
| H5 — E-mail (Brevo) | #43 | `20261218000001` | aplicada; Brevo e envio automático ligados, teste recebido |
| H4 — Mensagens diretas | #44 | `20261219000001`, `20261219000002` | aplicadas |
| H6 — Logo e banner | #45 | `20261220000001` | aplicada; funções republicadas |
| H7 — Paletas de cores | #46 | `20261221000001` | aplicada |
| H8 — Ajuda em cada parte | #47 | — | — |

Nada foi aplicado em produção. O projeto de produção ainda não existe, por decisão do responsável.

### Desvios do prompt, com o motivo

- **H6:** sem banner, aparece uma faixa curta de destaque em vez de um bloco 4:1, porque o bloco quebrava a regra 60/30/10 (T-UI-12).
- **H4:** o aviso e o e-mail de mensagem saem uma vez por leva de mensagens não lidas, e não um por mensagem. Assim, uma conversa não gasta o limite de 300 e-mails por dia do Brevo. As mensagens seguintes só atualizam a contagem do aviso.

### O que fica para depois (em `docs/BACKLOG.md`)

- Conversas em grupo e prazo de retenção das mensagens.
- Contador de mensagens na barra de baixo do celular.
- Tema por projeto.
- Notificações push.
- Trocar a chave `service_role` legada do `agenda-sync` e do `enviar-emails` antes de o Supabase aposentar essas chaves.
- Opcional: o Brevo como SMTP do login (CONEXOES §5.3).
