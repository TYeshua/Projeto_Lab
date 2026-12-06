# Roteiro do Piloto (`docs/PILOTO.md`)

Guia passo a passo para colocar o **lab-manager** no ar com dois ambientes no plano gratuito (homologação e produção), receber os primeiros laboratórios e acompanhar o piloto com segurança.

Siga os itens **na ordem numerada**.

---

## 1. Criar os dois projetos no Supabase e configurar secrets e variáveis

O plano gratuito do Supabase permite **2 projetos ativos**. Use:
- **Projeto 1 — Homologação (`lab-manager-homolog`):** para testes seus e validação de cada nova versão antes de ir para os bolsistas.
- **Projeto 2 — Produção (`lab-manager-prod`):** apenas para os laboratórios reais do piloto. Nenhum teste automatizado toca este ambiente.

### 1.1 No Supabase (repita para Homologação e Produção)
1. Acesse [supabase.com](https://supabase.com), crie o projeto escolhendo a região mais próxima (ex.: `South America (São Paulo)` ou `US East`).
2. Guarde a senha forte do banco em um cofre de senhas.
3. Em **Project Settings → API**, anote:
   - `Project URL` (`https://<ref>.supabase.co`)
   - `anon public` key (vai na Vercel)
   - `service_role` key (**secreta**: vai **somente** nos secrets do GitHub; nunca no frontend)
4. Em **Project Settings → Database → Connection string**, escolha **Session pooler** (porta `5432`, compatível com IPv4 do GitHub Actions) e copie a URI `postgresql://postgres.<ref>:<SENHA>@aws-0-<regiao>.pooler.supabase.com:5432/postgres`.

### 1.2 No GitHub (Secrets de Actions)
Acesse **Repositório → Settings → Secrets and variables → Actions → New repository secret** e cadastre:

| Secret | Ambiente | Uso |
|---|---|---|
| `HOMOLOG_DB_URL` | Homologação | Workflow `aplicar-migracoes.yml` (homologação) |
| `PROD_DB_URL` | Produção | Workflow `aplicar-migracoes.yml` (produção) |
| `SUPABASE_DB_URL` | Produção | Workflow `robo-diario.yml` (keep-alive, uso, dump e limpeza) |
| `SUPABASE_URL` | Produção | Workflow `robo-diario.yml` (API de Storage) |
| `SUPABASE_SERVICE_ROLE_KEY` | Produção | Workflow `robo-diario.yml` (somente aqui; nunca na Vercel) |
| `BACKUP_PASSPHRASE` | Produção | Frase-senha aleatória (`openssl rand -base64 32`) para criptografar o backup semanal |

### 1.3 Na Vercel
No projeto conectado ao repositório (`Root Directory: frontend`), abra **Settings → Environment Variables**:
- **Production:** configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores do projeto **Produção**.
- **Preview:** configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os valores do projeto **Homologação**.

---

## 2. Aplicar as migrações pelo GitHub (homologação → produção)

1. No GitHub, abra a aba **Actions → aplicar-migracoes → Run workflow**.
2. Selecione branch `main`, ambiente **`homologacao`**, digite exatamente **`APLICAR`** no campo de confirmação e execute.
3. Confira no log do job se `supabase migration list` mostra todas as migrações aplicadas sem erro.
4. Só depois da homologação verde, rode o mesmo workflow com branch `main`, ambiente **`producao`** e confirmação **`APLICAR`**. O workflow bloqueia automaticamente a produção se o mesmo commit de `main` ainda não constar no `public.deploy_log` da homologação.
5. **Se algum ambiente na nuvem recebeu o `seed.sql` por engano:** abra o **SQL Editor** do painel do Supabase, cole e revise `scripts/sql/limpar_seed_nuvem.sql` e execute-o para remover os usuários fictícios (`@lab.local`).

---

## 3. Configurar URLs de autenticação (Auth)

Em **Authentication → URL Configuration** de **cada projeto** no Supabase:
- **Site URL:**
  - Produção: `https://<seu-dominio-producao>.vercel.app`
  - Homologação: `https://<seu-preview-ou-homolog>.vercel.app`
- **Redirect URLs (adicione os dois endereços):**
  - `https://<seu-dominio>/entrar`
  - `https://<seu-dominio>/nova-senha`
- Em **Authentication → Providers → Email**, mantenha **Confirm email** ativado.

---

## 4. Configurar servidor de e-mail próprio (SMTP — obrigatório!)

> **Atenção:** sem SMTP próprio, o serviço padrão do Supabase **só envia e-mails para membros da organização do projeto** e tem limite baixíssimo. Sem este passo, os bolsistas **não recebem** o link de confirmação de cadastro nem a recuperação de senha.

### Opção A — Brevo (gratuito até 300 e-mails/dia, funciona sem domínio próprio)
1. Crie uma conta gratuita em [brevo.com](https://www.brevo.com/).
2. Em **Senders, Domains & Dedicated IPs → Senders**, adicione e confirme um endereço de e-mail seu (ex.: um Gmail institucional ou do laboratório).
3. Em **SMTP & API → SMTP**, gere uma **SMTP Key** e anote:
   - **Host:** `smtp-relay.brevo.com`
   - **Port:** `587`
   - **Username:** o login SMTP mostrado no painel da Brevo
   - **Password:** a SMTP Key gerada
4. No Supabase, abra **Project Settings → Authentication → SMTP Settings**, ative **Enable Custom SMTP** e preencha:
   - `Sender email`: o e-mail verificado na Brevo
   - `Sender name`: `lab-manager`
   - `Host`, `Port`, `Username`, `Password` acima.

### Opção B — Resend (se você tiver domínio próprio, gratuito até 3.000 e-mails/mês)
1. Crie conta em [resend.com](https://resend.com/) e valide os registros DNS (SPF/DKIM) do seu domínio em **Domains**.
2. Em **API Keys**, crie uma chave com permissão **Sending access**.
3. No Supabase (**SMTP Settings**):
   - **Host:** `smtp.resend.com`
   - **Port:** `465` (ou `587`)
   - **Username:** `resend`
   - **Password:** sua API key (`re_...`)
   - **Sender email:** `nao-responda@seudominio.edu.br`
   - **Sender name:** `lab-manager`

### Como testar o envio
1. Cadastre uma conta de teste com um e-mail **externo** (que não seja membro do projeto no Supabase) em `/cadastro`.
2. Confirme que o e-mail chega em até 1 minuto (verifique a caixa de spam na primeira vez) e que o link abre `/entrar`.
3. Teste também `/recuperar-senha` e verifique que o link abre `/nova-senha`.

---

## 5. Revisar limites de taxa (Rate Limits) para cadastro em turma

Quando um laboratório reúne 20 a 40 bolsistas na mesma sala usando o **mesmo Wi-Fi da universidade**, todas as requisições saem pelo **mesmo endereço IP público**. Os limites padrão do Supabase podem bloquear a turma no meio da sessão.

No Supabase, abra **Authentication → Rate Limits** (confira os valores atuais ali antes de mudar) e ajuste para o piloto:

| Limite no painel | Sugestão para o piloto | Motivo |
|---|---|---|
| **Rate limit for sending emails** (e-mails/hora) | `100` a `200` / hora (respeitando a cota do seu SMTP) | Permite cadastrar 1 a 2 turmas no mesmo horário |
| **Rate limit for sign-ups / sign-ins por IP** | `120` requisições / 5 minutos (ou `300` / hora) | Evita bloqueio quando 40 alunos criam conta no mesmo Wi-Fi |
| **Rate limit for token refreshes / verificações** | Manter padrão ou `150` / 5 minutos | Garante abertura simultânea de planos e relatórios |

Depois das semanas de implantação em massa, você pode reduzir novamente os limites se desejar.

---

## 6. Modelos de e-mail em português (prontos para colar)

No Supabase, abra **Authentication → Email Templates** e cole os textos abaixo:

### 6.1 Confirm signup (Confirmação de cadastro)
- **Subject:** `Confirme seu cadastro no lab-manager`
- **Body (HTML):**
```html
<h2>Bem-vindo(a) ao lab-manager</h2>
<p>Recebemos o seu pedido de cadastro. Clique no botão abaixo para confirmar seu e-mail e ativar sua conta:</p>
<p><a href="{{ .ConfirmationURL }}">Confirmar meu e-mail</a></p>
<p>Depois da confirmação, volte à tela de entrada e faça login com o e-mail e a senha escolhidos.</p>
<p>Se você não pediu este cadastro, basta ignorar esta mensagem.</p>
```

### 6.2 Reset password (Recuperação de senha)
- **Subject:** `Redefinição de senha no lab-manager`
- **Body (HTML):**
```html
<h2>Redefinir senha</h2>
<p>Você solicitou a criação de uma nova senha no lab-manager. Clique no link abaixo para continuar:</p>
<p><a href="{{ .ConfirmationURL }}">Definir nova senha</a></p>
<p>Se você não fez este pedido, ignore este e-mail — sua senha atual continua valendo.</p>
```

### 6.3 Change email address (Troca de e-mail)
- **Subject:** `Confirme a troca do seu e-mail no lab-manager`
- **Body (HTML):**
```html
<h2>Confirmar novo e-mail</h2>
<p>Clique no link abaixo para confirmar a atualização do endereço de e-mail da sua conta no lab-manager:</p>
<p><a href="{{ .ConfirmationURL }}">Confirmar novo e-mail</a></p>
<p>Se você não solicitou esta alteração, ignore esta mensagem.</p>
```

---

## 7. Tornar-se administrador da plataforma (`/admin`)

A tabela `public.platform_admins` não aceita escrita pelo aplicativo por segurança. Para se incluir:
1. Crie sua conta normalmente no aplicativo (em homologação e em produção).
2. No painel do Supabase, abra **Authentication → Users**, encontre seu e-mail e copie o **User UID** (formato UUID).
3. Abra **SQL Editor** e execute (substituindo pelo seu UUID):
```sql
insert into public.platform_admins (user_id)
values ('SEU-UUID-AQUI')
on conflict (user_id) do nothing;
```
4. Recarregue o aplicativo: o link **Admin** aparecerá no menu superior, dando acesso a `/admin`.

---

## 8. Teste de fumaça em homologação (antes de convidar laboratórios)

Execute este roteiro completo no ambiente de **homologação**:
1. Crie **2 laboratórios** (`Lab 1` e `Lab 2`), cada um com pelo menos 1 projeto.
2. No `Lab 1`, gere um **convite com aprovação automática** e baixe o **QR code** (teste a leitura pela câmera do celular).
3. Cadastre usuários cobrindo os níveis (`IC`, `Mestrado`, `Doutorado`, `Pós-doc`) e papéis (`Pesquisador`, `Revisor`, `Orientador` e `Vice-coordenação`).
4. Preencha e envie um Plano de Trabalho completo em 6 abas; homologue-o com periodicidade semanal.
5. Envie um relatório periódico **com foto pelo celular** (confirme que a imagem chega em WebP ≤ 150 KB).
6. Revise o relatório pela **Fila de revisão** (`/revisoes`) e valide o progresso em `/planos/:id`.
7. Abra `/lab/:labId/piloto`, filtre por nível acadêmico e baixe o CSV (abra no Excel para conferir acentos e colunas).
8. Envie uma mensagem em **Dar opinião**, abra `/admin` e confira os cartões de uso, a tabela dos 2 laboratórios e a opinião listada.
9. Confirme que ninguém do `Lab 1` vê dados do `Lab 2`.

---

## 9. Roteiro de implantação por laboratório (sessão de 20 minutos)

Combine com cada coordenador(a) antes da sessão:
1. **Preparação (5 min antes):** o(a) coordenador(a) cria o laboratório em `/comecar` (escolhendo o fuso horário correto), cria os projetos guarda-chuva em `/lab/:labId` e gera um convite com **aprovação automática** (usos suficientes para a turma, até 500) projetando o **QR code** na tela.
2. **Sessão com a turma (20 min):**
   - Os bolsistas leem o QR code pelo celular ou abrem o link, fazem o cadastro escolhendo o **nível acadêmico** e aceitam os termos.
   - Confirmam o e-mail e entram direto no projeto (sem fila de aprovação manual).
   - Ainda na sala, cada bolsista clica em **Novo plano** e preenche pelo menos as abas 1 e 2 (garantindo que já sabem usar o autosave).
3. **Configuração da supervisão:** após a turma entrar, o(a) coordenador(a) designa **orientadores** (na aba *Orientações*) e **revisores** (na aba *Membros*) e, se desejar, uma **vice-coordenação** em `/lab/:labId`.
4. **Homologação:** conforme os bolsistas enviam seus planos, a coordenação revisa e homologa, gerando os prazos periódicos automaticamente no servidor.

---

## 10. Rotina semanal do mantenedor (10 minutos toda segunda-feira)

1. Abra `/admin` em produção:
   - Confira os cartões **Banco de dados** e **Bucket de imagens** (`● Normal`, `▲ Atenção` ou `■ Crítico`).
   - Confira o **Último batimento do robô** (deve ter menos de 24 h).
   - Leia as novas **Opiniões e pedidos** (atenção especial a itens do tipo `Pedido de exclusão` ou `Problema`).
   - Revise os novos **Erros de cliente** e anote padrões repetidos para correção.
2. No GitHub (**Actions → robo-diario**), confirme que os jobs `keepalive`, `uso`, `backup` e `limpeza` da semana ficaram verdes.

---

## 11. Rotina mensal: backup completo das imagens no seu computador

O backup semanal no GitHub guarda o banco inteiro + imagens dos últimos 8 dias (para caber nos 500 MB gratuitos de artefatos do GitHub). Uma vez por mês, baixe o **backup completo das imagens** para o seu computador e copie-o para um HD externo ou nuvem institucional criptografada.

No seu computador (com Python 3.12 instalado):
```bash
# Linux / macOS:
export SUPABASE_URL="https://<ref-producao>.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="<SERVICE_ROLE_KEY_PRODUCAO>"
python scripts/storage_robo.py backup-completo --saida "./backups/imagens-$(date +%Y-%m)"
```

```powershell
# Windows (PowerShell):
$env:SUPABASE_URL = "https://<ref-producao>.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "<SERVICE_ROLE_KEY_PRODUCAO>"
python scripts/storage_robo.py backup-completo --saida ".\backups\imagens-$(Get-Date -Format 'yyyy-MM')"
```

Guarde a pasta gerada (que contém todas as fotos e o `manifesto.json`) junto com o último `backup.tar.gz.gpg` baixado do GitHub Actions em local seguro e fora da pasta do repositório Git.

---

## 12. Limites do plano gratuito e o que fazer em "▲ Atenção"

| Recurso | Limite gratuito | Quando dispara alerta | O que fazer se atingir "▲ Atenção" (≥ 70%) |
|---|---|---|---|
| **Banco de dados (Supabase)** | 500 MB | `uso` falha > 70% (350 MB); `/admin` mostra ▲ a partir de 70% | Verificar se `limpeza` está rodando (`client_errors > 90d`), arquivar dados de turmas antigas encerradas ou avaliar upgrade para Supabase Pro |
| **Bucket `evidencias` (Supabase Storage)** | 1 GB | `uso` falha > 70% (700 MB); `/admin` mostra ▲ a partir de 70% | Confirmar que a compressão ≤ 150 KB está ativa e que `limpar-orfas --apagar` rodou; fazer backup completo local e arquivar fotos de bolsas concluídas ou migrar Storage |
| **Artefatos do GitHub Actions** | 500 MB | Retenção ajustada para 35 dias (~5 backups semanais) | Apagar artefatos antigos em **Actions → robo-diario** após copiar o backup mensal para o computador |
| **E-mails SMTP** | Brevo: 300/dia · Resend: 3.000/mês | Monitorar painel do provedor SMTP | Escalonar sessões de cadastro por laboratório em dias/horários diferentes |

---

## 13. Como atender pedidos de exclusão de conta

Quando um usuário clica em **Solicitar exclusão da conta** em `/perfil`, o pedido aparece em `/admin` com o tipo **Pedido de exclusão**:
1. Confirme por e-mail com o(a) solicitante e com a coordenação do laboratório se há pendências ou exigência de guarda dos relatórios da bolsa (prazo provisório: 5 anos).
2. Se confirmado o encerramento completo:
   - Exporte os registros necessários para o arquivo do laboratório (caso a coordenação precise manter histórico institucional).
   - No painel do Supabase, remova os arquivos de evidência associados no bucket `evidencias` (se aplicável) e exclua o usuário em **Authentication → Users → Delete user**.
3. Responda por e-mail confirmando a conclusão do pedido.

---

## 14. Teste de uso antes de abrir para todos os laboratórios

Antes de liberar o piloto para toda a turma, faça um teste rápido de observação com **3 a 5 pessoas** (idealmente misturando IC, pós-graduação e coordenação):
1. Peça para realizarem tarefas reais **sem dar dicas**:
   - entrar por um link de convite e criar conta;
   - preencher um plano de trabalho;
   - enviar um relatório com foto pelo celular;
   - revisar um relatório pela fila.
2. **Não ajude enquanto tentam** — anote exatamente onde hesitam, que botão não encontram ou qual texto gera dúvida.
3. Transforme os pontos recorrentes em ajustes rápidos antes da sessão de implantação com a turma inteira.

---

## 15. Verificação em duas etapas (Fase 2A)

A coordenação e a vice-coordenação só usam a gestão com a verificação em duas etapas ativa: senha e código de um aplicativo autenticador (Microsoft Authenticator, Google Authenticator, Authy ou outro aplicativo TOTP). O administrador da plataforma tem **14 dias** de carência a partir da aplicação da migração `20261210000001` (ou da inclusão em `platform_admins`); depois disso, `/admin` só abre com o código. Para as demais pessoas, a verificação é opcional.

### 15.1 Ligar no Supabase (homologação e produção, antes de aplicar a migração)

1. No painel do projeto, abra **Authentication → Multi-Factor** (lista *Configuration*; endereço `https://supabase.com/dashboard/project/<id-do-projeto>/auth/mfa`).
2. Em **TOTP (App Authenticator)**, deixe **Enabled** (cadastro e verificação ligados; "Verify Enabled" não deixa cadastrar). Nos projetos hospedados ele costuma já vir ligado; no plano gratuito, está incluído. O fator por SMS não é usado.
3. Mantenha o limite de fatores por usuário em 10 (padrão).
4. Salve. Localmente, o equivalente já está em `supabase/config.toml` (`[auth.mfa.totp]`).

**Atenção:** aplicar a migração antes de ligar o TOTP trava a coordenação: o banco passa a exigir o código, e o aplicativo não consegue cadastrar o autenticador.

### 15.2 Primeiro acesso depois da migração

- Coordenação e vice veem a tela **"Ative a verificação em duas etapas"** no lugar das telas do app. O cadastro leva cerca de 2 minutos: QR code (ou a chave para digitar), primeiro código e os 10 códigos de recuperação, mostrados uma única vez.
- Quem cria um laboratório novo ativa a verificação antes de ver o formulário.
- O administrador vê um aviso com a data-limite da carência.

### 15.3 Pessoa sem o celular e sem os códigos de recuperação

Não há e-mail de recuperação do segundo fator. O atendimento é manual, depois de confirmar a identidade da pessoa por outro canal (pessoalmente ou pela coordenação):
1. **Authentication → Users**, abra o usuário e, em **Multi-factor authentication** (ou **Factors**), apague o fator.
2. Se o painel não mostrar essa opção, use o **SQL Editor**:
```sql
delete from auth.mfa_factors where user_id = 'UUID-DA-PESSOA';
```
3. A remoção fica registrada em `audit_log` (`MFA_REMOVIDO`). No próximo acesso, a pessoa cadastra o aplicativo de novo.
