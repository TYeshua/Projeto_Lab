# Conexões do lab-manager — roteiro do usuário

Passo a passo para ligar, **primeiro na homologação**, o que depende da nuvem: as Edge Functions, a agenda assinada e, nas etapas seguintes, o assistente de IA e as agendas Google e Microsoft. O agente de engenharia prepara o código, mas **não** aplica nem publica nada na nuvem. Cada passo abaixo é seu.

> **Estado em 07/12/2026:** pronta a etapa **IA-1** (agenda assinada por link ICS). As seções das etapas seguintes entram neste arquivo quando elas forem entregues.

---

## 1. Publicar as Edge Functions (uma vez por ambiente)

As funções ficam em `supabase/functions/`:

| Função | O que faz | `verify_jwt` | Situação |
|---|---|---|---|
| `agenda-ics` | Feed de calendário por link (`GET /agenda-ics/<token>.ics`) | `false` (o próprio link é a credencial) | **Pronta (IA-1)** |
| `mcp` | Conector de assistentes de IA | `false` (OAuth do MCP feito dentro da função) | Responde 501 até a IA-2 |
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

1. **Antes:** aplique as migrações pelo `aplicar-migracoes` (veja [PRODUCAO-2A.md](PRODUCAO-2A.md)). A `agenda-ics` depende da `20261212000001`.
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

## 3. Custos esperados

R$ 0. A `agenda-ics` só roda quando um calendário relê o link, algumas vezes por dia por pessoa, muito abaixo do limite gratuito de invocações de Edge Functions do Supabase. As respostas trazem `Cache-Control: private, max-age=900`.
