# lab-manager

Plataforma web multiusuário para gestão de Planos de Trabalho, relatórios periódicos e acompanhamento de aderência em laboratórios de pesquisa acadêmica, projetada com **custo zero de infraestrutura**.

## Arquitetura

| Camada | Tecnologia | Papel |
|---|---|---|
| **Frontend** | React + Vite + TypeScript + Tailwind CSS | Interface SPA hospedada na Vercel |
| **Motor de regras** | Pacote Python puro (`engine/`) via Pyodide em Web Worker | Cálculos determinísticos de slots, silêncio, aderência e semáforo (somente stdlib) |
| **Dados e Segurança** | Supabase (PostgreSQL 17, Auth, RLS, Triggers) | Autorização por Row Level Security (RLS), trilha de auditoria e imutabilidade no banco |
| **Automação** | GitHub Actions (`ci.yml` e `robo-diario.yml`) | Integração contínua, keep-alive diário e backup semanal criptografado |

---

## 1. Pré-requisitos

Instale as seguintes ferramentas antes de iniciar o ambiente local:

- **Git** (2.40+)
- **Node.js LTS** (20 ou superior) e **npm**
- **Python 3.12**
- **Docker Desktop** (em execução para subir os contêineres locais do Supabase)
- **Supabase CLI** (`v3.5.0` ou compatível via `npx supabase`)

---

## 2. Configuração e Execução Local do Zero

### 2.1 Clonar o repositório

```bash
git clone <URL_DO_REPOSITORIO> lab-manager
cd lab-manager
git checkout fase-1a
```

### 2.2 Subir o Supabase local e aplicar migrações + seed

Com o **Docker Desktop** aberto e em execução:

```bash
supabase start
supabase db reset
```

Ao término de `supabase start`, copie os valores exibidos de `API URL` (ex.: `http://127.0.0.1:54321`) e `anon key` (ou consulte a qualquer momento com `supabase status`).

> **Importante:** nunca utilize a chave `service_role` no frontend.

### 2.3 Configurar variáveis de ambiente do frontend

Copie o arquivo de exemplo e preencha com a URL e a chave pública `anon` do seu Supabase local (ou projeto Supabase Cloud):

```bash
cp frontend/.env.example frontend/.env
```

Conteúdo esperado em `frontend/.env`:

```env
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<SUA_ANON_KEY_LOCAL>
```

### 2.4 Instalar dependências e iniciar o servidor de desenvolvimento

```bash
cd frontend
npm ci
npm run dev
```

O hook `predev` executa automaticamente `scripts/sync-engine.mjs`, copiando `engine/engine/*.py` para `frontend/public/engine/` e gerando o `manifest.json` com hashes SHA-256.

Acesse no navegador:

- `http://localhost:5173/` — Página inicial da Fase 0
- `http://localhost:5173/diagnostico` — Painel de diagnóstico (conectividade `rpc('health')`, carga do Pyodide no Web Worker e execução de `exemplo_diagnostico`)

---

## 3. Como Executar Cada Suíte de Testes

### 3.1 Pacote Python (`engine/` e `scripts/notificar.py`)

Na raiz do repositório, crie e ative um ambiente virtual com Python 3.12:

```bash
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1

python -m pip install "./engine[dev]"
```

Rode lint, verificação estrita de tipos e testes com cobertura mínima de 90%:

```bash
ruff check --config engine/pyproject.toml engine scripts
mypy --config-file engine/pyproject.toml --strict engine scripts
cd engine && pytest -v
```

Para executar manualmente o script de notificações da Fase 0 em modo simulação (`--dry-run`):

```bash
python scripts/notificar.py --dry-run --fixture scripts/fixtures/pesquisadores_exemplo.json
```

### 3.2 Banco de dados (pgTAP)

Com o Supabase local em execução (`supabase start`):

```bash
supabase db reset
supabase test db
```

### 3.3 Frontend — Lint, TypeScript, Unidade (Vitest) e Build

```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

### 3.4 Frontend — Testes de Fumaça E2E (Playwright)

Na primeira execução, instale o navegador Chromium gerenciado pelo Playwright:

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

- **T-FE-05** valida que `/diagnostico` carrega o motor Python até `"Pronto"` em até 90 s e que o botão `"Rodar teste"` exibe `ATENCAO` e `33.3`.
- **T-FE-06** valida que o cartão Supabase exibe `"Conectado"` quando `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` estão definidos (caso ausentes, o teste é pulado com mensagem explícita).

---

## 4. Configuração dos Secrets do Robô Diário (GitHub Actions)

O workflow `.github/workflows/robo-diario.yml` executa duas rotinas automáticas no Supabase Cloud:

1. **Keep-alive diário** (`17 10 * * *` UTC — 07:17 em Belém, UTC-3): chama `select public.registrar_heartbeat('github-actions');` para evitar hibernação do projeto gratuito e expurgar registros com mais de 30 dias.
2. **Backup semanal** (`37 10 * * 0` UTC — domingo, 07:37 em Belém) ou disparo manual (`workflow_dispatch`): gera `roles.sql`, `schema.sql` e `data.sql`, compacta em `backup.tar.gz`, criptografa simetricamente via GPG (`backup.tar.gz.gpg`) e armazena como artefato do GitHub Actions por 90 dias.

No repositório do GitHub, acesse **Settings → Secrets and variables → Actions → New repository secret** e cadastre:

| Secret | Como obter / configurar |
|---|---|
| `SUPABASE_DB_URL` | No painel do Supabase Cloud, abra **Project Settings → Database → Connection string**, selecione o modo **Session pooler** (IPv4 compatível com runners do GitHub Actions, porta `5432` no host `aws-0-<regiao>.pooler.supabase.com`) e copie a URI completa `postgresql://postgres.<project_ref>:<SUA_SENHA_DO_BANCO>@aws-0-<regiao>.pooler.supabase.com:5432/postgres`. |
| `BACKUP_PASSPHRASE` | Gere uma frase-senha forte e aleatória (ex.: `openssl rand -base64 32`) e guarde cópia segura em um cofre de senhas; ela será necessária para descriptografar `backup.tar.gz.gpg` com `gpg -d backup.tar.gz.gpg > backup.tar.gz`. |

---

## 5. Estrutura do Monorepo

```text
lab-manager/
├── .github/workflows/
│   ├── ci.yml
│   └── robo-diario.yml
├── engine/
│   ├── engine/
│   │   ├── __init__.py
│   │   ├── prazos.py
│   │   ├── aderencia.py
│   │   └── api.py
│   ├── tests/
│   └── pyproject.toml
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   ├── tests/
│   └── seed.sql
├── scripts/
│   ├── fixtures/
│   └── notificar.py
├── frontend/
│   ├── scripts/sync-engine.mjs
│   ├── src/
│   ├── tests/e2e/
│   ├── vercel.json
│   ├── .env.example
│   └── package.json
├── docs/relatorios/FASE-0.md
├── .gitignore
└── README.md
```

---

## Fase 1A — contas, convites e Plano de Trabalho

### O que existe agora

- **Contas:** cadastro, entrada, recuperação de senha (`/entrar`, `/cadastro`, `/recuperar-senha`, `/nova-senha`).
- **Coordenador:** cria o laboratório (`/comecar`), os projetos e gera convites (`/lab`, `/lab/projetos/:id`), aprova ou recusa pedidos de entrada.
- **Convite:** o link `/convite/<código>` leva ao cadastro e o pedido é enviado sozinho depois do login (o código fica guardado por 24 h no navegador).
- **Plano de Trabalho em 6 abas** (`/planos/:id/editar`) com salvamento automático (1,5 s), cópia neste aparelho quando cai a internet, verificação pelo motor Python e envio para homologação.
- **Revisão e homologação** (`/planos/:id/revisar`): comentários por campo, pedido de ajustes e aprovação com geração dos prazos de relatório.
- **Banco:** o status do plano só muda pelas funções `submit_plan`, `request_plan_revision`, `approve_plan` e `set_plan_status`; a versão aprovada fica congelada em `plan_versions`.

### Seed (somente local)

`supabase db reset` cria 5 usuários de teste. **Senha de todos: `lab-local-123` (apenas no Supabase local).**
O seed **nunca** deve ir para a nuvem. Se ele já foi aplicado lá, revise e rode `scripts/sql/limpar_seed_nuvem.sql` no SQL Editor do painel do Supabase.

| E-mail | Papel |
|---|---|
| `coord.a@lab.local` | Coordenadora do Laboratório A |
| `coord.b@lab.local` | Coordenador do Laboratório B |
| `revisor.a@lab.local` | Revisor do Projeto A |
| `pesq.a1@lab.local` | Pesquisadora A1 (Projeto A) |
| `pesq.a2@lab.local` | Pesquisador A2 (Projeto A) |

### Tipos do banco no frontend

`frontend/src/types/domain.ts` espelha as tabelas usadas pelo frontend. Com Docker, os tipos completos podem ser gerados com:

```bash
supabase gen types typescript --local > frontend/src/types/database.ts
```

### Regras de validação do plano (Python e SQL)

As regras de erro do plano existem em dois lugares: `engine/engine/validacao.py` (aviso na tela) e `public.validate_plan_snapshot` (garantia no envio). As fixtures em `engine/tests/fixtures/planos/` alimentam os dois testes. Depois de mudar uma fixture, gere de novo o teste SQL:

```bash
python scripts/gerar_teste_paridade.py
```

O `pytest` falha se o arquivo `supabase/tests/004_validation_parity.test.sql` estiver desatualizado.

### Testes de banco sem Docker (Linux)

`scripts/pg-emulado/run.sh` sobe um Postgres 16 que imita o Supabase (papéis `anon`/`authenticated`, `auth.uid()`, privilégios padrão), aplica migrações e seed e roda os testes pgTAP. Requer `postgresql-16`, `postgresql-16-pgtap` e `pg_prove`. **Não substitui** o `supabase test db` do CI, que roda com o Supabase de verdade.

### Testes de ponta a ponta

```bash
cd frontend
npx playwright test
```

Com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` apontando para o Supabase **local**, o fluxo completo (convite → plano → ajustes → homologação) roda junto. Sem essas variáveis, só os testes de páginas públicas e de acessibilidade rodam. Para usar o Chrome instalado no sistema: `PLAYWRIGHT_CHANNEL=chrome npx playwright test`.

### Configuração do Supabase na nuvem (painel)

- **Authentication → URL Configuration:** `Site URL` = endereço da Vercel; acrescente `<endereço>/nova-senha` e `<endereço>/entrar` em *Redirect URLs*.
- **Authentication → Providers → Email:** deixe a confirmação de e-mail ligada.
- Migrações: `supabase db push` (nunca `db reset --remote` em projeto com dados reais).


---

## Fase 1B — relatórios periódicos, imagens e fila de revisão

### O que existe agora

- **Fusão de períodos curtos nas pontas (motor Python):** `engine/engine/prazos.py` funde automaticamente períodos curtos demais no início ou no fim da vigência (`WEEKLY` < 4 dias, `BIWEEKLY` < 7 dias, `MONTHLY` < metade dos dias do mês; planos de 1 período nunca são fundidos).
- **Bucket privado `evidencias` (Supabase Storage):** configurado em `supabase/config.toml` e na migração `20261202000004_phase1b_reports_and_storage.sql`, com limite de **2 MiB** e MIME types restritos a `image/webp`, `image/jpeg` e `image/png`. As políticas de RLS em `storage.objects` usam `storage.foldername(name)` no padrão `<plan_id>/<slot_id>/<uuid>.<ext>` e nunca expõem URLs públicas — toda visualização usa `createSignedUrl` com validade de 1 hora.
- **Compressão de imagens no navegador:** antes do upload, o frontend converte e comprime sob demanda cada foto ou print para **WebP** (máximo de **1280 px** no maior lado, qualidade **0,75**, meta **≤ 150 KB**, com segunda passada automática em **0,6** quando passa de 150 KB) usando `browser-image-compression` (carregado dinamicamente). Arquivos `.heic`/`.heif` (iPhone) são convertidos sob demanda com `heic2any`. O envio aceita escolha de arquivo/câmera, arrastar e soltar, ou colar (`Ctrl+V`), com limite de 6 imagens e 5 links `https://`.
- **Relatórios periódicos (`/planos/:id/relatorios` e `/planos/:id/relatorios/:slotId`):**
  - Na tela inicial (`/`), planos homologados (`APPROVED`) exibem o cartão **Relatório da vez** apontando para o prazo mais urgente (ajuste pedido → atrasado → em aberto → próximo futuro).
  - Rascunho local automático (`localStorage`, expira em 7 dias) para evitar perda em caso de fechamento acidental.
  - Envio via RPC `submit_report` e reenvio após pedido de ajuste via `resubmit_report` (exibindo o comentário do revisor e registrando `resubmitted_at`).
  - Quando o plano exige imagem (`require_image = true`), tanto a interface quanto o banco bloqueiam o envio sem pelo menos uma imagem anexada.
- **Fila de revisão (`/revisoes` e `/revisoes/:reportId`):**
  - Disponível na barra superior com contador de pendências para quem supervisiona ao menos um plano (`can_supervise_plan`: coordenador(a), vice, revisor(a) do projeto ou orientador(a) designado(a)).
  - Ordenada pelos relatórios mais antigos primeiro, destacando os selos **Reenviado** e **Atrasado**.
  - Ações **Validar** (comentário opcional), **Pedir ajuste** e **Sinalizar desvio de escopo** (comentário obrigatório, garantido também no banco) — sempre exigindo que o relatório esteja em `SUBMITTED`. Ao concluir uma revisão, a tela avança automaticamente para o próximo relatório da fila.
  - Galeria acessível com ampliação em modal (fecha com `Esc`, foco preso e devolvido ao botão de origem).
- **Progresso validado (`public.activity_progress`):** view com `security_invoker = true` que consolida o maior percentual de cada atividade considerando apenas relatórios `VALIDATED`, exibido em `/planos/:id` junto aos últimos 5 relatórios.

### Testes da Fase 1B

- **Motor Python (`T-ENG-01`, `T-ENG-1B-01..06`):** `pytest` em `engine/` (cobertura >= 90%).
- **Banco e Storage (`T-DB-1B-01..11`):** `supabase start && supabase db reset && supabase test db` (`supabase/tests/006_phase1b_reports_and_storage.test.sql`).
- **Unidade do frontend (`T-FE-1B-01..05`):** `cd frontend && npm test` (`frontend/src/features/reports/reports.test.tsx`).
- **Fluxo E2E no navegador (`T-FE-1B-06..09`):** `cd frontend && npx playwright test tests/e2e/fluxo-fase1b.spec.ts` (requer Supabase local com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`).

---

## Fase 1C — pronto para o piloto real (vários laboratórios, 150 bolsistas, todos os níveis)

### O que foi adicionado na Fase 1C

- **Níveis acadêmicos e vários laboratórios por pessoa:** nível obrigatório no cadastro (`IC`, `Mestrado`, `Doutorado`, `Pós-doc`, `Outro`), tela de bloqueio para contas sem nível, selos e filtros em toda a interface, rotas `/lab` (seletor) e `/lab/:labId`, página inicial agrupada por laboratório e aviso de nível na orientação.
- **Convites em escala e gestão de membros por RPC:** convites com aprovação automática, limite até 500 usos, QR code SVG (sem rede externa), revogação sem apagar histórico, aprovação em lote e gestão completa de membros exclusivamente via RPCs `security definer`.
- **Meu perfil (`/perfil`), prazos no servidor e fuso do laboratório:** edição de perfil/Lattes, troca de senha, saída voluntária de projeto (`leave_project`), pedido de exclusão de conta, `generate_plan_slots` com 400 casos de paridade Python×SQL, prévia por RPC quando o Pyodide está bloqueado/lento, listas paginadas/filtradas (`review_queue_page`) e `laboratories.timezone` (`plan_today`).
- **Métricas do piloto, opinião, termos e painel `/admin`:** cronômetro ativo de preenchimento (`compose_seconds`), rastreio da última aba do plano (`editor_last_tab`), `pilot_facts` + `engine/piloto.py` (`metricas_piloto`) + `/lab/:labId/piloto` com exportação CSV (BOM UTF-8 + `;`), diálogo acessível `"Dar opinião"`, `ErrorBoundary` e `client_errors`, `/termos`, `/privacidade` e aceite obrigatório (`2026-12`), e painel administrativo agregado `/admin` (sem acesso a textos de relatórios/planos).
- **Operação gratuita, segurança e desempenho:** compressão de imagens para **1280 px / WebP q=0,75 / ≤ 150 KB** (retry q=0,6) com carregamento sob demanda de `browser-image-compression`, `scripts/storage_robo.py` (backup incremental/completo, limpeza de órfãs > 7d e `client_errors` > 90d, alerta de uso > 70%), gerador de carga de 150 bolsistas (`scripts/carga/gerar_carga.sql`) com job `perf` (≤ 150 ms) no CI, cabeçalhos de segurança + CSP em `frontend/vercel.json`, workflow de migrações em dois ambientes (`.github/workflows/aplicar-migracoes.yml`) e guia operacional completo em [`docs/PILOTO.md`](docs/PILOTO.md).

### Novos secrets no GitHub Actions (Fase 1C)

Além de `SUPABASE_DB_URL` e `BACKUP_PASSPHRASE`, configure em **Settings → Secrets and variables → Actions**:

| Secret | Workflow | Finalidade |
|---|---|---|
| `SUPABASE_URL` | `robo-diario.yml` | URL do projeto Supabase de produção (`https://<ref>.supabase.co`) para a API de Storage |
| `SUPABASE_SERVICE_ROLE_KEY` | `robo-diario.yml` | Chave `service_role` do projeto de produção (**exclusiva** nos secrets do GitHub; nunca no frontend) |
| `HOMOLOG_DB_URL` | `aplicar-migracoes.yml` | URI Session Pooler do banco de **homologação** |
| `PROD_DB_URL` | `aplicar-migracoes.yml` | URI Session Pooler do banco de **produção** (só aceita commit de `main` já registrado em homologação) |

Para implantar e operar o piloto do zero, siga o checklist numerado em [`docs/PILOTO.md`](docs/PILOTO.md).
