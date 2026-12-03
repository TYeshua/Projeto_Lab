# PROMPT DE DESENVOLVIMENTO — FASE 1E · lab-manager
## Responsividade: celular (retrato e paisagem) e tablet

> Especificação oficial da Fase 1E. Antes de começar, leia:
> - `docs/relatorios/FASE-1D.md`;
> - `docs/prompts/PROMPT-FASE-1D.md` (identidade visual, tokens e componentes).
>
> Tudo o que a Fase 1D definiu continua valendo. **Esta fase não muda banco, RPC, regra de negócio nem a identidade visual**: muda **como a interface se adapta** a cada tamanho, orientação e forma de toque.
>
> Em caso de conflito entre uma skill e este documento, este documento vence.

### Objetivo

O app precisa parecer feito **para** o aparelho, não esticado ou espremido nele. A referência principal é o **iPhone 16 Pro**, usado em pé (retrato) e deitado (paisagem):

| Orientação | Área (CSS px) | Áreas seguras (px) |
|---|---|---|
| Retrato | 402 × 874 | topo 62, base 34 |
| Paisagem | 874 × 402 | laterais ≈ 62, base ≈ 20 |

Na paisagem, a ilha dinâmica fica de **um** dos lados, conforme o lado para onde o aparelho girou.

Também valem os tablets, do iPad mini ao iPad Pro 13", nas duas orientações.

---

## 0. Ponto de partida e regras desta fase

1. **Base:** `main` depois do merge do pull request #3 (`fase-1d`). Crie `fase-1e` a partir de `main`.
2. **Não misture outro trabalho.** Na pasta do projeto existem mudanças não commitadas de outra frente ("agenda, demandas e planos compartilhados", com migração `20261206000001` e teste `011_agenda_and_shared_plans`).
   - Elas **não entram nesta fase**.
   - Se forem suas, guarde numa branch própria (`git stash` ou commit em `agenda-planos-compartilhados`) antes de criar `fase-1e`.
   - Elas passam por auditoria separada antes de qualquer merge.
3. **Proibido nesta fase:** migração, RPC, política do banco, regra de negócio, tokens de cor novos ou mudança de identidade.
4. **Testes existentes continuam passando.** Preserve os nomes acessíveis; quando um texto mudar de propósito, atualize o teste no mesmo commit e liste a mudança no relatório.
5. **Uma etapa por vez** (seção 9), com CI verde antes da seguinte. A Fase 1D teve 4 etapas com o `e2e` vermelho. Desta vez, se o CI falhar, a etapa seguinte não começa.
6. Commits pequenos (Conventional Commits) e pull request `fase-1e` → `main` no final.

---

## 1. Diagnóstico do auditor

Feito com o banco de telas simuladas da Fase 1D. Capturei as 12 telas-chave em 402 × 874, 874 × 402, 820 × 1180 e 1180 × 820, e li o código do shell.

| # | Problema | Evidência |
|---|---|---|
| R1 | **Celular na paisagem fica inutilizável.** A barra superior (56 px), a faixa do cabeçalho (≈ 150–190 px) e a barra inferior (64 px) ocupam cerca de 70% dos 402 px de altura | No formulário do relatório em 874 × 402 não aparece **nenhum** campo: só o cabeçalho, a barra "Enviar relatório" e a navegação. Na fila, aparecem os filtros e nenhum relatório. No Safari real a altura útil é ainda menor |
| R2 | **Áreas seguras laterais ignoradas.** O `index.html` usa `viewport-fit=cover`, mas o código só trata `safe-area-inset-bottom` | Na paisagem, a ilha dinâmica (≈ 62 px de um lado) passa por cima do conteúdo, do logo e dos itens das barras |
| R3 | **Tablet em pé usa o layout de celular esticado.** Um único ponto de quebra (`lg` = 1024 px) | iPad 11" em pé (820 px): a barra inferior com 4 itens a ~200 px um do outro; linhas de texto com ~790 px; a tela de revisão empilha o painel de decisão em vez de usar a largura |
| R4 | **Sem camada intermediária.** `md:` aparece 8 vezes no código e `lg:` 134 vezes | Não há layout pensado para 600–1023 px nem para altura baixa |
| R5 | **Teclado do iPhone e barras fixas.** O formulário e a revisão têm barra de ação fixa acima da barra inferior | Com o teclado aberto, as duas barras flutuam sobre o campo em que a pessoa está digitando |
| R6 | **Grade de prazos com alvos de 24 px no toque** | Pergunta 4 do relatório 1D |
| R7 | **Faixa do cabeçalho alta demais em formulários no celular** | "Escrever relatório" em 402 × 874: barra superior + faixa = 262 px (30% da tela) antes do primeiro campo |
| R8 | **O Safari pode aumentar o texto sozinho na paisagem.** Falta `text-size-adjust: 100%` | Ausente em `index.css` |
| R9 | **Testes só no Chrome e numa largura de celular (390 × 844).** O iPhone usa WebKit | `playwright.telas.config.ts` e `playwright.config.ts`: nenhum projeto WebKit, nenhuma paisagem, nenhum tablet |

O que já está bom e deve ficar:
- uso de `dvh`;
- campos com 16 px (o iOS não dá zoom ao focar);
- alvos de 44 px nos controles;
- `touch-action: manipulation`;
- hover só em aparelhos com mouse (padrão do Tailwind v4);
- a barra inferior com 4 destinos e rótulo;
- o diálogo virando folha que sobe de baixo no celular;
- a área segura de baixo na barra inferior.

---

## 2. Decisões do auditor sobre as perguntas do relatório 1D

1. **Proporção 60/30/10.** O piso de pêssego medido em pixels, tela por tela, foi um erro da especificação: um único botão ocupa menos de 1% da tela. Vale a combinação **(a) + (b)**:
   - **Faixa completa** (gelo 55–68%, petróleo 24–36%, pêssego 5–12%): só nas telas com algo "da vez" (início do pesquisador, início do supervisor, fila e revisão).
   - **Demais telas:** gelo 55–70%, petróleo 24–40% e pêssego **≤ 12%, sem piso**.
   - **Paisagem do celular:** fica **fora** da medição. Ali a prioridade é a área útil (seção 5.1).
   - O pêssego continua sendo só "sua vez", como a etapa 9 deixou.
   - Atualize `EXCECOES` e as faixas do T-UI-12 com isso e apague a lista de exceções que deixar de ser necessária.
2. **Convite mostrando laboratório e projeto antes da conta:** fica para a próxima fase funcional (exige RPC nova).
3. **Adiar o Pyodide:** fica para a próxima fase funcional. É desempenho e dados móveis, não interface.
4. **Grade de prazos no toque:** resolvido na seção 6.6.
5. **Convite em formulário na aba, não em diálogo:** decisão aceita. No celular ele funciona melhor assim.

---

## 3. Skills

Use as skills que a Fase 1D já instalou em `.agents/skills/`:

| Skill | Uso nesta fase |
|---|---|
| **impeccable** | `adapt` é o comando central desta fase. Rode-o em cada tela, com a matriz da seção 4.1 como contexto. Depois `polish` em cada tela terminada; `audit` e `critique` no começo e no fim |
| **web-design-guidelines** | Revisão no fim de cada etapa: toque, foco, teclado virtual, áreas seguras e desempenho no celular |
| **frontend-design** | Só para o trilho de navegação (seção 5.2) e o cabeçalho compacto (seção 6.1) |

Não use `design-taste-frontend` nesta fase.

---

## 4. Modelo de adaptação

### 4.1 Matriz de aparelhos (CSS px)

| Projeto de teste | Retrato | Paisagem | Motor |
|---|---|---|---|
| `iphone-se` | 375 × 667 | — | WebKit |
| `iphone16pro` (**principal**) | 402 × 874 | 874 × 402 | WebKit |
| `iphone16pro-safari` (altura útil com as barras do Safari) | 402 × 760 | 874 × 340 | WebKit |
| `iphone16promax` | 440 × 956 | — | WebKit |
| `android` | 412 × 915 | 915 × 412 | Chromium |
| `ipad-mini` | 744 × 1133 | 1133 × 744 | WebKit |
| `ipad11` | 820 × 1180 | 1180 × 820 | WebKit |
| `ipadpro13` | 1032 × 1376 | 1376 × 1032 | WebKit |
| `desktop` (já existe) | 1366 × 900 | — | Chromium |

Todos os celulares e tablets usam `isMobile: true` e `hasTouch: true`. **O iPhone e o iPad rodam em WebKit**, o motor do Safari: instale com `npx playwright install --with-deps webkit` no CI.

### 4.2 Classes de tamanho (largura **e** altura)

Mesma ideia das classes de tamanho do iOS: a forma do layout depende da largura **e** da altura.

| Classe | Condição | Navegação | Exemplos |
|---|---|---|---|
| **Compacta** | largura < 600 px | Barra superior + barra inferior (o shell atual de celular) | iPhone em pé |
| **Média** | 600 ≤ largura < 1024 | **Trilho lateral** de 80 px (seção 5.2), sem barra superior nem inferior | iPad em pé, iPad mini |
| **Expandida** | largura ≥ 1024 | Barra lateral de 248 px que recolhe (a atual) | iPad deitado, iPad Pro em pé, desktop |
| **Altura baixa** (prevalece sobre a largura) | paisagem com altura ≤ 500 px | **Trilho lateral compacto** de 72 px; cabeçalho compacto (seção 6.1); nenhuma barra fixa em cima nem embaixo, salvo a barra de ação | iPhone e Android deitados |

**Como implementar:**

1. Em `index.css`, defina os pontos de quebra como tokens (`--breakpoint-md: 37.5rem`; o `lg` continua em `64rem`) e uma variante própria:

   ```css
   @custom-variant baixa (@media (orientation: landscape) and (max-height: 31.25rem));
   ```

   Use `baixa:` nas classes do Tailwind.
2. Troque `useTelaLarga` por um `useClasseDeTela()` que devolve `'compacta' | 'media' | 'expandida' | 'baixa'`, com `matchMedia` e `useSyncExternalStore`. É a **única** fonte para decidir o shell em JavaScript; o resto é CSS.
3. **Componentes se adaptam ao espaço que recebem, não à tela:** use **container queries** (`@container` do Tailwind v4) na grade de prazos, nos cartões de métrica, nas linhas de lista, na tabela de dados e no formulário do relatório. Assim o mesmo componente funciona ao lado do trilho, da barra lateral ou sozinho.

---

## 5. Shell por classe

### 5.1 Área útil (regra que manda nas outras)

Na tela, o conteúdo da página tem que ter, no mínimo:

| Situação | Área mínima do conteúdo |
|---|---|
| Retrato (celular) | 70% da altura |
| Altura baixa (celular deitado) | 60% da altura |
| Tablet e desktop | 80% da altura |

O resto é o que as barras e o cabeçalho fixos ocupam. Vale no topo da página e depois de rolar. Isso é medido pelo teste T-RESP-02.

### 5.2 Trilho lateral (classes média e baixa)

- **Visual:** coluna `faixa-escura` com o logo (só a grade 3 × 3) no topo, os destinos principais (ícone de 24 px com rótulo curto de 12 px embaixo), o contador pêssego da fila e, no pé, "Dar opinião" e o avatar, que abre o menu da conta.
- **Destinos:** os mesmos da barra inferior atual. "Mais" vira um menu ou folha com o resto, **sem** perder nenhum destino da barra lateral da Fase 1D.
- **Largura:** 80 px na média e 72 px na altura baixa, **mais a área segura do lado em que estiver**.
- **Item ativo:** o mesmo da barra lateral (traço pêssego e texto `sobre-petroleo`).
- **Teclado:** setas para cima e para baixo entre os itens; Tab entra e sai do trilho.

### 5.3 Áreas seguras nos quatro lados

- Crie em `index.css`:

  ```css
  --sa-topo:     env(safe-area-inset-top, 0px);
  --sa-base:     env(safe-area-inset-bottom, 0px);
  --sa-esquerda: env(safe-area-inset-left, 0px);
  --sa-direita:  env(safe-area-inset-right, 0px);
  ```

  **Nenhum** arquivo usa `env(safe-area-inset-*)` direto; todos usam essas variáveis. Isso permite simular o iPhone nos testes (seção 8).
- O **conteúdo** tem margem lateral `max(16px, var(--sa-esquerda))` e `max(16px, var(--sa-direita))` no celular. No tablet, 24 px mais as áreas seguras.
- Na paisagem, o trilho soma a área segura do lado dele. O conteúdo soma a do outro lado. O logo, os ícones e os botões nunca ficam na faixa da ilha dinâmica.
- **Todo elemento fixo respeita as áreas seguras dos lados onde encosta:** barras de ação, aviso temporário, diálogo e folha, galeria em tela cheia e menu.
- **App instalado na tela inicial** (modo `standalone`): a barra superior soma `--sa-topo`. Hoje isso já existe no Safari comum, porque o navegador cuida do topo.

### 5.4 Teclado virtual

Com um campo de texto focado num aparelho de toque (`pointer: coarse`):
- a **barra inferior some**;
- as **barras de ação fixas** (formulário do relatório, revisão de plano e de relatório) deixam de ser fixas e ficam no fim do conteúdo.

Elas voltam quando o foco sai do campo.

- **Implementação:** com `focusin`/`focusout` e, onde existir, `window.visualViewport` (evento `resize`) para detectar o teclado. Crie o hook `useTecladoAberto()`.
- **Campo focado visível:** ele nunca fica atrás do teclado. Use `scrollIntoView({ block: 'center' })` depois que o `visualViewport` mudar de tamanho.
- **Atributos dos campos:**
  - `enterkeyhint` adequado ("next" nos campos de uma linha do formulário, "send" no último, "search" na busca);
  - `inputmode` (por exemplo `email` e `search`);
  - `autocapitalize="sentences"` nos textos do relatório;
  - `autocomplete` mantido.

### 5.5 Mudança de orientação

- **Girar o aparelho não perde nada:** texto digitado, imagens enviadas ou em envio, aba ativa, filtros, posição de rolagem do conteúdo e foco.
- **Sem recarregar e sem "pulo":** a animação de troca do shell respeita a seção 4.5 da Fase 1D e é instantânea com movimento reduzido.
- **Diálogo ou folha aberta continua aberta** e se reposiciona.

---

## 6. Componentes e telas por classe

### 6.1 `PageHeader`

- **Compacta (celular em pé):**
  - a faixa petróleo tem a trilha de navegação em **uma** linha (truncada com reticências; o caminho completo fica no `title`), o título em Serif de 24 px e **uma** linha de contexto;
  - as ações secundárias ("Todos os prazos", "Ver plano") saem da faixa e vão para um botão "Mais ações" (ícone de 44 px) no canto da faixa, ou para dentro do conteúdo quando forem a navegação natural;
  - **meta:** a faixa com no máximo 160 px nas telas de formulário (hoje são cerca de 206 px, mais a barra superior).
- **Altura baixa:**
  - faixa de **uma linha só** com no máximo 56 px: título em Sans 600 de 18 px, contexto truncado à direita, ação principal como botão compacto;
  - a faixa **não** é fixa, rola junto com o conteúdo;
  - o título em Serif volta quando a altura voltar.
- **Média:** igual à expandida, com o título em 28 px.

### 6.2 Formulário do relatório

- **Compacta:** como hoje. Com o teclado aberto, a seção 5.4 vale.
- **Altura baixa:**
  - os três textos ficam em **uma coluna** de no máximo 640 px, cada campo com altura mínima de 3 linhas;
  - atividades e imagens abaixo;
  - a barra de ação vira uma faixa de 52 px que mostra só o status do rascunho e "Enviar relatório";
  - **meta:** o primeiro campo aparece sem rolar.
- **Média:** uma coluna de no máximo 720 px centrada; imagens em grade de 4 colunas.
- **Expandida:** imagens em 4 colunas; a barra de ação dentro do painel do formulário.

### 6.3 Revisão de relatório e homologação de plano

- **Compacta e altura baixa:** a barra "Decidir" fixa (no pé na compacta; à direita, encostada no conteúdo, na altura baixa) abre a decisão em `Sheet`. Na altura baixa, a folha ocupa a altura toda e rola.
- **Média:**
  - o conteúdo em uma coluna de no máximo 680 px;
  - a decisão numa **folha lateral** que entra pela direita, com 360 px, ao tocar em "Decidir";
  - o botão "Decidir" fica no canto inferior direito, acima da área segura.
- **Expandida:** duas colunas, como hoje.

### 6.4 Listas, tabelas e filtros

- **`ResourceList`:**
  - na média, linhas com duas colunas internas (pessoa e plano à esquerda; período, idade e status à direita, alinhados);
  - na altura baixa, linhas mais baixas (mínimo de 56 px).
- **`DataTable`:**
  - cada coluna recebe `prioridade` 1, 2 ou 3;
  - na média, as colunas de prioridade 3 somem; na compacta e na altura baixa, a tabela vira lista "chave: valor", como hoje;
  - **nenhuma** rolagem horizontal em nenhuma classe.
- **`FilterBar`:**
  - **compacta e altura baixa:** um botão "Filtros (n)" abre a folha, e a busca fica visível;
  - **média:** em linha, quebrando;
  - **expandida:** como hoje.

  Na fila, em 874 × 402, pelo menos 2 relatórios aparecem sem rolar.

### 6.5 Diálogos, folhas, menus, avisos e galeria

- **`Dialog`:**
  - compacta: folha de baixo, como hoje;
  - média e expandida: centralizado, até 560 px;
  - altura baixa: **tela cheia**, com o cabeçalho do diálogo fixo e o conteúdo rolando.
- **`Toast`:** na compacta, acima da barra inferior; na altura baixa e na média, no canto inferior direito, respeitando as áreas seguras.
- **Galeria de imagens:**
  - tela cheia em todas as classes do celular;
  - imagem em `object-contain`, usando toda a altura na paisagem;
  - botões anterior e próxima de 44 px nas laterais, dentro das áreas seguras;
  - zoom com pinça na imagem (`touch-action: pinch-zoom` na imagem);
  - imagens nunca esticadas: sempre a proporção original.

### 6.6 Grade de prazos no toque (pergunta 4)

Com `pointer: coarse`:
- a grade vira **resumo visual**: os quadrados não recebem foco nem toque, e o resumo em texto continua;
- logo abaixo dela, a lista "Prazos" (já existe em `/planos/:id/relatorios`) aparece resumida: o prazo da vez, os atrasados e os últimos 3, cada linha com 56 px de altura e link para "Todos os prazos";
- isso cumpre o WCAG 2.5.8 pela exceção de "controle equivalente" e evita toques errados.

Com mouse e teclado (`pointer: fine`), a grade continua interativa como na Fase 1D.

- **Tamanho dos quadrados:** vem do contêiner (container query): 12 px em contêiner menor que 360 px, 14 px até 600 px e 16 px acima.
- **Paisagem do celular:** a grade usa a largura toda, sem quebra de linha de mês.

### 6.7 Telas públicas (entrar, cadastro, convite)

- **Compacta:** como hoje.
- **Altura baixa:**
  - painel petróleo como coluna estreita à esquerda (30% da largura, só logo e frase, sem a grade decorativa);
  - formulário à direita, rolando;
  - o botão de entrar visível sem rolar depois de preencher e-mail e senha.
- **Média em pé:** faixa petróleo no topo, com até 28% da altura (logo, frase e grade decorativa), e o formulário centrado com até 440 px.

### 6.8 Tipografia e toque

- Acrescente em `html`: `-webkit-text-size-adjust: 100%; text-size-adjust: 100%;` (R8).
- **Tamanhos:**
  - texto corrido sempre com 16 px;
  - nada abaixo de 13 px;
  - os rótulos do trilho e da barra inferior podem ter 12 px, porque cada um fica junto do seu ícone.
- **Largura do texto:** no máximo 68 caracteres por linha em qualquer classe. Na média, o conteúdo de leitura e formulário fica em colunas de no máximo 720 px.
- **Com `pointer: coarse`:**
  - todo controle clicável tem área de toque ≥ 44 × 44 px;
  - controles vizinhos ficam a ≥ 8 px um do outro;
  - **exceções:** links dentro de texto corrido e a grade decorativa.
  - Para aumentar a área de toque sem mudar o desenho, use um pseudo-elemento invisível.
- **Gestos:**
  - nada de gesto próprio de arrastar na horizontal que brigue com o "voltar" do Safari (que arrasta a partir da borda esquerda);
  - o "puxar para atualizar" do navegador continua funcionando no celular (o `overscroll-behavior: none` atual só vale com mouse; mantenha assim).

---

## 7. Ordem das telas

Aplique a seção 6 nas 12 telas-chave da Fase 1D primeiro, nesta ordem (as de uso real do piloto vêm antes):
1. formulário do relatório;
2. início do pesquisador;
3. fila;
4. revisão;
5. entrar;
6. editor do plano;
7. início da coordenação;
8. laboratório;
9. projeto;
10. métricas;
11. perfil;
12. admin.

Depois, as demais rotas da matriz da Fase 1D.

---

## 8. Testes obrigatórios

**Novos projetos no Playwright.** Acrescente a matriz da seção 4.1 ao `playwright.telas.config.ts`:
- o **iPhone e o iPad em WebKit**;
- o tema escuro só no `iphone16pro` e no `ipad11`, para conter o tempo do CI.

Os testes de fluxo (`playwright.config.ts`, com o Supabase local) ganham o projeto `iphone16pro-webkit`, em retrato, para os fluxos das Fases 1B e 1C (relatório com imagem e revisão).

**Simulação das áreas seguras.** O banco de telas aceita a opção `areaSegura: 'iphone-retrato' | 'iphone-paisagem-esquerda' | 'iphone-paisagem-direita'`. Ela:
1. sobrescreve as variáveis `--sa-*` com os valores do iPhone 16 Pro;
2. desenha, só nas capturas, um retângulo escuro onde ficam a ilha dinâmica e o indicador da tela inicial.

| ID | Teste |
|---|---|
| T-RESP-01 | Nenhuma rolagem horizontal, em todas as rotas e todos os projetos da matriz |
| T-RESP-02 | Área útil (seção 5.1): mede a altura visível do conteúdo menos as barras e cabeçalhos fixos, no topo e depois de rolar 400 px, em todas as telas de trabalho |
| T-RESP-03 | Áreas seguras: nas três simulações, nenhum elemento interativo e nenhum texto cruza as faixas da ilha dinâmica e do indicador da tela inicial (confira os retângulos com `getBoundingClientRect`) |
| T-RESP-04 | Área de toque: nos projetos de toque, todo elemento clicável visível tem ≥ 44 × 44 px e ≥ 8 px de distância do vizinho, salvo as exceções da seção 6.8. A saída lista as violações com seletor e tamanho |
| T-RESP-05 | Teclado: no `iphone16pro` (WebKit), focar "O que fiz" esconde a barra inferior e solta a barra de ação; o campo focado fica visível; ao sair do campo, tudo volta |
| T-RESP-06 | Mudança de orientação: digitar no formulário, anexar a imagem de teste, girar para a paisagem e voltar; o texto, a imagem, o foco e a rolagem continuam; sem rolagem horizontal |
| T-RESP-07 | Shell por classe: em cada projeto, aparece a navegação certa (barras, trilho ou barra lateral) e **todos** os destinos da Fase 1D continuam alcançáveis por toque e por teclado |
| T-RESP-08 | Grade de prazos: com toque, os quadrados não recebem foco e a lista resumida aparece; com mouse, a navegação por setas continua (T-UI-04) |
| T-RESP-09 | Texto: `text-size-adjust` presente; o zoom de texto a 200% (fonte raiz de 32 px) não corta conteúdo na compacta nem na altura baixa |
| T-RESP-10 | axe sem violações `serious` ou `critical` em todas as rotas de todos os projetos novos |
| T-RESP-11 | Regressão visual: as 12 telas-chave em `iphone16pro` (retrato e paisagem) e `ipad11` (retrato e paisagem), tema claro, com a área segura simulada (linha de base gerada no CI) |
| T-RESP-12 | Proporção de cores com as faixas novas da seção 2 |
| T-RESP-13 | Regressão: todos os testes das fases anteriores passam |

---

## 9. Ordem de trabalho

| Etapa | O que fazer | Skills |
|---|---|---|
| 1. Linha de base | Projetos da matriz, simulação das áreas seguras e capturas "antes" das 12 telas-chave em `iphone16pro` (retrato e paisagem) e `ipad11` (retrato e paisagem); `/impeccable audit` e `/impeccable critique` com foco em celular e tablet; T-RESP-01 a 04 rodando (podem falhar) | impeccable, web-design-guidelines |
| 2. Fundamentos | Tokens de quebra, variante `baixa:`, `useClasseDeTela`, variáveis `--sa-*`, `text-size-adjust`, `useTecladoAberto` | impeccable (`adapt`) |
| 3. Shell | Trilho lateral, shell por classe, áreas seguras nos 4 lados, teclado, troca de orientação; T-RESP-05 a 07 | frontend-design, impeccable (`adapt`) |
| 4. Componentes | `PageHeader` compacto, `Dialog`/`Sheet`/`Toast`, galeria, `DataTable` com prioridades, `FilterBar`, grade de prazos no toque, container queries | impeccable (`adapt`, `polish`) |
| 5. Telas | Ordem da seção 7 | impeccable (`adapt`, `polish`) |
| 6. Revisão final | `/impeccable audit` e `critique` de novo; `web-design-guidelines`; capturas "depois"; T-RESP-08 a 13 | todas |

Ao final de cada etapa, rode `web-design-guidelines` nos arquivos alterados.

---

## 10. Relatório

Crie `docs/relatorios/FASE-1E.md` no mesmo formato da Fase 1D. Inclua:
- **antes e depois** das 12 telas-chave em `iphone16pro` retrato e paisagem e em `ipad11` retrato e paisagem, com a área segura simulada visível (WebP em `docs/design/antes-1e/` e `docs/design/depois-1e/`);
- a tabela de **área útil** por tela e classe (T-RESP-02), antes e depois;
- as violações de **área de toque** (T-RESP-04), antes e depois;
- a tabela de **proporção** com as faixas novas;
- os textos que mudaram e exigiram ajuste nos testes;
- decisões e perguntas para o usuário.

**Critérios de aceite:**

- [ ] F1E-01 · Matriz da seção 4.1 no Playwright, com iPhone e iPad em WebKit.
- [ ] F1E-02 · Classes compacta, média, expandida e altura baixa; `useClasseDeTela` como única fonte em JavaScript; container queries nos componentes da seção 4.2.
- [ ] F1E-03 · Trilho lateral na média e na altura baixa, sem perder nenhum destino.
- [ ] F1E-04 · Áreas seguras nos 4 lados pelas variáveis `--sa-*`; T-RESP-03 passando nas três simulações.
- [ ] F1E-05 · Área útil mínima em todas as telas de trabalho (T-RESP-02); o formulário do relatório mostra o primeiro campo sem rolar em 874 × 402.
- [ ] F1E-06 · Teclado virtual e troca de orientação sem perda (T-RESP-05 e 06).
- [ ] F1E-07 · Toque: ≥ 44 px e ≥ 8 px entre controles (T-RESP-04); grade de prazos resolvida (T-RESP-08).
- [ ] F1E-08 · Telas da seção 6 adaptadas nas quatro classes; nenhuma rolagem horizontal (T-RESP-01).
- [ ] F1E-09 · axe, regressão visual e proporção (T-RESP-10 a 12).
- [ ] F1E-10 · CI verde ao fim de **cada** etapa e no pull request, com os links; todos os testes das fases anteriores passando.

Não gere `.zip`: o auditor lê a pasta do projeto direto.
