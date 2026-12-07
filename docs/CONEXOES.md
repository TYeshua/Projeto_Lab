# Conexões do lab-manager — roteiro do usuário

Passo a passo para ligar, **primeiro na homologação**, o que depende da nuvem: as Edge Functions, a agenda assinada e, nas etapas seguintes, o assistente de IA e as agendas Google e Microsoft. O agente de engenharia prepara o código, mas **não** aplica nem publica nada na nuvem. Cada passo abaixo é seu.

> **Estado em 07/12/2026:** prontas as etapas **IA-1** (agenda assinada por link ICS), **IA-2** (conector de assistentes de IA, leitura) e **IA-3** (ações pelo assistente, sempre com confirmação). As seções das etapas seguintes entram neste arquivo quando elas forem entregues.

---

## 1. Publicar as Edge Functions (uma vez por ambiente)

As funções ficam em `supabase/functions/`:

| Função | O que faz | `verify_jwt` | Situação |
|---|---|---|---|
| `agenda-ics` | Feed de calendário por link (`GET /agenda-ics/<token>.ics`) | `false` (o próprio link é a credencial) | **Pronta (IA-1)** |
| `mcp` | Conector de assistentes de IA (11 leituras e 8 ações com confirmação) | `false` (OAuth do MCP feito dentro da função) | **Pronta (IA-2 e IA-3)** |
| `agenda-sync` | Espelha reuniões no Google Agenda e no Outlook | `true` | Responde 501 até a IA-4 |
| `conexoes-oauth` | Conectar e desconectar agendas externas | `false` (a rota de retorno do provedor não traz o JWT do app) | Responde 501 até a IA-4 |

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

## 4. Custos esperados

R$ 0.
- A `agenda-ics` só roda quando um calendário relê o link, algumas vezes por dia por pessoa, muito abaixo do limite gratuito de invocações de Edge Functions do Supabase. As respostas trazem `Cache-Control: private, max-age=900`.
- A `mcp` roda uma vez por pergunta ao assistente, com os tetos de 300 consultas e 20 ações por pessoa por dia.
- O servidor OAuth do Supabase não tem custo extra.
- O custo da IA é do plano de cada pessoa.
