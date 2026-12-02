# lab-manager

Plataforma web multiusuário para gestão de Planos de Trabalho, relatórios periódicos e acompanhamento de aderência em laboratórios de pesquisa acadêmica, projetada com **custo zero de infraestrutura**.

## Arquitetura (Fase 0)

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
git checkout fase-0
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
