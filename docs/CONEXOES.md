# Conexões do lab-manager — roteiro do usuário

Passo a passo para ligar, **primeiro na homologação**, o que depende da nuvem: as Edge Functions, a agenda assinada e, nas etapas seguintes, o assistente de IA e as agendas Google e Microsoft. O agente de engenharia prepara o código, mas **não** aplica nem publica nada na nuvem. Cada passo abaixo é seu.

> **Estado em 07/12/2026:** prontas as etapas **IA-1** (agenda assinada por link ICS), **IA-2** (conector de assistentes de IA, leitura) e **IA-3** (ações pelo assistente, sempre com confirmação) e **IA-4 com o Google** (agenda Google conectada e Google Meet). Microsoft e Teams vêm depois. As seções das etapas seguintes entram neste arquivo quando elas forem entregues.

---

## 1. Publicar as Edge Functions (uma vez por ambiente)

As funções ficam em `supabase/functions/`:

| Função | O que faz | `verify_jwt` | Situação |
|---|---|---|---|
| `agenda-ics` | Feed de calendário por link (`GET /agenda-ics/<token>.ics`) | `false` (o próprio link é a credencial) | **Pronta (IA-1)** |
| `mcp` | Conector de assistentes de IA (11 leituras e 8 ações com confirmação) | `false` (OAuth do MCP feito dentro da função) | **Pronta (IA-2 e IA-3)** |
| `agenda-sync` | Espelha reuniões no Google Agenda (o Outlook vem depois) | `true` | **Pronta (IA-4, Google)** |
| `conexoes-oauth` | Conectar e desconectar a agenda Google | `false` (a rota de retorno do provedor não traz o JWT do app) | **Pronta (IA-4, Google)** |

### 1.1 Secrets do GitHub (uma vez)

Em **Settings → Secrets and variables → Actions** do repositório:

| Secret | Onde pegar |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Supabase → avatar → **Account preferences → Access Tokens → Generate new token**. Dê o nome `github-publicar-funcoes` |
| `HOMOLOG_PROJECT_REF` | O identificador do projeto de homologação: o trecho `xxxx` de `https://xxxx.supabase.co`, ou **Project Settings → General → Reference ID** |
| `PROD_PROJECT_REF` | O mesmo, no projeto de produção |

### 1.2 Publicar

1. **Antes:** aplique as migrações pelo `aplicar-migracoes` (veja [PRODUCAO-2A.md](PRODUCAO-2A.md)). A `agenda-ics` depende da `20261212000001`; a `mcp`, da `20261212000002` e da `20261212000003`.
2. No GitHub, abra **Actions → publicar-funcoes → Run workflow** e escolha:
   - branch `main`;
   - ambiente `homologacao`;
   - confirmação `PUBLICAR`.
3. O log termina com `supabase functions list`, mostrando as quatro funções.
4. Produção: o mesmo workflow, a partir da `main`, com ambiente `producao`.

A `agenda-ics` não precisa de nenhum secret próprio. O Supabase injeta `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` nas funções. A chave de serviço só é usada para chamar duas funções internas, que aplicam as regras do app.

---

## 2. Agenda assinada (ICS)

- **Para quem usa:** em **Meu perfil → Conexões → Assinar a agenda**, a pessoa toca em "Gerar link" e escolhe "Adicionar ao Google Agenda", "Adicionar ao Outlook" ou "Copiar link".
- **O que entra:** de 30 dias atrás a 120 dias à frente:
  - compromissos (com os cancelados, para o calendário apagar);
  - prazos de relatório;
  - demandas e avisos com data;
  - tarefas com prazo atribuídas à pessoa.
- **O que vai em cada evento:** só título, horário, local, link da chamada e laboratório.
- **Segurança:**
  - o link é a credencial, e o banco guarda só o hash dele;
  - "Trocar link" invalida o anterior; "Desligar link" apaga o token;
  - o feed mostra a mesma agenda que a pessoa vê no app, nunca mais do que isso.
- **Atualização:** o Google e o Outlook releem agendas assinadas a cada algumas horas, e não há como forçar. A conexão direta, que atualiza na hora, vem na etapa IA-4.

### Teste de fumaça (homologação)

1. Entre com uma conta de bolsista que tenha um plano homologado.
2. Em Meu perfil → Conexões, toque em **Gerar link** e copie o link.
3. Abra o link no navegador: deve baixar um `.ics` com os prazos de relatório.
4. Assine no Google Agenda ("Adicionar ao Google Agenda") e confira os prazos, depois de algumas horas.
5. Toque em **Trocar link**: o link antigo passa a responder 404.
6. Toque em **Desligar link**: o novo também passa a responder 404.

---

## 3. Assistentes de IA (conector MCP)

A pessoa adiciona o lab-manager como **conector** no Claude ou no ChatGPT dela, entra com a conta do lab-manager e autoriza. A partir daí, o assistente consulta o app **como ela**, com as mesmas permissões. Desde a IA-3, ele também propõe ações (marcar ou cancelar reuniões, criar demandas, mudar a situação de demandas e tarefas), que só acontecem depois de a pessoa confirmar. O lab-manager não chama nenhum modelo de IA e não paga nada por isso.

Versões usadas (07/12/2026): especificação MCP `2026-07-28`, com a `2025-06-18` aceita no modo sem sessão; SDK `@modelcontextprotocol/server` 2.4.0; `@supabase/server` 1.10.0. O servidor OAuth 2.1 do Supabase Auth está em **beta** e disponível em todos os planos, inclusive o gratuito.

### 3.1 Ligar na nuvem (homologação primeiro)

1. **Chave de assinatura assimétrica.** O conector só aceita tokens assinados com chave assimétrica.
   - Abra **Project Settings → JWT Keys**.
   - Se o projeto ainda usa só o segredo antigo (HS256), crie uma chave **ECC (P-256)** em **Create standby key** e depois toque em **Rotate keys**.
   - **Não revogue** a chave antiga: as chaves `anon` e `service_role` antigas e as sessões abertas continuam valendo.
2. **Servidor OAuth.** Abra **Authentication → OAuth Server** e:
   - ligue o servidor;
   - em **Authorization path**, ponha `/oauth/consentir`;
   - ligue **Allow dynamic client registration** (o Claude e o ChatGPT se registram sozinhos).
3. **Site URL.** Em **Authentication → URL Configuration**, o **Site URL** precisa ser o endereço do app (ex.: `https://projeto-lab.vercel.app`). A tela de consentimento é `<Site URL>/oauth/consentir`.
4. **Migração e função.** Aplique a `20261212000002` e publique as funções (§1.2). A `mcp` não precisa de secret próprio: usa o token da própria pessoa e **nunca** a chave de serviço (o CI reprova se aparecer).
5. **Laboratório.** O recurso vem **desligado**. A coordenação liga em **Laboratório → Assistentes de IA**. É preciso estar com a verificação em duas etapas, e a mudança fica no histórico de auditoria.

### 3.2 Teste de fumaça (homologação)

1. `curl -i https://<ref>.supabase.co/functions/v1/mcp` deve responder `401`, com um cabeçalho `WWW-Authenticate` que aponta para `.../functions/v1/mcp/oauth-protected-resource`.
2. Abra `https://<ref>.supabase.co/functions/v1/mcp/oauth-protected-resource` no navegador. O JSON deve listar `https://<ref>.supabase.co/auth/v1` em `authorization_servers`.
3. No Claude, abra **Configurações → Conectores → Adicionar conector personalizado** e cole o endereço da `mcp` (o mesmo de **Meu perfil → Assistentes de IA**).
4. Entre com uma conta de **bolsista** de um laboratório com o recurso ligado. A tela "Claude quer acessar o lab-manager como você" deve aparecer. Toque em **Permitir**.
5. Peça ao Claude: "Quais pendências tenho esta semana?". Ele deve chamar `minhas_pendencias`.
6. Com uma conta de **coordenação** (que exige o código do aplicativo para autorizar), peça "Como está o andamento da bolsista <nome>?". Ele deve chamar `buscar_pessoa` e depois `andamento_bolsista`.
7. Em **Meu perfil → Assistentes de IA**, o Claude deve aparecer na lista. Toque em **Revogar**: a próxima pergunta deve pedir para conectar de novo.
8. Desligue o recurso no laboratório: o assistente deixa de ver qualquer dado dele.

### 3.3 Regras que o conector segue

- Cada ferramenta chama uma única RPC `ai_*` com o token da pessoa. Laboratório desligado não aparece em nada.
- Nunca devolve e-mail, telefone, foto, currículo ou Lattes de outras pessoas, nem valores de bolsa.
- Texto escrito por pessoas vem marcado como `texto_do_usuario` e é cortado em 500 caracteres.
- Coordenação, vice e administração só veem dados de supervisão se autorizaram com a verificação em duas etapas.
- Cada consulta fica no `audit_log` com a ferramenta, o assistente e quantos itens voltaram, sem o texto da pergunta. O limite é de 300 consultas por dia.
- Ações em dois passos: `propor_*` só prepara e devolve um resumo; `confirmar_acao` executa a RPC do app, que repete as checagens. A proposta vale 10 minutos e uma vez. O limite é de 20 ações por dia.
- Pelo assistente, só quem marcou uma reunião pode cancelá-la. Google Meet e Teams ainda não (IA-5): a reunião vai com um link ou sem chamada.
- Skill pronta para o Claude: [`docs/assistente/lab-manager/SKILL.md`](assistente/lab-manager/SKILL.md). Instruções para um Projeto do ChatGPT: [`docs/assistente/INSTRUCOES-CHATGPT.md`](assistente/INSTRUCOES-CHATGPT.md).

### 3.4 Teste de fumaça das ações (homologação, depois da `20261212000003`)

1. Com uma conta de **coordenação** conectada no Claude, peça: "Marque uma reunião amanhã às 10h com a <bolsista>, com o link https://meet.google.com/xxx".
2. O Claude deve mostrar um resumo ("Reunião ... das 10:00 às 10:30 (America/Belem) ...") e perguntar se confirma. Nada aparece na Agenda ainda.
3. Responda "sim". A reunião aparece na Agenda das duas pessoas, e a coordenação recebe a notificação "Reunião marcada pelo assistente".
4. Peça "Cancele essa reunião" e confirme. Ela sai da Agenda.
5. Peça "Marque pelo Meet". O Claude deve explicar que o Meet ainda não está disponível.
6. Com a conta da **bolsista**, peça "Conclua a tarefa <título>". O resumo deve avisar que concluir tarefa não é entrega.

---

## 4. Agenda Google e Google Meet

A pessoa conecta a agenda Google dela em **Meu perfil → Conexões**. A partir daí, cada reunião que ela marcar, no app ou pelo assistente, vai para o Google Agenda dela na hora:
- os participantes entram como convidados e recebem o convite por e-mail;
- com a chamada **Google Meet**, o Google cria o link, e ele volta para a reunião no lab-manager;
- cancelar no lab-manager cancela no Google.

O lab-manager é a fonte da verdade: ele não lê nenhum outro evento da agenda.

**Como funciona por dentro:**
- `conexoes-oauth` conecta e desconecta. O refresh token fica cifrado com AES-GCM.
- O carteiro `agenda-sync` processa a fila `agenda_sync_outbox`. Ele é chamado pelo app logo depois de criar ou cancelar, pela função `mcp` depois de uma ação confirmada e, se ligado, pelo `pg_cron` a cada 10 minutos.
- Em caso de falha, tenta de novo em 1 minuto, 5, 30, 2 horas e 12 horas.
- Se o Google recusar o acesso (`invalid_grant`), o cartão pede para **reconectar**.

### 4.1 Google Cloud (uma vez, gratuito)

1. Em https://console.cloud.google.com, crie o projeto `lab-manager`.
2. Em **APIs e serviços → Biblioteca**, ative a **Google Calendar API**.
3. Em **Google Auth Platform**:
   - **Começar**: nome `lab-manager`, público **Externo** e o seu e-mail de contato.
   - **Branding**: em domínios autorizados, adicione `supabase.co`.
   - **Data access**: adicione `openid`, `.../auth/userinfo.email` e o escopo da agenda. Use `.../auth/calendar.events.owned` se ele aparecer; senão, `.../auth/calendar.events`.
   - **Audience**: **Publicar app** (Em produção). Em "teste", o Google corta o acesso à agenda a cada 7 dias.
4. Em **Clients → Criar cliente**:
   - tipo **Aplicativo da Web**;
   - URI de redirecionamento: `https://<ref>.supabase.co/functions/v1/conexoes-oauth/retorno` (um por ambiente).
   - Guarde o ID e a chave secreta.

**Sem a verificação do Google:**
- aparece a tela "O Google não verificou este app"; a pessoa clica em **Avançado → Acessar lab-manager**;
- o limite é de **100 pessoas**.

A verificação é gratuita. Ela pede:
- política de privacidade publicada;
- domínio próprio verificado;
- um vídeo mostrando o uso.

Se a UFPA usar Google Workspace, o administrador pode marcar o app como confiável.

### 4.2 Supabase (cada ambiente)

Em **Edge Functions → Secrets**, cadastre:

| Secret | Valor |
|---|---|
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth |
| `GOOGLE_CLIENT_SECRET` | Chave secreta do cliente |
| `CONEXOES_CHAVE` | 32 bytes aleatórios em base64 (veja o comando abaixo) |
| `APP_URL` | Endereço do app, por exemplo `https://projeto-lab-iota.vercel.app` |
| `GOOGLE_ESCOPO_AGENDA` | Só se a tela de consentimento tiver `https://www.googleapis.com/auth/calendar.events` em vez do `calendar.events.owned` (o padrão) |

Para gerar a `CONEXOES_CHAVE` no PowerShell:

```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

**Não troque a `CONEXOES_CHAVE` depois de usar:** os tokens guardados deixam de abrir, e todos precisam reconectar.

Depois aplique a migração `20261213000001` e publique as funções (§1.2).

### 4.3 Rede de segurança: pg_cron (opcional, recomendado)

Sem o `pg_cron`, a reunião vai para o Google quando o app (ou o assistente) chama o carteiro. Se essa chamada falhar, o item fica na fila até a próxima reunião marcada. Para tentar de novo sozinho a cada 10 minutos:

1. Em **Database → Extensions**, ligue `pg_cron` e `pg_net`.
2. No **SQL Editor**, rode o bloco abaixo, trocando `<ref>` e a chave:
   - a chave é a **`service_role` antiga (JWT)**, em **Project Settings → API Keys → Legacy API keys**;
   - ela fica guardada no Vault, não no código.

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/agenda-sync', 'agenda_sync_url');
select vault.create_secret('<service_role JWT>', 'agenda_sync_key');
select cron.schedule('lab-agenda-sync', '*/10 * * * *', $job$
  select net.http_post(
    url := s.url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.chave, 'Content-Type', 'application/json'),
    body := '{}'::jsonb)
  from (select
      (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_sync_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_sync_key') as chave) s
  where s.url is not null and s.chave is not null
    and exists (select 1 from public.agenda_sync_outbox o where o.done_at is null and o.next_attempt_at <= now());
$job$);
```

### 4.3b Convite do projeto por e-mail, pelo Gmail (IA-4c)

A coordenação pode mandar o convite do projeto direto para o e-mail das pessoas. A mensagem sai do **Gmail da própria coordenação**, e o lab-manager não tem serviço de e-mail. No Google Cloud, uma vez:
1. Em **APIs e serviços → Biblioteca**, ative a **Gmail API**.
2. Em **Google Auth Platform → Acesso a dados → Adicionar ou remover escopos**, acrescente manualmente `https://www.googleapis.com/auth/gmail.send` e salve.

No app, em **Projeto → Convites → Enviar por e-mail**, a coordenação clica uma vez em **Permitir envio pelo Gmail** e aceita no Google. Quem só usa a agenda nunca vê esse pedido.

O banco confere que quem envia gerencia os convites do projeto (com a verificação em duas etapas) e que o convite ainda vale.
- O limite é de **100 e-mails por dia**, até 20 de cada vez.
- O `audit_log` guarda só o convite e a quantidade, **nunca os e-mails**.

### 4.4 Teste de fumaça (homologação)

1. Em **Meu perfil → Conexões → Agenda Google**, clique em **Conectar agenda Google** → **Continuar no Google**.
   - Na tela "O Google não verificou este app", siga **Avançado → Acessar lab-manager** e permita o acesso à agenda.
   - Você volta para o perfil com "Agenda Google conectada".
2. Na **Agenda**, marque uma reunião para amanhã com **Chamada: Google Meet** e um participante.
   - Em instantes, ela aparece no seu Google Agenda.
   - O link do Meet aparece na reunião do lab-manager. Atualize a página.
   - O participante recebe o convite por e-mail.
3. Cancele a reunião no lab-manager: ela some do Google Agenda.
4. No Claude, peça "Marque uma reunião amanhã às 15h pelo Meet". O resumo deve dizer "pelo Google Meet". Confirme e confira no Google Agenda.
5. Em **Desconectar**, a conexão some. Em https://myaccount.google.com/permissions, o lab-manager não aparece mais.

### 4.5 Entrar com Google (Fase 2B, H0.3)

O botão **Entrar com Google** em `/entrar` (e **Criar conta com Google** em `/cadastro`) usa o login social do próprio Supabase Auth, só com identidade (`openid email profile`). Reaproveita o cliente OAuth da agenda (§4.1); nada de escopo novo, e por isso o login não depende da verificação do Google.

Enquanto o provedor estiver desligado no Supabase, o botão aparece e responde "A entrada com o Google ainda não está ligada neste servidor".

**Google Cloud** (projeto `lab-manager`, **Clients**, o mesmo cliente da agenda):
1. Em **URIs de redirecionamento autorizados**, acrescente `https://<ref>.supabase.co/auth/v1/callback` (um por ambiente; na homologação, `https://qwdbdiokhafrvcwairjc.supabase.co/auth/v1/callback`). Mantenha o da `conexoes-oauth`.
2. Em **Branding → Domínios autorizados**, confira `supabase.co` e acrescente o domínio do app (`vercel.app` na homologação), que aparece na tela de escolha da conta.

**Supabase** (cada ambiente):
1. **Authentication → Sign In / Providers → Google**: ligar, colar o **Client ID** e o **Client Secret** do mesmo cliente (os valores de `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`) e salvar. Deixe **Skip nonce checks** desligado.
2. **Authentication → URL Configuration**:
   - **Site URL**: o endereço do app (`https://projeto-lab-iota.vercel.app`);
   - **Redirect URLs**: acrescente `https://projeto-lab-iota.vercel.app/entrar` (e o equivalente de produção, quando existir).
3. **Contas com o mesmo e-mail se ligam sozinhas**: o Supabase liga a identidade Google à conta que já existe quando o e-mail é o mesmo e está confirmado nos dois lados. Uma conta criada com e-mail ainda **não confirmado** não é ligada (proteção contra tomada de conta); a pessoa confirma o e-mail ou entra com a senha.
4. Aplique a migração `20261214000001` (o nome vindo do Google e o aparelho confiável).

**Teste de fumaça (homologação):**
1. Em `/entrar`, **Entrar com Google** com uma conta Google que **não** tem cadastro: o app cria a conta com o nome do Google e pede o nível acadêmico e o aceite do termo.
2. Saia e entre com **Entrar com Google** usando o e-mail de uma conta que já existe e tem a verificação em duas etapas: a conta é a mesma (mesmos planos), e o app pede o código, ou não pede, se este aparelho for confiável.
3. Cancele na tela do Google: a entrada mostra "Entrada com o Google cancelada".

### 4.6 Sessão e aparelho confiável (Fase 2B, H0)

A verificação em duas etapas voltava a ser pedida depois de um dia. O que conferir no painel e o que mudou no app:

- **Authentication → Sessions**: no plano gratuito, "Time-box user sessions" e "Inactivity timeout" ficam em **0 (nunca)** e só mudam no plano Pro. Conferido pelo responsável em 09/12/2026: estão em 0. Não é a causa.
- **Authentication → Sessions → Refresh token reuse interval**: deixe em **10 s** (padrão). Com várias abas, o app instalado e o navegador renovando o mesmo token ao mesmo tempo, um reúso fora desse intervalo encerra a sessão inteira.
- **iPhone**: o Safari apaga os dados do site depois de 7 dias sem uso (ITP), e o app instalado na tela inicial tem armazenamento separado do Safari. Abrir um link do e-mail ou do WhatsApp abre o Safari, que não tem a sessão do app instalado: lá a entrada pede senha e código de novo.
- **Diagnóstico no app**: quando a sessão termina sem a pessoa tocar em **Sair**, o próximo login grava em **Painel da plataforma → Erros de cliente** a mensagem `Sessão encerrada sem "Sair" em <hora> (aba visible|hidden, online|offline)`. Se aparecer, consulte **Authentication → Logs** na mesma hora, procurando `refresh_token_already_used` ou `session_expired`.
- **Aparelho confiável**: com a caixa "Não pedir o código neste aparelho por 30 dias" marcada, um novo login nesse aparelho (senha ou Google) pede só a primeira etapa. Nada a configurar no painel.

---

## 5. Avisos por e-mail (Brevo, Fase 2B, H5)

Cada aviso do app também pode chegar por e-mail. A pessoa escolhe, por tipo, em **Meu perfil → Notificações por e-mail**:
- **Na hora**: padrão para atribuições, reuniões, menções e mensagens;
- **Resumo diário**: padrão para o resto, um e-mail às 7h no fuso do laboratório;
- **Só no app**.

Cada e-mail tem um link de descadastro de um clique para aquele tipo. O convite pessoal de um plano (H1) também sai por e-mail quando a coordenação informa o endereço.

O envio usa a API do **Brevo**, no plano gratuito, com **300 e-mails por dia**. Perto do limite (270 no dia), só sai o que é "na hora", e o resumo fica para o dia seguinte.

**Nada sensível no e-mail.** Ele leva só:
- o título e o texto curto do aviso, que nunca trazem valor de bolsa nem texto de relatório;
- o link para o app.

A Edge Function `enviar-emails` é o carteiro: lê a fila `email_outbox`, envia e tenta de novo com intervalo crescente, até 5 vezes. Ela é a quarta função com a chave de serviço (com `agenda-ics`, `agenda-sync` e `conexoes-oauth`). A varredura do CI só aceita essas quatro, e nunca a `mcp`.

### 5.1 Conta no Brevo (uma vez, gratuita)

1. Crie a conta em https://www.brevo.com (plano **Free**).
2. Em **Senders, Domains & Dedicated IPs → Senders**, cadastre o remetente, por exemplo `avisos.labmanager@gmail.com` ou um e-mail institucional, e confirme pelo link que chega nele.
3. Se houver domínio próprio, em **Domains** autentique o domínio (registros **SPF**, **DKIM** e **DMARC** no DNS). Sem domínio, o e-mail sai, mas tem mais chance de cair no spam. Peça às pessoas para marcar "não é spam" na primeira vez.
4. Em **SMTP & API → API Keys**, gere uma chave (`xkeysib-…`). Ela só aparece uma vez. É a aba **Chaves API e MCP**, não a de chave SMTP.
5. **Verifique o telefone da conta** quando o Brevo pedir. Sem isso, a conta não envia.
6. Em **Configurações → Segurança → IPs autorizados**, **desative o bloqueio de IPs não autorizados para as chaves API**. O Supabase envia de endereços que mudam, e com o bloqueio ligado o Brevo segura cada envio pedindo para "verificar um novo IP". O primeiro teste na homologação (10/12/2026) parou aí.

### 5.2 Supabase (cada ambiente)

1. **Edge Functions → Secrets**:

   | Secret | Valor |
   |---|---|
   | `BREVO_API_KEY` | a chave `xkeysib-…` |
   | `EMAIL_REMETENTE` | o remetente verificado no passo 5.1.2 |
   | `APP_URL` | já existe (§4.2) |

2. Aplique a migração `20261218000001` e publique as funções (§1.2; o workflow já inclui `enviar-emails`).
3. **Envio na hora e de 10 em 10 minutos** (igual ao §4.3; precisa de `pg_cron` e `pg_net`). No **SQL Editor**, troque `<ref>` e a chave. A chave é a `service_role` **legada**, que começa com `eyJ`, em **Project Settings → API Keys → Legacy API Keys**. As chaves novas (`sb_secret_…`) não passam pela verificação de JWT da função. O Supabase vai aposentar as chaves legadas, e a troca está no backlog.

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/enviar-emails', 'enviar_emails_url');
select vault.create_secret('<service_role JWT>', 'enviar_emails_key');
select cron.schedule('lab-enviar-emails', '*/10 * * * *', $job$
  select net.http_post(
    url := s.url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.chave, 'Content-Type', 'application/json'),
    body := '{}'::jsonb)
  from (select
      (select decrypted_secret from vault.decrypted_secrets where name = 'enviar_emails_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'enviar_emails_key') as chave) s
  where s.url is not null and s.chave is not null;
$job$);
```

Com os dois segredos no Vault, cada aviso "na hora" também chama a função na mesma hora (pg_net). O cron de 10 em 10 minutos manda os resumos e tenta de novo o que falhou.

### 5.3 O mesmo Brevo para os e-mails do login (Supabase Auth)

A recuperação de senha e a confirmação de e-mail passam a sair pelo Brevo, sem o limite baixo do servidor de e-mail padrão do Supabase.

1. No Brevo, em **SMTP & API → SMTP**, copie o **login** e gere uma **chave SMTP**.
2. No Supabase, em **Authentication → Emails → SMTP Settings**, ligue **Enable Custom SMTP**:
   - **Sender email**: o remetente verificado; **Sender name**: `lab-manager`;
   - **Host**: `smtp-relay.brevo.com`; **Port**: `587`;
   - **Username**: o login SMTP; **Password**: a chave SMTP.
3. Em **Authentication → Rate Limits**, ajuste **Emails sent per hour** (por exemplo, 30). Esses e-mails contam nos mesmos 300 por dia.

### 5.4 Teste de fumaça (homologação)

1. Com uma conta de teste, em **Meu perfil → Notificações por e-mail**, deixe **Tarefa atribuída** em **Na hora**.
2. Pela coordenação, atribua uma atividade a essa conta (H3). O e-mail chega em até 1 minuto (com pg_net) ou em até 10 (só com o cron).
3. Clique em **Descadastrar** no rodapé: a página confirma, e o tipo passa a **Só no app**.
4. Em **Esqueci minha senha**, o e-mail de recuperação chega pelo remetente do Brevo.
5. No SQL Editor, `select status, count(*) from public.email_outbox group by 1;` mostra os enviados e as falhas (com `last_error`).

---

## 6. Custos esperados

R$ 0.
- A `agenda-ics` só roda quando um calendário relê o link, algumas vezes por dia por pessoa, muito abaixo do limite gratuito de invocações de Edge Functions do Supabase. As respostas trazem `Cache-Control: private, max-age=900`.
- A `mcp` roda uma vez por pergunta ao assistente, com os tetos de 300 consultas e 20 ações por pessoa por dia.
- O servidor OAuth do Supabase não tem custo extra.
- A Google Calendar API é gratuita dentro da cota padrão, muito acima do uso de um laboratório.
- O login com Google do Supabase Auth não tem custo extra.
- O Brevo gratuito manda até 300 e-mails por dia (avisos e e-mails do login juntos); acima disso, só com um plano pago do Brevo.
- O custo da IA é do plano de cada pessoa.
