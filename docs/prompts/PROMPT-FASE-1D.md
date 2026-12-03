# PROMPT DE DESENVOLVIMENTO — FASE 1D · lab-manager
## Identidade visual e refino completo de UX/UI

> Especificação oficial da Fase 1D. Antes de começar, leia:
> - `docs/auditoria/AUDITORIA-FASE-1C.md`;
> - `docs/relatorios/FASE-1C.md`.
>
> Tudo o que as fases anteriores definiram continua valendo. **Esta fase não muda regra de negócio nem banco de dados**: muda a aparência, a organização das telas, a escrita e a acessibilidade.
>
> **Em caso de conflito entre uma skill e este documento, este documento vence.** As skills são ferramentas de método; a direção visual está decidida aqui.

### Objetivo

Hoje o app funciona, mas tem a cara de um app gerado por IA: Inter com Space Grotesk, azul padrão do Tailwind, cartões brancos com cantos muito arredondados sobre fundo cinza, um monograma "LM", símbolos Unicode no lugar de ícones e nove botões iguais no cabeçalho.

O objetivo é uma interface **técnica, calma e premium**, com identidade própria, usando as três cores definidas pelo usuário na proporção **60 / 30 / 10**:

| Cor | Papel | Proporção |
|---|---|---|
| **Branco gelo** | Fundo e superfícies | 60% |
| **Petróleo profundo** | Estrutura, texto, navegação e ações | 30% |
| **Pêssego suave** | "Sua vez": o que pede atenção agora | 10% |

O usuário precisa sentir, em qualquer tela, que é um instrumento sério de laboratório: preciso, legível, rápido no celular, e acessível para todo mundo.

---

## 0. Ponto de partida e regras desta fase

1. **Base:** a branch `fase-1c` com o commit do auditor `7638d66` (auditoria 1C). Rode o CI; com tudo verde, faça o merge do pull request `fase-1c` → `main` e crie `fase-1d` a partir de `main`.
2. **Proibido nesta fase:**
   - mudar migração, RPC, política do banco ou regra de negócio;
   - remover funcionalidade.

   Se um ajuste visual depender disso, registre em "Perguntas para o usuário" e siga sem ele.
3. **Testes existentes continuam passando.** Os testes E2E encontram elementos por rótulo e papel. Preserve os nomes acessíveis; quando um texto mudar de propósito, atualize o teste no mesmo commit e liste a mudança no relatório.
4. **Uma etapa por vez** (seção 12). Ao fim de cada etapa:
   - commit;
   - capturas de tela pela mesma rotina de antes (seção 10);
   - CI verde antes da etapa seguinte.
5. Commits pequenos (Conventional Commits) e pull request `fase-1d` → `main` no final.

---

## 1. Diagnóstico do auditor (o que corrigir)

Feito com capturas de tela reais (desktop 1366 px e celular 360 px, com sessão simulada) e leitura do código:

| # | Problema | Onde |
|---|---|---|
| D1 | **Aparência genérica de IA:** Inter com Space Grotesk carregadas do Google Fonts, azul `#1d4ed8` (blue-700 do Tailwind), cartões `rounded-2xl` brancos sobre cinza, monograma "LM", rótulo pequeno em maiúsculas espaçadas ("VERIFICAÇÃO OPERACIONAL · FASE 0") | `index.css`, `index.html`, `AppHeader.tsx`, `DiagnosticoPage.tsx` |
| D2 | **Navegação sem hierarquia:** 9 itens do mesmo peso no topo (Início, Laboratório, Fila, Admin, Meu perfil, Diagnóstico, Dar opinião, nome, Sair). No celular viram 3 linhas e ocupam cerca de 210 px dos 740 px da tela | `AppHeader.tsx` |
| D3 | **Ações principais em excesso:** a fila de revisão mostra 6 botões azuis "Revisar" iguais; links de nome em azul e negrito disputam com os botões | `ReviewQueuePage.tsx` e listas em geral |
| D4 | **Cartão para tudo:** cada seção vira um cartão branco; a página é uma pilha de cartões, com muito espaço vazio e pouca informação por tela | quase todas as páginas |
| D5 | **Selos sem sistema:** cada tela inventa seu selo; o status usa símbolos Unicode (○ • ! ✓ ‖ ×), que mudam de aparência entre aparelhos; as classes `bg-ok-soft` e `text-ok-ink` não existem no tema (o selo "Meta atingida" aparece sem cor) | `ui.tsx`, `PilotMetricsPage.tsx`, `ReviewQueuePage.tsx` |
| D6 | **Mensagens técnicas para o usuário:** "row.objectives is not iterable", "TypeError: Failed to fetch", "Failed to fetch dynamically imported module"; erros sem botão "Tentar de novo" | `Alert` usado com `error.message` em 51 lugares |
| D7 | **Cinza misturado:** 51 usos de `slate-*` direto no código, fora dos tokens | geral |
| D8 | **Dados sem tipografia de dados:** datas em três formatos diferentes, sem algarismos tabulares, sem `Intl.NumberFormat`; fuso exibido cru ("Fuso: America/Belem") | geral, `LabDetailPage.tsx` |
| D9 | **Acessibilidade incompleta:** o título da aba do navegador não muda por página (WCAG 2.4.2); nada respeita `prefers-reduced-motion`; o spinner é o único estado de carregamento; o diagnóstico técnico aparece no menu de todos | geral |
| D10 | **Fontes de terceiros:** o Google Fonts envia o IP de cada usuário ao Google (LGPD) e obriga a CSP a liberar dois domínios a mais | `index.html`, `vercel.json` |

O que já está bom e deve ficar:
- alvos de toque de 44 px;
- foco visível;
- link "Pular para o conteúdo";
- rótulos ligados aos campos;
- alternativa por teclado no arraste do cronograma;
- status com símbolo e texto, nunca só cor.

---

## 2. Skills: instalação e uso

O Antigravity lê skills no padrão `SKILL.md`. Instale **no escopo do projeto**, em `.agents/skills/`, para todas estarem disponíveis neste workspace.

```bash
# confira antes o que já existe (o usuário tem pastas de skills instaladas globalmente)
npx skills list

npx skills add https://github.com/pbakaus/impeccable --skill impeccable -a antigravity
npx skills add https://github.com/anthropics/skills --skill frontend-design -a antigravity
npx skills add https://github.com/vercel-labs/agent-skills --skill web-design-guidelines -a antigravity
npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend -a antigravity
```

**Instalação:**
- Se o instalador perguntar o escopo, escolha o projeto.
- **Não versione** o conteúdo das skills: acrescente `.agents/skills/` ao `.gitignore`.
- Registre em `docs/design/SKILLS.md` a lista instalada, com a origem e a versão ou commit de cada uma.

**Papel de cada skill:**

| Skill | Usar para | Cuidado |
|---|---|---|
| **impeccable** | O método principal: contexto de design, auditoria e crítica no começo, normalização dos tokens e componentes, adaptação ao celular, estados de erro e vazios, polimento de cada tela e auditoria final. Rode `/impeccable` sem argumentos para ver os comandos da versão instalada (por exemplo `init`/`teach`, `audit`, `critique`, `normalize`, `typeset`, `adapt`, `harden`, `clarify`, `distill`, `animate`, `quieter`, `polish`) e use os equivalentes que existirem | Não rode `colorize` nem `bolder`: as cores estão fechadas (seção 4.2). Ao rodar `init`, responda com o conteúdo das seções 3 e 4 |
| **frontend-design** | Construir as peças novas com identidade: o app shell, a tela de entrada, a grade de prazos e o painel "Relatório da vez" | Ela incentiva escolhas ousadas. Aqui a ousadia está na tipografia, na grade de prazos e no uso disciplinado das três cores, e não em efeitos, gradientes ou animações |
| **web-design-guidelines** | Revisão técnica no fim de cada etapa: acessibilidade, teclado, formulários, foco, desempenho. A saída vem como `arquivo:linha`; corrija tudo antes de seguir | Ela busca as regras mais recentes na internet; se não conseguir acessar, registre e siga com o checklist da seção 8 |
| **design-taste-frontend** | Só como **segunda opinião** nas críticas (etapas 1 e 9), para achar repetição e padrões genéricos | Não use para gerar código: ela mira sites de vitrine (GSAP, layouts de prêmio). Se pedir os ajustes de variação de layout, intensidade de movimento e densidade, use: variação **baixa**, movimento **baixo**, densidade **média-alta** |

**Ver a tela de verdade.** Use o navegador do Antigravity e a rotina de capturas da seção 10 para olhar cada tela antes e depois de mexer. Não declare uma tela pronta sem vê-la em 1366 px e em 390 px, no tema claro e no escuro.

---

## 3. Direção visual: "caderno de laboratório de precisão"

**A ideia:** o app é o caderno de laboratório da equipe. Papel gelo, tinta petróleo, uma marca pêssego no que é "agora". Calma de documento, precisão de instrumento. Nada brilha, nada flutua, nada é decorativo sem função.

### 3.1 Princípios (use para decidir os casos que este documento não cobre)

1. **Não disputar atenção que não foi conquistada.** Em cada tela, uma coisa é a principal e só ela tem peso visual de ação.
2. **Estrutura antes de enfeite.** A hierarquia vem de tipografia, alinhamento e espaço, não de caixas, sombras e cores.
3. **Dado é texto sério:** algarismos tabulares, datas num formato só, unidades sempre escritas.
4. **Pêssego é "sua vez".** Ele marca o que pede ação desta pessoa agora, e nada mais.
5. **Celular primeiro para quem relata, tela grande primeiro para quem revisa.** O bolsista escreve o relatório no celular; a coordenação revisa no computador.

### 3.2 Referências (o que tirar de cada uma)

| Referência | Tirar | Não tirar |
|---|---|---|
| **Linear** (refresh de 2026, "uma interface mais calma") | Menos bordas, navegação lateral mais apagada que o conteúdo, densidade sem ruído, o princípio "não disputar atenção que não foi conquistada" | O tema escuro como padrão, o efeito de vidro |
| **Vercel / Geist** | Rigor de grade, tipografia de dados, tabelas limpas, estados vazios curtos | O preto e branco absoluto |
| **Stripe Dashboard** | Tabelas com linha clicável, filtros como fichas, números alinhados à direita | Os gradientes de marketing |
| **GOV.UK Design System** | Formulários e erros: resumo de erros no topo, mensagem ligada ao campo, uma pergunta por bloco, "lista de tarefas" com status para o plano em 6 partes, "lista de resumo" para dados do plano | A aparência governamental |
| **Radix Colors** | A lógica de 12 degraus (fundo, borda, sólido, texto) para criar os tons de apoio de cada cor | As cores prontas da Radix |
| **IBM Plex** | A família inteira (Sans, Serif, Mono) desenhada para trabalho técnico, com suporte completo ao português | O visual corporativo da IBM |

### 3.3 Lista do que é proibido (os sinais de "feito por IA")

- Gradiente em qualquer superfície, botão ou texto; brilho, vidro, desfoque de fundo, sombras em cartões.
- Roxo, índigo ou violeta; o azul padrão do Tailwind.
- Inter, Roboto, Arial, Space Grotesk ou fonte do sistema como identidade.
- Cartão dentro de cartão; tudo centralizado; `rounded-2xl` ou `rounded-full` em contêiner.
- Faixa colorida na borda lateral de cartões ou alertas.
- Ícone dentro de círculo ou quadrado colorido como enfeite.
- Rótulo pequeno em maiúsculas com espaçamento largo acima de títulos.
- Emoji na interface; símbolos Unicode como ícone.
- Saudações animadas ("Bem-vindo de volta! 👋"); textos genéricos ("Gerencie tudo em um só lugar").
- Números inventados ou perfeitos demais em telas de exemplo; nomes como "John Doe" ou "Acme".
- Animação de entrada em lista, efeito de mola ou quique, *skeleton* com brilho passando.

---

## 4. Fundamentos (tokens)

Tudo vira token em `frontend/src/index.css` (`@theme` do Tailwind v4, com variáveis CSS para claro e escuro).

- **Nenhuma cor, raio, sombra ou tamanho fora dos tokens.** Um teste de lint (seção 11) proíbe `slate-*`, `gray-*`, `blue-*` e hex soltos nos `.tsx`.
- **Nomes dos tokens em português**, iguais aos da tabela.

### 4.1 Tipografia

Hospede as fontes no próprio app com `@fontsource` (versões exatas). **Remova o Google Fonts** do `index.html` e da CSP.

| Papel | Fonte | Uso |
|---|---|---|
| Interface e texto | **IBM Plex Sans** (variável, subconjuntos latin e latin-ext) | Tudo, salvo as duas linhas abaixo |
| Títulos de página | **IBM Plex Serif**, pesos 500 e 600 | Só o `h1` de cada página e os títulos de `/termos` e `/privacidade`. É o toque de "publicação científica" |
| Dados | **IBM Plex Mono**, pesos 400 e 500 | Datas, prazos, códigos de projeto, contagens, percentuais e tempos; sempre com `font-variant-numeric: tabular-nums` |

- **Escala** (rem, base 16 px):

  | Nome | Tamanho / altura de linha | Uso |
  |---|---|---|
  | `texto-meta` | 13/18 | |
  | `texto-pequeno` | 14/20 | |
  | `texto` | 16/24 | |
  | `texto-destaque` | 18/26 | |
  | `titulo-secao` | 20/28, Sans 600 | |
  | `titulo-pagina` | 28/34 no celular, 34/40 no desktop | Serif 500 |
  | `numero-grande` | 32/36 | Mono 500, nos cartões de métrica |

  Nada abaixo de 13 px.
- **Espaçamento das letras:** ajuste fino só nos títulos (`-0.01em`); nada de maiúsculas espaçadas.
- **Largura máxima do texto corrido:** 68 caracteres.
- **Carregamento:** pré-carregue só o arquivo da Plex Sans latin. As demais fontes usam `font-display: swap`, com fonte de reserva ajustada (`size-adjust`) para não pular a página (CLS ≤ 0,05).

### 4.2 Cor: 60 / 30 / 10

Valores definidos em OKLCH e conferidos pelo auditor (contraste WCAG 2.1 calculado). O hex é só referência.

**Tema claro (padrão)**

| Família | Token | OKLCH | Hex | Uso |
|---|---|---|---|---|
| **Branco gelo (60%)** | `gelo` | `oklch(0.975 0.007 215)` | `#F2F8FA` | Fundo do app |
| | `gelo-superficie` | `oklch(0.995 0.003 215)` | `#FBFEFF` | Campos, diálogos, menus, painéis |
| | `gelo-2` | `oklch(0.955 0.009 215)` | `#EAF2F4` | Hover de linha, cabeçalho de tabela, área de envio de imagem |
| | `gelo-3` | `oklch(0.93 0.011 215)` | `#E0EAEC` | Item selecionado, pressionado |
| | `linha` | `oklch(0.885 0.012 215)` | `#D1DBDE` | Divisórias e bordas de painel (decorativas) |
| | `linha-forte` | `oklch(0.58 0.018 215)` | `#6F7D81` | Borda de campo, checkbox e controles (≥ 3:1) |
| **Petróleo profundo (30%)** | `petroleo` | `oklch(0.33 0.058 222)` | `#053C4B` | Botão principal, faixa do cabeçalho da página, barra superior do celular |
| | `petroleo-escuro` | `oklch(0.27 0.05 222)` | `#002C38` | Barra lateral, barra inferior do celular, painel da tela de entrada |
| | `petroleo-hover` | `oklch(0.29 0.055 222)` | `#00313E` | Hover do botão principal |
| | `tinta` | `oklch(0.22 0.035 222)` | `#041E26` | Texto principal (a tinta do caderno é petróleo) |
| | `tinta-suave` | `oklch(0.45 0.03 222)` | `#435961` | Texto secundário |
| | `petroleo-link` | `oklch(0.40 0.075 222)` | `#005064` | Links e ícones ativos sobre gelo |
| | `petroleo-tint` | `oklch(0.94 0.02 215)` | `#DDEFF4` | Fundo do status "Validado", seleção sobre gelo |
| | `sobre-petroleo` | = `gelo` | `#F2F8FA` | Texto sobre petróleo |
| | `sobre-petroleo-suave` | `oklch(0.80 0.025 215)` | `#ACC2C8` | Texto secundário sobre petróleo |
| **Pêssego suave (10%)** | `pessego` | `oklch(0.85 0.07 50)` | `#F4C1A5` | Ação "sua vez", item ativo na navegação escura, marca do prazo atual, contador da fila |
| | `pessego-tint` | `oklch(0.955 0.025 55)` | `#FEECE1` | Fundo do painel "Relatório da vez" e de destaques |

**Status** (sempre com ícone e texto; nunca use pêssego para status)

| Situação | Fundo (`-tint`) | Texto (`-texto`) | Sólido (grade de prazos) | Ícone (Phosphor) |
|---|---|---|---|---|
| Validado | `petroleo-tint` | `petroleo-link` | `petroleo` | `CheckCircle` |
| Aguardando revisão | `oklch(0.95 0.025 245)` `#E1F1FF` | `oklch(0.42 0.10 248)` `#145080` | `oklch(0.60 0.12 245)` `#3786C3` | `HourglassMedium` |
| Ajuste pedido | `oklch(0.96 0.05 92)` `#FEF2CC` | `oklch(0.40 0.09 65)` `#683C00` | `oklch(0.86 0.14 88)` `#F7CB58` + borda `#683C00` | `PencilSimpleLine` |
| Atrasado | `oklch(0.95 0.03 22)` `#FFE8E7` | `oklch(0.46 0.17 28)` `#A21B18` | `oklch(0.53 0.19 30)` `#C1291B`, com hachura diagonal | `XCircle` |
| Desvio de escopo | `oklch(0.95 0.025 330)` `#F9E9F7` | `oklch(0.42 0.11 330)` `#6D3369` | `oklch(0.48 0.12 330)` `#82417D` | `FlagBanner` |
| Em aberto (é a vez) | `pessego-tint` | `tinta` | `pessego` + borda `petroleo` 2 px | `CircleDashed` |
| Futuro | transparente | `tinta-suave` | só a borda `linha-forte`, tracejada | `Circle` |

**Tema escuro** (segue o sistema; escolha manual em "Meu perfil")

| Token | OKLCH | Hex |
|---|---|---|
| `gelo` | `oklch(0.17 0.02 222)` | `#061116` |
| `gelo-superficie` | `oklch(0.205 0.025 222)` | `#091A1F` |
| `gelo-2` | `oklch(0.23 0.027 222)` | `#0D2026` |
| `gelo-3` | `oklch(0.26 0.03 222)` | `#12272E` |
| `linha` | `oklch(0.31 0.03 222)` | `#1F343B` |
| `linha-forte` | `oklch(0.53 0.03 220)` | `#597078` |
| `tinta` | `oklch(0.955 0.008 215)` | `#EAF2F3` |
| `tinta-suave` | `oklch(0.76 0.02 215)` | `#A4B5B9` |
| `petroleo` (ações) | `oklch(0.74 0.07 210)` | `#74B7C3`, com texto `#061116` |
| `petroleo-link` | `oklch(0.80 0.07 210)` | `#87CBD7` |
| `petroleo-tint` | `oklch(0.28 0.04 220)` | `#0E2D36` |
| `pessego` | igual ao claro | `#F4C1A5` |
| `pessego-tint` | `oklch(0.30 0.045 50)` | `#402719` |
| Aguardando (fundo / texto) | | `#152839` / `#9ECAEF` |
| Ajuste (fundo / texto) | | `#3B2B0D` / `#F6D480` |
| Atrasado (fundo / texto) | | `#481B17` / `#FFA191` |
| Desvio (fundo / texto) | | `#392237` / `#E9B8E4` |

No escuro, a barra lateral e o cabeçalho usam `oklch(0.14 0.02 222)` com borda `linha`.

**Regras de uso das três cores:**

**Branco gelo (60%)** é o fundo de tudo. As superfícies elevadas (`gelo-superficie`) só existem onde há interação: campos, diálogos, menus, o formulário do relatório.

**Petróleo profundo (30%)** é estrutural. No tema claro, ele aparece em:
- barra lateral inteira (desktop);
- barra superior e barra inferior (celular);
- **faixa do cabeçalho da página**: o título em Serif sobre petróleo, com o contexto em `sobre-petroleo-suave`;
- texto (`tinta`);
- botão principal;
- painel da tela de entrada.

**Pêssego suave (10%)** é sempre "sua vez":
- o painel "Relatório da vez" (`pessego-tint`, com o prazo em Mono);
- o botão da **ação principal da página** (fundo `pessego`, texto `tinta`), **no máximo um por tela**;
- o indicador do item ativo na barra lateral;
- o contador da fila de revisão;
- o quadrado do prazo atual na grade;
- o realce do item selecionado em listas.

**Pêssego nunca é usado como:**
- texto;
- borda informativa sobre gelo (contraste abaixo de 3:1);
- status;
- aviso de erro.

**Medição obrigatória da proporção (seção 10.3).** Nas telas de trabalho (lista na seção 10), no tema claro, a área de pixels por família tem que ficar dentro destas faixas:

| Família | Faixa |
|---|---|
| Gelo | 55% a 68% |
| Petróleo (inclui `tinta` e `petroleo-*`) | 24% a 36% |
| Pêssego | 5% a 12% |
| Status e imagens | o restante, até 8% |

As páginas de texto (`/termos` e `/privacidade`) ficam fora da medição.

### 4.3 Espaço, forma, elevação

- **Espaçamento:** escala de 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- **Página:**
  - margem lateral de 16 px no celular e 32 px no desktop;
  - conteúdo com no máximo 1200 px, ou 760 px nas telas de formulário e leitura.
- **Raio:**
  - 4 px nos selos de status;
  - 6 px nos campos e botões;
  - 10 px nos painéis, diálogos e menus;
  - formato de pílula só no contador e no avatar.
- **Elevação:**
  - painéis sem sombra, só borda `linha`;
  - **uma** sombra, só para camadas que flutuam (menu, diálogo, aviso temporário): `0 8px 24px oklch(0.22 0.035 222 / 0.14)`.
- **Divisórias** em vez de caixas: agrupe com títulos de seção e linhas de 1 px. O painel bordado só existe para um objeto com fronteira real: o formulário do relatório, um cartão de métrica, a decisão de revisão.

### 4.4 Ícones

- **Biblioteca:** `@phosphor-icons/react` (versão exata), peso `regular` e tamanhos 16 e 20.
- **Sem emoji nem símbolo Unicode:** troque todos os símbolos de status pelos ícones da tabela 4.2.
- **Acessibilidade:** ícone decorativo com `aria-hidden`; ícone sozinho num botão com `aria-label`.

### 4.5 Movimento

- **Durações:** 120 ms (hover, foco), 180 ms (abrir menu, trocar aba), 240 ms (diálogo, folha do celular).
- **Curva:** `cubic-bezier(0.2, 0, 0, 1)`. Anime só `opacity` e `transform`.
- **`prefers-reduced-motion: reduce`:** tudo instantâneo.
- **Carregamento:** use blocos estáticos com a forma do conteúdo final, sem brilho passando. O spinner só aparece em ações de botão.

### 4.6 Escrita (microcopy)

- **Estilo:** português do Brasil, "você", inicial maiúscula só na primeira palavra.
- **Botões dizem o verbo e o objeto:** "Enviar relatório", "Validar relatório", "Gerar convite".
- **Erros** dizem o que aconteceu e o que fazer: "Não foi possível carregar a fila. Verifique a conexão e tente de novo." e o botão **Tentar de novo**.
  - O detalhe técnico fica num bloco recolhido "Detalhes técnicos", só para administradores, e vai para `log_client_error` como já acontece.
  - **Nunca mostre `error.message` cru ao usuário.** Crie o componente `ErrorState`, troque os 51 usos e mantenha as mensagens em português que vêm do banco: elas já são para o usuário.
- **Estados vazios:** uma frase do que é a tela, uma frase do próximo passo e uma ação. Sem ilustração genérica.
- **Datas:**
  - `12 nov.` no ano corrente e `12 nov. 2026` em outro ano;
  - períodos como `10–16 nov.`;
  - datas relativas ("há 3 dias") sempre dentro de `<time datetime>`, com a data completa no `title`.
- **Utilitários:** crie um único `lib/formatos.ts` (datas, números com `Intl.NumberFormat('pt-BR')`, duração "2 min 20 s", nome do fuso: "Belém (UTC−3)") e apague os formatadores duplicados.

---

## 5. Componentes (em `frontend/src/components/`)

Reescreva `ui.tsx` como uma pasta de componentes, um arquivo por componente.

| Componente | Especificação |
|---|---|
| `Button` | Quatro variantes:<br>• `principal` (fundo `petroleo`);<br>• `vez` (fundo `pessego`, texto `tinta`; só a ação principal da página);<br>• `secundario` (borda `linha-forte`, fundo `gelo-superficie`);<br>• `discreto` (sem borda, texto `petroleo-link`).<br>Mais `perigo` (borda e texto de "Atrasado"). Altura 44 px, raio 6 px, ícone opcional à esquerda e estado `carregando`, que mantém a largura do botão. Desativado: `gelo-3` com `tinta-suave`, `cursor-not-allowed` e o motivo escrito ao lado quando não for óbvio |
| `IconButton` | 44 × 44 px, com `aria-label` obrigatório pelo tipo TypeScript |
| `Field`, `TextField`, `TextAreaField`, `SelectField`, `Checkbox`, `RadioGroup`, `Switch` | **Rótulo:** em cima, 14 px, peso 500 (não negrito).<br>**Dica:** abaixo, em `tinta-suave` com 13 px.<br>**Erro:** abaixo, com ícone, texto de "Atrasado" e `aria-describedby`.<br>**Select:** nativo, com seta própria.<br>**Campo:** fundo `gelo-superficie`, borda `linha-forte`; no foco, anel de 2 px `petroleo` com afastamento de 2 px |
| `ErrorSummary` | Padrão GOV.UK: no topo do formulário, depois de enviar com erro, recebe o foco, lista os erros e leva a cada campo |
| `StatusTag` | **Única** fonte para status de plano, prazo e relatório. Usa a tabela 4.2: ícone, texto e cores, raio 4 px, 13 px, peso 500. Troque `PlanStatusBadge`, `SlotStatusBadge` e os selos soltos |
| `LevelTag` | Nível acadêmico: só texto em `tinta-suave` com borda `linha`, discreto. Nível não é status |
| `CountBadge` | Pílula com o número em Mono; `pessego` na navegação, `gelo-3` no restante |
| `PageHeader` | **Faixa petróleo** de largura total. Contém:<br>• trilha de navegação (`sobre-petroleo-suave`, 13 px), quando houver;<br>• título em Serif (`sobre-petroleo`);<br>• linha de contexto (laboratório, período, contagem);<br>• à direita, no máximo **uma** ação `vez` e duas secundárias (no claro, as secundárias viram contorno `sobre-petroleo`).<br>No celular a faixa é mais baixa e as ações vão para baixo do título. Define o `document.title` ("Título · lab-manager") |
| `Section` | Título de seção (20 px) com ação opcional à direita, conteúdo abaixo e divisória acima |
| `Panel` | Borda `linha` e raio 10 px, sem sombra; só onde houver fronteira real (4.3) |
| `ResourceList` e `ResourceRow` | Lista de itens clicáveis: **a linha inteira** é o link (um `<a>` cobrindo a linha, com conteúdo acessível). Colunas: principal (nome e contexto), metadados em Mono e status à direita. Hover `gelo-2`, foco visível na linha, seta discreta à direita. Substitui as listas com botão "Revisar" em cada item |
| `DataTable` | Para comparação (métricas, admin, membros):<br>• cabeçalho fixo `gelo-2`;<br>• números à direita em Mono;<br>• sem linhas zebradas;<br>• `<caption>` visualmente oculto e `scope` nos cabeçalhos.<br>No celular vira lista de "chave: valor" por item, sem rolagem lateral |
| `FilterBar` | Busca e filtros como fichas ("Nível: Mestrado ×"), mais "Limpar filtros". No celular os filtros abrem numa folha que sobe da parte de baixo |
| `Tabs` | Sublinhado de 2 px `petroleo` no item ativo, sem pílula; teclado com setas (padrão WAI-ARIA) |
| `Dialog` e `Sheet` | `<dialog>` nativo com `showModal()`, foco preso e devolvido, Esc, título ligado. No celular, `Sheet` sobe de baixo com alça e altura até 90% da tela |
| `Menu` | Menu da conta (padrão de botão de menu WAI-ARIA) |
| `Toast` e `LiveStatus` | **Toast:** avisos curtos e não críticos, num `aria-live="polite"`, saindo em 6 s, com o botão Fechar.<br>**LiveStatus:** o texto "Rascunho salvo às 14:32" no cabeçalho dos editores |
| `Skeleton`, `EmptyState`, `ErrorState` | Seção 4.5 e 4.6. `ErrorState` aceita `onRetry` |
| `Pagination` | "Mostrando 1–50 de 132", com Anterior e Próxima; o número da página em Mono |
| `Avatar` | Iniciais sobre `gelo-3` (ou `petroleo-tint`); não depende de foto |
| `MetricTile` | Rótulo (14 px), valor (`numero-grande`), meta ("meta ≤ 180 s"), situação com ícone e texto, e o `n` em `tinta-suave` |
| **`GradeDePrazos`** | **O elemento-assinatura do app.** Ver 5.1 |
| `Logo` | Ver 5.2 |

### 5.1 `GradeDePrazos`

Cada prazo do plano é um quadrado de 12 px (14 px em tela grande), com 3 px de espaço entre eles, em colunas por mês e linhas por semana.

- **Cores:** cada quadrado usa a cor sólida da situação (tabela 4.2), com borda de 1 px do tom de texto da mesma situação, para garantir 3:1 contra o gelo.
  - **atrasado** tem hachura diagonal;
  - **futuro** é só o contorno tracejado;
  - **a vez** é `pessego` com borda `petroleo` de 2 px.
- **Interação:** cada quadrado é um link para o relatório daquele prazo, navegável por teclado com as setas (*roving tabindex*). O nome acessível é "Prazo 10 a 16 de nov.: validado".
- **Resumo visível acima:** "18 validados · 1 aguardando · 1 atrasado · 6 futuros".
- **Legenda:** abaixo, com os mesmos quadrados e textos.
- **Onde aparece:**
  - no plano do pesquisador;
  - na home do pesquisador (plano atual);
  - em "Meus orientandos" (uma linha por pessoa, versão compacta de 8 px sem interação, com o resumo em texto);
  - de forma decorativa (`aria-hidden`) na tela de entrada.

### 5.2 `Logo`

Uma grade de 3 × 3 quadrados com cantos de 1 px:
- 7 quadrados em `sobre-petroleo` (ou `tinta` sobre gelo);
- 1 em `petroleo-tint`;
- 1 em `pessego`, "a vez".

Ao lado, o nome **`lab-manager`** em Plex Mono 500, minúsculo.

O nome vem de uma constante `APP_NAME` em `lib/marca.ts`, porque o usuário pode trocar o nome depois. Gere também o `favicon.svg` e o `apple-touch-icon` (180 px) a partir da mesma grade.

---

## 6. App shell e navegação

### 6.1 Desktop (≥ 1024 px)

**Barra lateral fixa** de 248 px em `petroleo-escuro`, com o texto `sobre-petroleo-suave` e o item ativo em `sobre-petroleo`.
- **Item ativo:** marcado por uma barra vertical de 3 px em `pessego` à esquerda do item. É indicador de seleção dentro da navegação, não borda de cartão.
- **Ordem das seções** (só aparecem as que fazem sentido para a pessoa):

  | Seção | Itens |
  |---|---|
  | (sem título) | **Início** |
  | **Pesquisa** (se tem plano) | Meus planos, Relatórios (vai direto ao "Relatório da vez") |
  | **Supervisão** (se supervisiona algum plano) | Fila de revisão (`CountBadge` pêssego), Meus orientandos (se orienta alguém) |
  | **Laboratório** (se coordena ou vice) | Seletor do laboratório no topo da seção (quando há mais de um), Visão geral, Projetos e membros, Métricas do piloto |
  | **Plataforma** (administrador) | Painel, Diagnóstico |

- **Rodapé da barra:** "Dar opinião" e o **menu da conta** (avatar, nome e nível) com Meu perfil, Tema (Claro, Escuro ou Do sistema), Termos e privacidade e Sair.
- **Barra recolhível** para 64 px (só ícones, com o nome como `aria-label` e dica). A escolha fica no `localStorage`.

### 6.2 Celular e tablet (< 1024 px)

- **Barra superior** `petroleo` de 56 px: logo, nome do laboratório em foco (abre o seletor) e avatar (abre o menu da conta em `Sheet`).
- **Barra inferior** `petroleo-escuro` de 64 px, mais a área segura do aparelho (`env(safe-area-inset-bottom)`), com até 4 destinos por papel:
  - **pesquisador:** Início, Relatório, Meus planos, Mais;
  - **supervisor:** Início, Fila, Orientandos, Mais;
  - **coordenação:** Início, Fila, Laboratório, Mais.
  - "Mais" abre uma `Sheet` com o resto.
  - Item ativo: ícone e texto `sobre-petroleo` com um traço `pessego` acima.
- **Conteúdo fixo:** nada fixo no conteúdo pode cobrir o elemento com foco (WCAG 2.4.11). Use `scroll-padding` igual à altura das barras.

### 6.3 Geral

- **Título da aba:** cada rota define o `document.title`. Crie `usePageTitle` dentro do `PageHeader`.
- **Trilha de navegação** nas páginas com dois níveis ou mais: Laboratório › Projeto › Membros; Planos › Plano › Relatório de 10–16 nov.
- **Diagnóstico:** sai da navegação geral. A rota `/diagnostico` continua existindo e aparece só na seção Plataforma.
- **Página 404:** própria, com `PageHeader`, a frase "Esta página não existe ou mudou de endereço." e a volta para o Início. Hoje a rota `*` redireciona sem avisar.

---

## 7. Página por página

Aplique fundamentos, componentes e shell em todas as rotas. Pontos específicos:

| Rota | O que mudar |
|---|---|
| `/entrar`, `/cadastro`, `/recuperar-senha`, `/nova-senha`, `/convite/:codigo` | **Desktop:** tela dividida, 5/12 à esquerda em `petroleo-escuro` e 7/12 em `gelo`.<br>• **Esquerda:** logo, uma frase real do produto ("Planos de trabalho, relatórios semanais e revisão num só caderno de laboratório.") e a `GradeDePrazos` decorativa, gerada por um padrão fixo e sem nomes nem números.<br>• **Direita:** o formulário com no máximo 400 px.<br>**Celular:** faixa petróleo curta com logo e frase, formulário abaixo.<br>**Convite:** mostra o laboratório e o projeto antes de pedir conta.<br>**Cadastro:** a ordem dos campos continua a mesma; a caixa de termos fica com o link legível e alvo de 44 px |
| `/termos`, `/privacidade` | Leitura de documento com no máximo 68 caracteres por linha; títulos em Serif; sumário fixo à esquerda no desktop; "versão 2026-12" em Mono; o aviso de modelo num `Panel` discreto, sem alerta amarelo |
| `/` (Início) | **Pesquisador:** a página abre com o painel **"Relatório da vez"** (`pessego-tint`):<br>• período e prazo em Mono, situação e botão `vez` "Escrever relatório";<br>• abaixo, a `GradeDePrazos` do plano atual, o progresso validado por atividade e o status do plano.<br>**Supervisor:** três números no topo (aguardando revisão, há mais de 72 h, reenviados), os 5 mais antigos da fila em `ResourceList` e "Ver fila completa".<br>**Orientador:** "Meus orientandos" com a grade compacta.<br>**Coordenação:** bloco do laboratório com planos aguardando homologação, membros pendentes e o link das métricas.<br>Com vários papéis, ordene pela urgência (relatório da vez > fila > laboratório) e mantenha o agrupamento por laboratório da Fase 1C |
| `/comecar` | Duas escolhas lado a lado ("Criar um laboratório" e "Entrar com um convite"), cada uma num `Panel` com uma frase e um botão. Nada de ícones grandes |
| `/planos/:id/editar` | **Desktop:** as 6 partes viram uma **lista de tarefas** à esquerda (padrão GOV.UK), cada uma com status "Completo", "Incompleto" ou "Com comentário" vindo da validação existente, e o conteúdo da parte à direita.<br>**Celular:** abas roláveis como hoje, agora com o componente `Tabs`.<br>`LiveStatus` do salvamento automático no `PageHeader`. Os comentários da revisão aparecem junto do campo comentado, em `Panel` com o texto de "Ajuste" |
| `/planos/:id`, `/planos/:id/revisar` | Dados do plano em **lista de resumo** (chave: valor); cronograma em tabela legível; `GradeDePrazos`; seção "Relatórios" com `ResourceList`. Na tela de revisar, o painel de decisão segue o layout da revisão de relatório |
| `/planos/:id/relatorios` | `GradeDePrazos` no topo e lista de prazos abaixo, com `StatusTag` |
| `/planos/:id/relatorios/:slotId` (formulário) | **Celular primeiro**, meta de 3 minutos:<br>• uma coluna, os três campos de texto com contador discreto;<br>• atividades como lista de checkboxes com seletor de progresso;<br>• área de imagens com miniaturas em grade de 3 colunas.<br>**Barra de ação fixa** embaixo, acima da barra inferior: `LiveStatus` do rascunho e botão `vez` "Enviar relatório".<br>Erro com `ErrorSummary`. Pedido de ajuste: o comentário de quem revisou num `Panel` no topo |
| `/revisoes` | `PageHeader` com a contagem, `FilterBar` e `ResourceList`:<br>• **colunas:** pessoa + `LevelTag`, plano e projeto, período em Mono, enviado há X dias, `StatusTag` e selo "Reenviado";<br>• a linha inteira abre a revisão; **sem botão "Revisar" em cada linha**;<br>• `Pagination` |
| `/revisoes/:reportId` | **Desktop:** duas colunas.<br>• **Esquerda:** o relatório (textos, atividades com progresso, links e galeria).<br>• **Direita:** painel de decisão fixo com os três botões ("Validar relatório" `principal`; "Pedir ajuste" e "Sinalizar desvio de escopo" `secundario`), o campo de comentário que aparece quando é obrigatório, o histórico de revisões e "Próximo da fila".<br>**Celular:** barra fixa embaixo com "Decidir", que abre uma `Sheet` |
| `/lab` | Seletor como `ResourceList` de laboratórios, com papel e contagens; "Criar outro laboratório" `secundario` |
| `/lab/:labId` | `PageHeader` com nome, instituição e fuso legível ("Belém (UTC−3)"). Seções Projetos (`ResourceList`), Vice-coordenação e Configurações (fuso). "Adicionar projeto" abre `Dialog`, em vez do formulário solto no fim da página |
| `/lab/:labId/projetos/:id` | `Tabs` Membros / Orientações / Convites.<br>• **Membros:** `DataTable` (pessoa, nível, papel, status, ações num `Menu` por linha).<br>• **Convites:** o formulário em `Dialog`, com o QR code grande e "Copiar link" com confirmação em `Toast` |
| `/lab/:labId/piloto` | 4 `MetricTile` em grade (2 × 2 no celular), `FilterBar` (período, projeto, nível), tabelas em `DataTable` com "Copiar tabela" e "Baixar CSV" no cabeçalho da seção e "Opiniões recebidas" em `ResourceList` |
| `/admin` | Uso do banco e do bucket em barras horizontais com marcas de 70% e 90% e a situação em texto e ícone; `DataTable` dos laboratórios; opiniões e erros com `Pagination`; detalhes técnicos em Mono |
| `/perfil` | Seções Dados pessoais, Senha, Aparência (tema), Meus vínculos (`ResourceList`) e Conta (pedido de exclusão com botão `perigo` e confirmação em `Dialog`) |
| `/diagnostico` | Página técnica em Mono, sem o rótulo em maiúsculas; só para administradores na navegação |
| Diálogo de opinião e tela de erro | Usam `Dialog`, `ErrorState` e a escrita da seção 4.6 |

---

## 8. Acessibilidade: WCAG 2.2 nível AA (checklist obrigatório)

- **1.4.3 / 1.4.11 Contraste:** texto ≥ 4,5:1 (≥ 3:1 acima de 24 px, ou 19 px em negrito); bordas de controles, anel de foco e quadrados da grade ≥ 3:1. Os tokens da seção 4.2 já cumprem; o teste da seção 11 garante que continuem.
- **1.4.1 Uso de cor:** status, metas e erros sempre com ícone e texto.
- **1.4.10 Reflow:** nada de rolagem horizontal em 320 px de largura, salvo tabelas largas que viram lista no celular.
- **1.4.4 e 1.4.12:** texto a 200% e espaçamento de texto aumentado sem cortar conteúdo.
- **2.1.1 Teclado:** tudo funciona pelo teclado, incluindo a barra lateral, os menus, a grade de prazos, as abas e as folhas.
- **2.4.2:** título por página.
- **2.4.3:** ordem do foco igual à ordem visual.
- **2.4.7, 2.4.11 e 2.4.13:** foco visível, sem ficar escondido por barra fixa, com anel de 2 px e contraste ≥ 3:1. No escuro, o anel é `pessego`.
- **2.5.7 Arrastar:** toda ação de arrastar tem alternativa sem arrastar (o cronograma já tem; mantenha).
- **2.5.8 Tamanho de alvo:** ≥ 24 px sempre, e 44 px nos controles principais (já é o padrão).
- **3.3.1 e 3.3.3:** erros identificados em texto, com sugestão. **3.3.7 e 3.3.8:** sem redigitar dados já informados; login aceita colar senha e gerenciador de senhas.
- **1.3.5:** `autocomplete` em nome, e-mail e senhas, também no cadastro e no perfil.
- **4.1.3:** mensagens de status em `aria-live` (salvamento, envio, cópia de link).
- **Idioma:** `lang="pt-BR"` mantido; termos em inglês (por exemplo "Lattes") sem marcação extra.
- **Movimento reduzido** e **tema escuro** testados com axe.

---

## 9. Desempenho e orçamento

- **JavaScript inicial** de `/entrar`: ≤ 180 kB gzip (somando os chunks carregados).
- **CSS:** ≤ 20 kB gzip.
- **Fontes baixadas na primeira visita a `/entrar`:** ≤ 120 kB, com só a Plex Sans latin pré-carregada.
- **Ícones:** importação por ícone (sem importar a biblioteca inteira).
- **QR code e Pyodide:** continuam sob demanda.
- **Métricas** medidas no Playwright, com celular simulado e rede 4G lenta: LCP ≤ 2,5 s e CLS ≤ 0,05 em `/entrar`.
- **CSP:** remova `fonts.googleapis.com` e `fonts.gstatic.com`.

---

## 10. Ver a interface sem o Supabase: banco de telas simuladas

O auditor usou esta técnica para tirar as capturas do diagnóstico. Transforme-a em ferramenta do projeto em `frontend/tests/visual/`.

### 10.1 Sessão e dados simulados

- **Sessão falsa:** um `addInitScript` grava a sessão do Supabase no `localStorage`, na chave `sb-<ref>-auth-token`. O JWT de exemplo leva `sub`, `role: authenticated` e `exp` futuro.
- **Respostas:** `page.route` atende `/auth/v1/*` e `/rest/v1/*`.
  - As tabelas e RPCs respondem com **fixtures** em `tests/visual/fixtures/*.json`.
  - Respeite o cabeçalho `Accept: application/vnd.pgrst.object+json`: nesse caso devolva um objeto, não uma lista.
- **Cenários de dados:**
  - `pesquisador-ic`;
  - `pesquisador-com-atraso`;
  - `coordenacao-40-bolsistas`;
  - `orientador-posdoc`;
  - `pessoa-em-dois-labs`;
  - `admin`;
  - `vazio` (conta nova).

  Use nomes brasileiros plausíveis e datas coerentes com os prazos. Nada de "John Doe" nem números perfeitos.
- **Pyodide:** bloqueado nas capturas, para testar o caminho sem motor.

### 10.2 Matriz de capturas

`npm run telas` gera as capturas de todas as rotas da seção 7, em:
- **2 larguras:** 1366 × 900 e 390 × 844;
- **2 temas:** claro e escuro;
- **cenários:** os relevantes de cada rota.

As imagens vão para `frontend/tests/visual/saida/` (ignorada pelo git).

- **Antes de mudar qualquer coisa**, gere a matriz e guarde **12 telas-chave** em `docs/design/antes/`, em WebP com qualidade 70. As 12 são: entrar, início do pesquisador, início da coordenação, formulário do relatório, fila, revisão, editor do plano, laboratório, projeto, métricas, admin e perfil. Grave as 12 no desktop e no celular, no tema claro.
- **No fim**, guarde as mesmas em `docs/design/depois/`.

### 10.3 Regressão visual e medição da proporção

- **Regressão visual:** `toHaveScreenshot` do Playwright nas 12 telas-chave × 2 larguras × 2 temas, com `maxDiffPixelRatio: 0.01`. A linha de base é gerada no CI (Linux), para não depender de fonte do sistema.
- **Proporção:** `scripts/design/proporcao_cores.mjs` lê as capturas das telas de trabalho no tema claro. Ele classifica cada pixel pela família de cor mais próxima em OKLCH (gelo, petróleo, pêssego, status/imagem; use `culori` como dependência de desenvolvimento), imprime uma tabela por tela e falha se alguma sair das faixas da seção 4.2.
  - **Telas de trabalho:** início (pesquisador, supervisor, coordenação), fila, revisão, formulário do relatório, editor do plano, laboratório, projeto, métricas e perfil.

### 10.4 Página de componentes `/_design`

Uma página só de desenvolvimento, **excluída do build de produção** pelo `import.meta.env.DEV`. Mostra:
- os tokens (cores com o contraste de cada par);
- a escala tipográfica;
- todos os componentes em todos os estados (normal, hover, foco, desativado, carregando, erro, vazio);
- a `GradeDePrazos` com todas as situações.

É onde as skills e o auditor conferem o sistema.

---

## 11. Testes obrigatórios

| ID | Teste |
|---|---|
| T-UI-01 (Vitest) | Contraste: lê os tokens do `index.css` (claro e escuro) e confere todos os pares de uso da seção 4.2: texto ≥ 4,5:1, controles e foco ≥ 3:1 |
| T-UI-02 (lint) | Regra que falha com `slate-`, `gray-`, `zinc-`, `blue-`, `indigo-`, `purple-`, hex soltos, `rounded-2xl`, `rounded-3xl`, `bg-gradient`, `shadow-` (salvo o token de camada flutuante) e emoji nos `.tsx` |
| T-UI-03 (Vitest) | `StatusTag` cobre todos os status de plano, prazo e relatório com ícone e texto; nenhum status usa pêssego |
| T-UI-04 (Vitest) | `GradeDePrazos`: o resumo bate com os dados; cada quadrado tem nome acessível; as setas movem o foco; o quadrado da vez é único |
| T-UI-05 (Vitest) | `Dialog`, `Sheet` e `Menu`: foco preso, Esc, foco devolvido; `ErrorSummary` recebe o foco e leva ao campo |
| T-UI-06 (Vitest) | `lib/formatos.ts`: datas no ano corrente e em outro ano, períodos, duração, números e nome do fuso; `<time>` com `datetime` |
| T-UI-07 (Vitest) | `ErrorState` nunca mostra a mensagem técnica para quem não é administrador; mostra "Tentar de novo" quando há `onRetry` |
| T-UI-08 (Playwright + axe) | Todas as rotas da matriz simulada, nos temas claro e escuro: nenhuma violação `serious` ou `critical` |
| T-UI-09 (Playwright) | Reflow: nenhuma rota tem rolagem horizontal em 320 px; o foco nunca fica escondido pelas barras fixas (percorra cada tela com Tab e confira a posição do elemento focado) |
| T-UI-10 (Playwright) | Navegação por teclado no shell: barra lateral, recolher e expandir, menu da conta, seletor de laboratório, barra inferior e folha "Mais" |
| T-UI-11 (Playwright) | `prefers-reduced-motion`: nenhuma animação com duração > 0 |
| T-UI-12 (Playwright) | Regressão visual (10.3) e proporção de cores (10.3) |
| T-UI-13 (Playwright) | Orçamento (seção 9): JS e CSS iniciais, fontes, LCP e CLS em `/entrar`; CSP sem erros |
| T-UI-14 | Regressão: todos os testes das fases anteriores passam, com o Supabase local no CI |

---

## 12. Ordem de trabalho

| Etapa | O que fazer | Skills |
|---|---|---|
| 1. Linha de base | Banco de telas simuladas (10.1, 10.2), capturas "antes", `/impeccable init` com as seções 3 e 4 como contexto, `/impeccable audit` e `/impeccable critique` nas 12 telas-chave, `web-design-guidelines` em `src/`, segunda opinião da `design-taste-frontend`. Grave tudo em `docs/design/auditoria-inicial.md` e confira contra a seção 1 | impeccable, web-design-guidelines, design-taste-frontend |
| 2. Fundamentos | Fontes próprias, tokens claro e escuro, `lib/formatos.ts`, ícones, testes T-UI-01, 02 e 06 | impeccable (`normalize`, `typeset`) |
| 3. Componentes | Seção 5 completa, `/_design`, testes T-UI-03 a 05 e 07 | frontend-design, impeccable (`normalize`, `harden`) |
| 4. Shell e navegação | Seção 6, `Logo`, favicon, T-UI-10 | frontend-design, impeccable (`adapt`) |
| 5. Entrada e páginas públicas | `/entrar` e afins, `/termos`, `/privacidade`, 404 | frontend-design, impeccable (`polish`) |
| 6. Telas do pesquisador | Início, plano, editor, formulário do relatório, lista de prazos | impeccable (`adapt`, `clarify`, `polish`) |
| 7. Telas de supervisão e coordenação | Fila, revisão, laboratório, projeto, métricas, admin, perfil | impeccable (`distill`, `polish`) |
| 8. Tema escuro, movimento e estados | Escuro em todas as telas, movimento da seção 4.5, todos os vazios e erros | impeccable (`animate` com movimento baixo, `harden`) |
| 9. Revisão final | `/impeccable audit` e `/impeccable critique` de novo; `web-design-guidelines`; segunda opinião da `design-taste-frontend`; corrija tudo; capturas "depois"; T-UI-08 a 14 | todas |

Ao final de **cada etapa**, rode `web-design-guidelines` nos arquivos alterados e corrija antes de seguir.

---

## 13. Relatório

Crie `docs/relatorios/FASE-1D.md` no mesmo formato das fases anteriores. Inclua:
- o **antes e depois** das 12 telas-chave (desktop e celular), em pares lado a lado com as imagens de `docs/design/antes/` e `docs/design/depois/`;
- a tabela de **proporção de cores** por tela (gelo, petróleo, pêssego, outros);
- a tabela de **contraste** gerada pelo T-UI-01;
- o resumo das auditorias das skills no início e no fim (quantos problemas por gravidade);
- o orçamento (seção 9), antes e depois;
- a lista de **textos que mudaram** e que exigiram ajuste nos testes E2E;
- as decisões tomadas e as perguntas para o usuário.

**Critérios de aceite:**

- [ ] F1D-01 · Skills instaladas no projeto, sem versionar o conteúdo, com `docs/design/SKILLS.md`.
- [ ] F1D-02 · Banco de telas simuladas com os 7 cenários; capturas "antes" e "depois" das 12 telas-chave.
- [ ] F1D-03 · Fontes próprias (Plex Sans, Serif e Mono); Google Fonts removido do HTML e da CSP.
- [ ] F1D-04 · Tokens claro e escuro exatamente da seção 4.2; T-UI-01 e T-UI-02 passando.
- [ ] F1D-05 · Proporção 60/30/10 dentro das faixas em todas as telas de trabalho.
- [ ] F1D-06 · Componentes da seção 5 completos e usados em todas as telas; nenhum selo, cor ou formatador solto.
- [ ] F1D-07 · Shell com barra lateral (desktop) e barras superior e inferior (celular), por papel; título por página; 404 própria.
- [ ] F1D-08 · Todas as rotas da seção 7 refeitas e conferidas em 1366 px e 390 px, nos dois temas.
- [ ] F1D-09 · Nenhuma mensagem técnica para quem não é administrador; todos os erros com "Tentar de novo" quando faz sentido.
- [ ] F1D-10 · Checklist WCAG 2.2 AA da seção 8 completo; T-UI-08 a 11 passando.
- [ ] F1D-11 · Orçamento da seção 9 cumprido; T-UI-13 passando.
- [ ] F1D-12 · Regressão visual configurada no CI; todos os testes das fases anteriores passando.
- [ ] F1D-13 · CI do pull request `fase-1d` verde, com o link; relatório completo com as saídas reais.

Não gere `.zip`: o auditor lê a pasta do projeto direto.
