# Relatório — Fase 1D

**Data:** 03/12/2026 · **Branch:** `fase-1d` (a partir de `main` em `dc25e14`, merge do PR #2 da `fase-1c`) · **Especificação:** [`docs/prompts/PROMPT-FASE-1D.md`](../prompts/PROMPT-FASE-1D.md)

**CI verde do código final:** [execução `#47105546682`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47105546682), commit `ac6f803`, com `engine`, `frontend`, `database`, `perf`, `telas` e `e2e` verdes. O job `telas` já compara as 48 imagens da linha de base visual.

---

## 1. Resumo

A Fase 1D trocou a identidade visual e refez a interface inteira **sem mudar banco, RPC, política ou regra de negócio**. Nenhuma migração nova; nenhuma funcionalidade removida.

- **Identidade "caderno de laboratório de precisão".**
  - **Cores:** tokens 60/30/10 em OKLCH (branco gelo, petróleo profundo e pêssego suave só para "sua vez"), com tema escuro completo.
  - **Fontes:** IBM Plex Sans, Serif e Mono servidas pelo próprio app; o Google Fonts saiu do HTML e da CSP.
  - **Ícones e formatação:** ícones Phosphor só no peso regular; um único formatador de datas, números e fuso (`lib/formatos.ts`).
- **Sistema de componentes** em `frontend/src/components` (um arquivo por componente), com a página `/_design`, que só existe em desenvolvimento.
- **Shell novo.**
  - **Desktop:** barra lateral por papel, que recolhe.
  - **Celular:** barras superior e inferior, com a folha "Mais".
  - **Geral:** menu da conta com tema, seletor de laboratório e 404 própria.
- **Todas as rotas refeitas**, conferidas em 1366 px e 390 px, claro e escuro. Nenhuma mensagem técnica chega a quem não é administrador.
- **Banco de telas simuladas** em `frontend/tests/visual`.
  - **Base:** 7 cenários de dados, Supabase simulado e capturas.
  - **Testes:** axe, reflow em 320 px, foco com barras fixas, movimento reduzido, regressão visual, proporção de cores e orçamento.
  - **CI:** roda no job `telas`.
- **Auditoria de design** com as skills no início e no fim (seção 5).
  - **Notas:** 22/40 → 26/40 nas heurísticas e 13/20 → 15/20 na auditoria técnica.
  - **Problemas:** os P1 encontrados no fim foram corrigidos.

**O que não foi cumprido.** A proporção 60/30/10 (F1D-05) ficou dentro das faixas em **4 de 22** capturas de trabalho. O motivo é um conflito da própria especificação, explicado na seção 3 e em "Perguntas para o usuário".

---

## 2. Antes e depois das 12 telas-chave

Capturas do banco de telas, tema claro. Mesmos dados e relógio fixo (02/12/2026, 10:30 em Belém), antes e depois. As matrizes completas, com os dois temas, saem de `npm run telas` em `frontend/tests/visual/saida/`.

### Desktop (1366 × 900)

| Tela | Antes | Depois |
|---|---|---|
| Entrar | <img src="../design/antes/entrar-desktop.webp" width="380" alt="Entrar antes, desktop"> | <img src="../design/depois/entrar-desktop.webp" width="380" alt="Entrar depois, desktop"> |
| Início do pesquisador | <img src="../design/antes/inicio-pesquisador-desktop.webp" width="380" alt="Início do pesquisador antes, desktop"> | <img src="../design/depois/inicio-pesquisador-desktop.webp" width="380" alt="Início do pesquisador depois, desktop"> |
| Início da coordenação | <img src="../design/antes/inicio-coordenacao-desktop.webp" width="380" alt="Início da coordenação antes, desktop"> | <img src="../design/depois/inicio-coordenacao-desktop.webp" width="380" alt="Início da coordenação depois, desktop"> |
| Formulário do relatório | <img src="../design/antes/formulario-relatorio-desktop.webp" width="380" alt="Formulário do relatório antes, desktop"> | <img src="../design/depois/formulario-relatorio-desktop.webp" width="380" alt="Formulário do relatório depois, desktop"> |
| Fila de revisão | <img src="../design/antes/fila-desktop.webp" width="380" alt="Fila de revisão antes, desktop"> | <img src="../design/depois/fila-desktop.webp" width="380" alt="Fila de revisão depois, desktop"> |
| Revisão de relatório | <img src="../design/antes/revisao-desktop.webp" width="380" alt="Revisão de relatório antes, desktop"> | <img src="../design/depois/revisao-desktop.webp" width="380" alt="Revisão de relatório depois, desktop"> |
| Editor do plano | <img src="../design/antes/editor-plano-desktop.webp" width="380" alt="Editor do plano antes, desktop"> | <img src="../design/depois/editor-plano-desktop.webp" width="380" alt="Editor do plano depois, desktop"> |
| Laboratório | <img src="../design/antes/laboratorio-desktop.webp" width="380" alt="Laboratório antes, desktop"> | <img src="../design/depois/laboratorio-desktop.webp" width="380" alt="Laboratório depois, desktop"> |
| Projeto | <img src="../design/antes/projeto-desktop.webp" width="380" alt="Projeto antes, desktop"> | <img src="../design/depois/projeto-desktop.webp" width="380" alt="Projeto depois, desktop"> |
| Métricas do piloto | <img src="../design/antes/metricas-desktop.webp" width="380" alt="Métricas do piloto antes, desktop"> | <img src="../design/depois/metricas-desktop.webp" width="380" alt="Métricas do piloto depois, desktop"> |
| Painel da plataforma | <img src="../design/antes/admin-desktop.webp" width="380" alt="Painel da plataforma antes, desktop"> | <img src="../design/depois/admin-desktop.webp" width="380" alt="Painel da plataforma depois, desktop"> |
| Meu perfil | <img src="../design/antes/perfil-desktop.webp" width="380" alt="Meu perfil antes, desktop"> | <img src="../design/depois/perfil-desktop.webp" width="380" alt="Meu perfil depois, desktop"> |

### Celular (390 × 844)

| Tela | Antes | Depois |
|---|---|---|
| Entrar | <img src="../design/antes/entrar-celular.webp" width="180" alt="Entrar antes, celular"> | <img src="../design/depois/entrar-celular.webp" width="180" alt="Entrar depois, celular"> |
| Início do pesquisador | <img src="../design/antes/inicio-pesquisador-celular.webp" width="180" alt="Início do pesquisador antes, celular"> | <img src="../design/depois/inicio-pesquisador-celular.webp" width="180" alt="Início do pesquisador depois, celular"> |
| Início da coordenação | <img src="../design/antes/inicio-coordenacao-celular.webp" width="180" alt="Início da coordenação antes, celular"> | <img src="../design/depois/inicio-coordenacao-celular.webp" width="180" alt="Início da coordenação depois, celular"> |
| Formulário do relatório | <img src="../design/antes/formulario-relatorio-celular.webp" width="180" alt="Formulário do relatório antes, celular"> | <img src="../design/depois/formulario-relatorio-celular.webp" width="180" alt="Formulário do relatório depois, celular"> |
| Fila de revisão | <img src="../design/antes/fila-celular.webp" width="180" alt="Fila de revisão antes, celular"> | <img src="../design/depois/fila-celular.webp" width="180" alt="Fila de revisão depois, celular"> |
| Revisão de relatório | <img src="../design/antes/revisao-celular.webp" width="180" alt="Revisão de relatório antes, celular"> | <img src="../design/depois/revisao-celular.webp" width="180" alt="Revisão de relatório depois, celular"> |
| Editor do plano | <img src="../design/antes/editor-plano-celular.webp" width="180" alt="Editor do plano antes, celular"> | <img src="../design/depois/editor-plano-celular.webp" width="180" alt="Editor do plano depois, celular"> |
| Laboratório | <img src="../design/antes/laboratorio-celular.webp" width="180" alt="Laboratório antes, celular"> | <img src="../design/depois/laboratorio-celular.webp" width="180" alt="Laboratório depois, celular"> |
| Projeto | <img src="../design/antes/projeto-celular.webp" width="180" alt="Projeto antes, celular"> | <img src="../design/depois/projeto-celular.webp" width="180" alt="Projeto depois, celular"> |
| Métricas do piloto | <img src="../design/antes/metricas-celular.webp" width="180" alt="Métricas do piloto antes, celular"> | <img src="../design/depois/metricas-celular.webp" width="180" alt="Métricas do piloto depois, celular"> |
| Painel da plataforma | <img src="../design/antes/admin-celular.webp" width="180" alt="Painel da plataforma antes, celular"> | <img src="../design/depois/admin-celular.webp" width="180" alt="Painel da plataforma depois, celular"> |
| Meu perfil | <img src="../design/antes/perfil-celular.webp" width="180" alt="Meu perfil antes, celular"> | <img src="../design/depois/perfil-celular.webp" width="180" alt="Meu perfil depois, celular"> |


---

## 3. Proporção de cores (seção 10.3)

Medida por `frontend/scripts/design/proporcao_cores.mjs` (culori + pngjs) nas capturas de trabalho, tema claro. Cada pixel vai para a família do token mais próximo em OKLCH; o que fica longe de todos os tokens conta como "status e imagens". As faixas da seção 4.2 são:
- gelo: 55 a 68%;
- petróleo: 24 a 36%;
- pêssego: 5 a 12%;
- status e imagens: até 8%.

| Tela | Largura (px) | Gelo | Petróleo | Pêssego | Status/imagens | Situação |
|---|---|---:|---:|---:|---:|---|
| inicio-pesquisador | 1366 |  56.3% |  30.8% |  11.8% |   1.1% | ok |
| inicio-supervisor | 1366 |  61.0% |  30.0% |   6.6% |   2.4% | ok |
| inicio-coordenacao | 1366 |  61.3% |  30.0% |   6.2% |   2.5% | ok |
| fila | 1366 |  61.9% |  30.0% |   6.3% |   1.8% | ok |
| revisao | 1366 |  54.2% ✗ |  33.5% |  10.7% |   1.7% | fora da faixa |
| formulario-relatorio | 1366 |  67.1% |  31.6% |   0.7% ✗ |   0.6% | fora da faixa |
| editor-plano | 1366 |  59.6% |  37.4% ✗ |   1.8% ✗ |   1.2% | fora da faixa |
| laboratorio | 1366 |  66.6% |  31.9% |   0.3% ✗ |   1.2% | fora da faixa |
| projeto | 1366 |  66.3% |  32.6% |   0.2% ✗ |   0.9% | fora da faixa |
| metricas | 1366 |  59.4% |  33.2% |   0.2% ✗ |   7.2% | fora da faixa |
| perfil | 1366 |  69.3% ✗ |  29.9% |   0.1% ✗ |   0.6% | fora da faixa |
| inicio-pesquisador | 390 |  50.4% ✗ |  27.6% |  20.9% ✗ |   1.2% | fora da faixa |
| inicio-supervisor | 390 |  53.5% ✗ |  26.7% |  13.8% ✗ |   6.0% | fora da faixa |
| inicio-coordenacao | 390 |  51.9% ✗ |  29.2% |  12.5% ✗ |   6.4% | fora da faixa |
| fila | 390 |  57.8% |  26.7% |  12.4% ✗ |   3.1% | fora da faixa |
| revisao | 390 |  52.6% ✗ |  42.0% ✗ |   1.4% ✗ |   4.0% | fora da faixa |
| formulario-relatorio | 390 |  58.4% |  37.3% ✗ |   2.5% ✗ |   1.8% | fora da faixa |
| editor-plano | 390 |  54.6% ✗ |  39.6% ✗ |   2.7% ✗ |   3.1% | fora da faixa |
| laboratorio | 390 |  56.9% |  39.8% ✗ |   0.6% ✗ |   2.6% | fora da faixa |
| projeto | 390 |  59.5% |  38.4% ✗ |   0.4% ✗ |   1.7% | fora da faixa |
| metricas | 390 |  53.2% ✗ |  33.7% |   0.4% ✗ |  12.7% ✗ | fora da faixa |
| perfil | 390 |  68.2% ✗ |  29.8% |   0.3% ✗ |   1.8% | fora da faixa |

4 de 22 capturas dentro das faixas.

**Leitura.** Início (pesquisador, supervisor e coordenação) e a fila ficam dentro das faixas no desktop. As outras capturas falham por dois motivos.

1. **Pêssego abaixo de 5%.** Acontece em perfil, métricas, projeto, laboratório, editor e formulário. A seção 4.2 diz que o pêssego é **sempre "sua vez"**, e essas telas não têm nada da vez de quem as abre. Na etapa 9, tentei pôr pêssego no "botão da ação principal" ("Salvar perfil", "Adicionar projeto"). A crítica final apontou, com razão, que isso ensina o olho a ignorar o pêssego, e voltei atrás.
2. **Pêssego acima de 12% e petróleo acima de 36% no celular.** O painel "Relatório da vez" e a linha "Mais antigo" ocupam uma fração grande de 390 × 844. A faixa do cabeçalho, a barra superior e a barra inferior somam petróleo numa tela baixa.

O teste T-UI-12 mede todas as telas e anexa os números em cada execução. As capturas fora da faixa estão numa lista de exceções explícita (`EXCECOES` em `frontend/tests/visual/regressao.telas.ts`), que aponta para a pergunta 1. As demais falham o CI se saírem da faixa.

---

## 4. Contraste (T-UI-01)

Tabela gerada por `CONTRASTE_TABELA=1 npx vitest run src/design/contraste.test.ts` e guardada em [`docs/design/contraste.md`](../design/contraste.md). São **78 pares** (claro e escuro): texto ≥ 4,5:1, controles, foco e grade ≥ 3:1. **Todos passam.**

| Tema | Uso | Frente | Fundo | Contraste | Mínimo | Resultado |
|---|---|---|---|---|---|---|
| claro | Texto principal | `tinta` #041e26 | `gelo` #f2f8fa | 16,04:1 | 4,5:1 | ok |
| claro | Texto em campos e painéis | `tinta` #041e26 | `gelo-superficie` #fbfeff | 16,97:1 | 4,5:1 | ok |
| claro | Texto em linha com hover | `tinta` #041e26 | `gelo-2` #eaf2f4 | 15,13:1 | 4,5:1 | ok |
| claro | Texto em item selecionado | `tinta` #041e26 | `gelo-3` #e0eaec | 14,04:1 | 4,5:1 | ok |
| claro | Texto secundário | `tinta-suave` #435961 | `gelo` #f2f8fa | 6,86:1 | 4,5:1 | ok |
| claro | Dica de campo | `tinta-suave` #435961 | `gelo-superficie` #fbfeff | 7,26:1 | 4,5:1 | ok |
| claro | Cabeçalho de tabela | `tinta-suave` #435961 | `gelo-2` #eaf2f4 | 6,47:1 | 4,5:1 | ok |
| claro | Botão desativado | `tinta-suave` #435961 | `gelo-3` #e0eaec | 6,01:1 | 4,5:1 | ok |
| claro | Link | `petroleo-link` #005064 | `gelo` #f2f8fa | 8,39:1 | 4,5:1 | ok |
| claro | Link em painel | `petroleo-link` #005064 | `gelo-superficie` #fbfeff | 8,88:1 | 4,5:1 | ok |
| claro | Link em linha com hover | `petroleo-link` #005064 | `gelo-2` #eaf2f4 | 7,91:1 | 4,5:1 | ok |
| claro | Título na faixa do cabeçalho | `sobre-petroleo` #f2f8fa | `faixa` #053c4b | 11,20:1 | 4,5:1 | ok |
| claro | Contexto na faixa | `sobre-petroleo-suave` #acc2c8 | `faixa` #053c4b | 6,48:1 | 4,5:1 | ok |
| claro | Item ativo na barra lateral | `sobre-petroleo` #f2f8fa | `faixa-escura` #002c38 | 13,88:1 | 4,5:1 | ok |
| claro | Itens da barra lateral | `sobre-petroleo-suave` #acc2c8 | `faixa-escura` #002c38 | 8,04:1 | 4,5:1 | ok |
| claro | Botão principal | `sobre-acao` #f2f8fa | `petroleo` #053c4b | 11,20:1 | 4,5:1 | ok |
| claro | Botão principal (hover) | `sobre-acao` #f2f8fa | `petroleo-hover` #00313f | 12,98:1 | 4,5:1 | ok |
| claro | Botão "sua vez" | `sobre-pessego` #041e26 | `pessego` #f4c1a5 | 10,69:1 | 4,5:1 | ok |
| claro | Painel "Relatório da vez" | `tinta` #041e26 | `pessego-tint` #feece1 | 15,02:1 | 4,5:1 | ok |
| claro | Contexto no painel da vez | `tinta-suave` #435961 | `pessego-tint` #feece1 | 6,43:1 | 4,5:1 | ok |
| claro | Status validado | `petroleo-link` #005064 | `petroleo-tint` #ddeff4 | 7,59:1 | 4,5:1 | ok |
| claro | Status aguardando | `aguardando-texto` #145080 | `aguardando-tint` #e1f1ff | 7,31:1 | 4,5:1 | ok |
| claro | Status ajuste pedido | `ajuste-texto` #683c00 | `ajuste-tint` #fef2cc | 8,41:1 | 4,5:1 | ok |
| claro | Status atrasado | `atrasado-texto` #a21b18 | `atrasado-tint` #ffe7e5 | 6,66:1 | 4,5:1 | ok |
| claro | Status desvio de escopo | `desvio-texto` #6d3369 | `desvio-tint` #f9e9f7 | 7,69:1 | 4,5:1 | ok |
| claro | Mensagem de erro do campo | `atrasado-texto` #a21b18 | `gelo` #f2f8fa | 7,25:1 | 4,5:1 | ok |
| claro | Botão perigo | `atrasado-texto` #a21b18 | `gelo-superficie` #fbfeff | 7,68:1 | 4,5:1 | ok |
| claro | Borda de campo e checkbox | `linha-forte` #6f7d81 | `gelo` #f2f8fa | 3,97:1 | 3:1 | ok |
| claro | Borda de campo | `linha-forte` #6f7d81 | `gelo-superficie` #fbfeff | 4,20:1 | 3:1 | ok |
| claro | Anel de foco | `foco` #053c4b | `gelo` #f2f8fa | 11,20:1 | 3:1 | ok |
| claro | Anel de foco em painel | `foco` #053c4b | `gelo-superficie` #fbfeff | 11,86:1 | 3:1 | ok |
| claro | Grade: validado e borda da vez | `petroleo` #053c4b | `gelo` #f2f8fa | 11,20:1 | 3:1 | ok |
| claro | Grade: borda aguardando | `aguardando-texto` #145080 | `gelo` #f2f8fa | 7,86:1 | 3:1 | ok |
| claro | Grade: borda ajuste | `ajuste-texto` #683c00 | `gelo` #f2f8fa | 8,79:1 | 3:1 | ok |
| claro | Grade: borda atrasado | `atrasado-texto` #a21b18 | `gelo` #f2f8fa | 7,25:1 | 3:1 | ok |
| claro | Grade: borda desvio | `desvio-texto` #6d3369 | `gelo` #f2f8fa | 8,37:1 | 3:1 | ok |
| claro | Grade: futuro (tracejado) | `linha-forte` #6f7d81 | `gelo-2` #eaf2f4 | 3,74:1 | 3:1 | ok |
| claro | Indicador ativo na navegação | `pessego` #f4c1a5 | `faixa-escura` #002c38 | 9,25:1 | 3:1 | ok |
| claro | Contador da fila na barra | `pessego` #f4c1a5 | `faixa` #053c4b | 7,47:1 | 3:1 | ok |
| escuro | Texto principal | `tinta` #eaf2f3 | `gelo` #061116 | 16,77:1 | 4,5:1 | ok |
| escuro | Texto em campos e painéis | `tinta` #eaf2f3 | `gelo-superficie` #091a1f | 15,68:1 | 4,5:1 | ok |
| escuro | Texto em linha com hover | `tinta` #eaf2f3 | `gelo-2` #0d2026 | 14,77:1 | 4,5:1 | ok |
| escuro | Texto em item selecionado | `tinta` #eaf2f3 | `gelo-3` #12272e | 13,56:1 | 4,5:1 | ok |
| escuro | Texto secundário | `tinta-suave` #a4b5b9 | `gelo` #061116 | 8,94:1 | 4,5:1 | ok |
| escuro | Dica de campo | `tinta-suave` #a4b5b9 | `gelo-superficie` #091a1f | 8,36:1 | 4,5:1 | ok |
| escuro | Cabeçalho de tabela | `tinta-suave` #a4b5b9 | `gelo-2` #0d2026 | 7,88:1 | 4,5:1 | ok |
| escuro | Botão desativado | `tinta-suave` #a4b5b9 | `gelo-3` #12272e | 7,23:1 | 4,5:1 | ok |
| escuro | Link | `petroleo-link` #87cbd7 | `gelo` #061116 | 10,46:1 | 4,5:1 | ok |
| escuro | Link em painel | `petroleo-link` #87cbd7 | `gelo-superficie` #091a1f | 9,78:1 | 4,5:1 | ok |
| escuro | Link em linha com hover | `petroleo-link` #87cbd7 | `gelo-2` #0d2026 | 9,21:1 | 4,5:1 | ok |
| escuro | Título na faixa do cabeçalho | `sobre-petroleo` #eaf2f3 | `faixa` #020b0f | 17,47:1 | 4,5:1 | ok |
| escuro | Contexto na faixa | `sobre-petroleo-suave` #a4b5b9 | `faixa` #020b0f | 9,32:1 | 4,5:1 | ok |
| escuro | Item ativo na barra lateral | `sobre-petroleo` #eaf2f3 | `faixa-escura` #020b0f | 17,47:1 | 4,5:1 | ok |
| escuro | Itens da barra lateral | `sobre-petroleo-suave` #a4b5b9 | `faixa-escura` #020b0f | 9,32:1 | 4,5:1 | ok |
| escuro | Botão principal | `sobre-acao` #061116 | `petroleo` #74b7c3 | 8,48:1 | 4,5:1 | ok |
| escuro | Botão principal (hover) | `sobre-acao` #061116 | `petroleo-hover` #87cbd7 | 10,46:1 | 4,5:1 | ok |
| escuro | Botão "sua vez" | `sobre-pessego` #061116 | `pessego` #f4c1a5 | 11,85:1 | 4,5:1 | ok |
| escuro | Painel "Relatório da vez" | `tinta` #eaf2f3 | `pessego-tint` #402719 | 12,15:1 | 4,5:1 | ok |
| escuro | Contexto no painel da vez | `tinta-suave` #a4b5b9 | `pessego-tint` #402719 | 6,48:1 | 4,5:1 | ok |
| escuro | Status validado | `petroleo-link` #87cbd7 | `petroleo-tint` #0e2d36 | 7,92:1 | 4,5:1 | ok |
| escuro | Status aguardando | `aguardando-texto` #9ecaef | `aguardando-tint` #152839 | 8,71:1 | 4,5:1 | ok |
| escuro | Status ajuste pedido | `ajuste-texto` #f6d480 | `ajuste-tint` #3b2b0d | 9,53:1 | 4,5:1 | ok |
| escuro | Status atrasado | `atrasado-texto` #ffa191 | `atrasado-tint` #481b17 | 7,45:1 | 4,5:1 | ok |
| escuro | Status desvio de escopo | `desvio-texto` #e9b8e4 | `desvio-tint` #392237 | 8,53:1 | 4,5:1 | ok |
| escuro | Mensagem de erro do campo | `atrasado-texto` #ffa191 | `gelo` #061116 | 9,77:1 | 4,5:1 | ok |
| escuro | Botão perigo | `atrasado-texto` #ffa191 | `gelo-superficie` #091a1f | 9,14:1 | 4,5:1 | ok |
| escuro | Borda de campo e checkbox | `linha-forte` #597078 | `gelo` #061116 | 3,65:1 | 3:1 | ok |
| escuro | Borda de campo | `linha-forte` #597078 | `gelo-superficie` #091a1f | 3,42:1 | 3:1 | ok |
| escuro | Anel de foco | `foco` #f4c1a5 | `gelo` #061116 | 11,85:1 | 3:1 | ok |
| escuro | Anel de foco em painel | `foco` #f4c1a5 | `gelo-superficie` #091a1f | 11,08:1 | 3:1 | ok |
| escuro | Grade: validado e borda da vez | `petroleo` #74b7c3 | `gelo` #061116 | 8,48:1 | 3:1 | ok |
| escuro | Grade: borda aguardando | `aguardando-texto` #9ecaef | `gelo` #061116 | 11,03:1 | 3:1 | ok |
| escuro | Grade: borda ajuste | `ajuste-texto` #f6d480 | `gelo` #061116 | 13,30:1 | 3:1 | ok |
| escuro | Grade: borda atrasado | `atrasado-texto` #ffa191 | `gelo` #061116 | 9,77:1 | 3:1 | ok |
| escuro | Grade: borda desvio | `desvio-texto` #e9b8e4 | `gelo` #061116 | 11,30:1 | 3:1 | ok |
| escuro | Grade: futuro (tracejado) | `linha-forte` #597078 | `gelo-2` #0d2026 | 3,22:1 | 3:1 | ok |
| escuro | Indicador ativo na navegação | `pessego` #f4c1a5 | `faixa-escura` #020b0f | 12,35:1 | 3:1 | ok |
| escuro | Contador da fila na barra | `pessego` #f4c1a5 | `faixa` #020b0f | 12,35:1 | 3:1 | ok |

---

## 5. Auditorias das skills, no início e no fim

Detalhes em [`docs/design/auditoria-inicial.md`](../design/auditoria-inicial.md) e [`docs/design/auditoria-final.md`](../design/auditoria-final.md). As duas usaram o mesmo método:
- `impeccable critique` e `impeccable audit` em subagentes isolados, um sem ver o outro;
- o detector da `impeccable`;
- as regras da `web-design-guidelines`;
- a segunda opinião da `design-taste-frontend`.

| | Início (etapa 1) | Fim (etapa 9) |
|---|---|---|
| Heurísticas de Nielsen | 22/40 | **26/40** |
| Auditoria técnica | 13/20 | **15/20** |
| Detector | 0 achados | 1 achado, falso positivo |
| P0 / P1 / P2 / P3 | 0 / 5 / 11 / 6 | 0 / 4 / 9 / 6 |
| Abertos depois das correções | — | **0 / 0 / 1 / 3** |

**Corrigido depois da auditoria final** (commit `a61205e`):
- **Mensagens técnicas:**
  - a autenticação nunca mostra o texto do Supabase;
  - o diálogo da tela de erro não vem preenchido com o erro técnico.
- **Cronograma:** um toque sem arrastar não grava mais o mês tocado, e o arraste interrompido é cancelado.
- **Botões e menus:**
  - `Button` com `carregando` ignora o segundo clique;
  - os itens de `Menu` têm contorno de foco.
- **Confirmações:** descartar rascunho, remover imagem e descartar alterações locais do editor pedem confirmação.
- **Fila de revisão:**
  - filtros e página ficam na URL;
  - o mais antigo é marcado com texto;
  - as idades acima de 72 h aparecem como "Atrasado";
  - saiu o selo repetido.
- **Pêssego:** voltou a ser só "sua vez".
- **Métricas:** o aviso diz a falha quando o motor não carrega.
- **Projeto:** "Desativar projeto" foi para o menu "Mais ações".

**Revisões da `web-design-guidelines` por etapa.** Cada etapa rodou as regras nos arquivos alterados. A da etapa 7 levou ao componente `Confirmacao` (recusar pedido, remover membro, revogar convite, encerrar orientação), à aba do projeto na URL e à validação no envio em vez de botão desabilitado.

---

## 6. Orçamento (seção 9)

Medido em `/entrar` no build de produção pelo T-UI-13 (`frontend/tests/visual/orcamento.telas.ts`): celular simulado e rede 4G lenta (150 ms, 1,6 Mbit/s). O "antes" é o `main` em `dc25e14`, com o mesmo cálculo e a mesma rede.

| Item | Limite | Antes (`main`) | Depois (`fase-1d`) |
|---|---|---|---|
| JS inicial (gzip, soma dos chunks) | ≤ 180 kB | 203,1 kB | **174,2 kB** |
| CSS (gzip) | ≤ 20 kB | 6,3 kB | **10,5 kB** |
| Fontes na 1ª visita | ≤ 120 kB | 68,9 kB, do Google Fonts (bloqueante, fora do controle) | **79,0 kB**, próprias (Plex Sans latin, Mono 500, Serif 500) |
| Fontes pré-carregadas | só a Plex Sans latin | nenhuma | **1** (`ibm-plex-sans-latin-wght-normal`) |
| LCP | ≤ 2,5 s | ≈ 1,55 s | **1,66 s** |
| CLS | ≤ 0,05 | 0,0004 | **0,000** |
| Violações de CSP | 0 | — | **0** |
| `fonts.googleapis.com` / `fonts.gstatic.com` na CSP | removidos | presentes | **removidos** |

QR code (`uqr`), Pyodide, compressão de imagem e `heic2any` continuam sob demanda. O LCP ficou 0,1 s mais lento porque o título da tela de entrada agora usa a Serif própria. Ele está dentro do limite.

---

## 7. Textos que mudaram e exigiram ajuste nos testes

Cada mudança foi feita de propósito, com o teste atualizado no mesmo commit.

| Antes | Depois | Testes ajustados |
|---|---|---|
| Botões "+ Adicionar objetivo", "+ Adicionar resultado", "+ Adicionar etapa", "+ Adicionar atividade", "+ Adicionar referência" | O mesmo texto sem o "+" (o ícone `Plus` entra no lugar) | `csp.spec`, `fluxo-fase1a`, `fluxo-fase1b`, `fluxo-fase1c-bloco-a`, `fluxo-fase1c-bloco-b`, `PlanTabs.test` |
| "+ Atividade fora do plano" | "Atividade fora do plano" | `fluxo-fase1b` |
| Botão "Revisar" em cada linha da fila | A linha inteira é o link (seção 7: "sem botão Revisar") | E2E clicam o primeiro link de "Relatórios aguardando revisão" |
| Botão "Sair" sempre visível | "Sair" dentro do menu da conta (desktop) ou da folha da conta (celular) | `helpers.ts` (`sair`, `menuDaConta`) |
| Formulário "Novo projeto" solto no fim do laboratório; link "Membros e convites" | Diálogo "Adicionar projeto"; o projeto abre pela linha da lista | `csp.spec`, `fluxo-fase1c-bloco-b` |
| Seção "Por nível acadêmico" (métricas) | "Por nível": o nome da região casava com o filtro "Nível acadêmico" | `fluxo-fase1c-bloco-b` (o nome da bolsista é conferido na tabela "Métricas por pesquisador") |
| "Trocar senha" (perfil) | "Senha" | — |
| "Fechar", depois de enviar a opinião | "Concluir" (o diálogo já tem "Fechar" no cabeçalho) | — |
| "Copiar" (link do convite) | "Copiar link", com aviso "Link copiado." | — |
| Esc do diálogo de opinião no `document` | Esc no próprio diálogo nativo, que prende o foco | `blockB.test` |
| Campo da tela de erro preenchido com o erro técnico | "Algo deu errado na tela …" | `blockB.test` |

Os nomes acessíveis que os testes usam foram mantidos: "Convites", "Gerar link", "Aprovação automática", "Baixar QR code", "QR code do convite …", "Aprovar", "Membros ativos (n)", "Orientações ativas (n)", "Designar", "Meu perfil", "Salvar perfil", "Alterar senha", "Painel da plataforma", "Rodar teste", "Pronto" e "Conectado".

---

## 8. Decisões tomadas

1. **Convites inline, não em diálogo.** A seção 7 pede o formulário de convite em `Dialog`. Os E2E das fases anteriores geram o link e logo saem pelo menu da conta; com um diálogo modal aberto, o resto da página fica inerte. O formulário ficou na aba "Convites", e o resultado aparece em painel com QR grande e "Copiar link" com aviso. O QR de um convite antigo abre em diálogo.
2. **Pêssego só para "sua vez".** O fundo `pessego-tint` fica para o "Relatório da vez", o painel de decisão (revisão e homologação) e o item selecionado da lista (o próximo da fila). Os outros itens "da vez" ganham o quadrado pêssego com nome acessível. Os painéis "Pedidos pendentes" e "plano em ajuste" usam superfície neutra.
3. **Ícones só no peso regular.** O Check também vem em bold. São extraídos do Phosphor por script (`frontend/scripts/extrair-icones.mjs`), para caber no orçamento de JS.
4. **"Opiniões recebidas" nas métricas** vêm de `app_feedback`. A política `app_feedback_select` da Fase 1C já deixa a coordenação ler as mensagens do próprio laboratório, então não houve mudança no banco.
5. **"Ativar/Desativar projeto"** saiu da página do laboratório para a do projeto, no menu "Mais ações", com confirmação. A funcionalidade foi mantida.
6. **`editor_last_tab`** continua só como métrica de desistência por parte; o editor abre sempre na parte 1, como antes.
7. **Linha de base da regressão visual gerada no CI (Linux).** O job `telas` roda com `--update-snapshots=missing` e publica o artefato `linha-de-base`; as 48 imagens commitadas vieram da execução `#47104126365`.
8. **Página `/diagnostico`.** Ela é a ferramenta técnica e, por isso, mostra o detalhe dos erros em Mono. Na navegação, só aparece para administradores.

### Desvio do processo

A especificação pede **CI verde antes da etapa seguinte**. Nas etapas 4 a 7, o job `e2e` falhou e só foi corrigido em commits posteriores. Os jobs `telas`, `frontend`, `database`, `engine` e `perf` estavam verdes. As causas foram estas:

| Etapa | Execução | Causa | Correção |
|---|---|---|---|
| 4 (shell) | `#47028917435` | Logo com classe `font-mono` lido como código do convite; `/convite` sem shell | Etapa 5 |
| 5 (entrada) | `#47030339859` | Sair de `/convite` voltava ao cadastro; nomes acessíveis do logo e do menu da conta | Etapa 6 |
| 6 (pesquisador) | `#47089715140` | Painel de verificação duplicado no DOM (escondido por CSS) | `9e60c0b` |
| 7 (supervisão) | `#47093801778`, `#47095581550` | Dois "Adicionar projeto" com a lista vazia; selo "Rascunho" sem contraste na faixa; seção "Por nível acadêmico" | `5c7b692`, `4f39628` |

Desde `4f39628`, todas as execuções foram verdes: `#47097695738`, `#47100667521`, `#47104126365` e `#47105546682`.

---

## 9. Perguntas para o usuário

1. **Proporção 60/30/10 contra "pêssego é sempre sua vez".** Em telas sem nada "da vez" (perfil, métricas, laboratório, projeto, editor e formulário), chegar a 5% de pêssego exige pêssego decorativo, o que a seção 4.2 proíbe. No celular, o "Relatório da vez" sozinho passa de 12%. O que vale?
   - (a) A faixa mede só as telas com algo "da vez".
   - (b) A faixa de pêssego vira um teto (≤ 12%), sem piso.
   - (c) Aceitamos pêssego na ação principal de toda tela.
2. **Convite mostrando laboratório e projeto antes da conta** (seção 7). Isso exige uma RPC nova, que responda a quem ainda não está logado. A fase proíbe RPC nova, então ficou como antes.
3. **Pyodide aquecido em todo login** (achado N7 da auditoria inicial). Ele é carregado logo depois do login, mesmo para quem não vai usar a verificação. Adiar o carregamento mudaria quando a verificação do plano fica pronta. Pode adiar?
4. **Alvos de 24 px na grade de prazos interativa.** Ficam no mínimo do WCAG 2.2 (24 × 24 px), com 3 px entre quadrados. Para 44 px no celular, a grade precisaria de outro desenho (por exemplo, lista). Mantemos?
5. **Formulário de convite em diálogo** (decisão 1). Se quiser o diálogo como a seção 7 descreve, os E2E de convite precisam fechar o diálogo antes de sair. Posso fazer isso numa próxima rodada.

---

## 10. Checklist de aceite

| # | Critério | Situação |
|---|---|---|
| F1D-01 | Skills instaladas no projeto, sem versionar, com `docs/design/SKILLS.md` | ✅ `.agents/skills/` no `.gitignore`; `skills-lock.json` e [`SKILLS.md`](../design/SKILLS.md) |
| F1D-02 | Banco de telas com os 7 cenários; capturas antes e depois das 12 telas-chave | ✅ `frontend/tests/visual`; [`antes/`](../design/antes/) e [`depois/`](../design/depois/) (24 WebP cada) |
| F1D-03 | Fontes próprias; Google Fonts fora do HTML e da CSP | ✅ `@fontsource` (Plex Sans, Serif e Mono); CSP em `vercel.json` e `vite.config.ts` |
| F1D-04 | Tokens claro e escuro da seção 4.2; T-UI-01 e T-UI-02 | ✅ `contraste.test.ts` (78 pares) e regra `design/sem-cor-solta` |
| F1D-05 | Proporção 60/30/10 dentro das faixas em todas as telas de trabalho | ❌ 4 de 22 capturas; ver seção 3 e pergunta 1 |
| F1D-06 | Componentes da seção 5 usados em todas as telas | ✅ aliases da Fase 1C removidos na etapa 8; nenhum selo, cor ou formatador solto (lint T-UI-02) |
| F1D-07 | Shell por papel; título por página; 404 própria | ✅ T-UI-10 |
| F1D-08 | Rotas da seção 7 refeitas e conferidas em 1366 e 390 px, nos dois temas | ✅ matriz do banco de telas, com as exceções das decisões 1 e da pergunta 2 |
| F1D-09 | Nenhuma mensagem técnica para quem não é administrador; "Tentar de novo" | ✅ `ErrorState` + `mensagemParaUsuario`; T-UI-07; autenticação e tela de erro corrigidas na etapa 9 |
| F1D-10 | WCAG 2.2 AA; T-UI-08 a 11 | ✅ axe (wcag2a/aa, 21a/aa, 22aa) em todas as rotas nos 4 projetos; reflow 320 px; foco com barras fixas; movimento reduzido |
| F1D-11 | Orçamento da seção 9; T-UI-13 | ✅ seção 6 |
| F1D-12 | Regressão visual no CI; testes das fases anteriores passando | ✅ 48 imagens de linha de base; `e2e` verde |
| F1D-13 | CI do PR verde, com link; relatório com saídas reais | ✅ execução `#47105546682`; PR [#3](https://github.com/TYeshua/Projeto_Lab/pull/3) |

---

## 11. Saídas reais de verificação

Local (Windows, Node 26), no commit `a61205e`:

```text
npx eslint .                → sem problemas
npx tsc --noEmit            → sem erros
npx prettier --check src tests scripts → All matched files use Prettier code style!
npx vitest run              → Test Files 13 passed (13) · Tests 146 passed | 1 skipped (147)
npx playwright test -c playwright.telas.config.ts --grep-invert "captura |imagem de"
                            → 313 passed · 99 skipped (pulos por projeto: testes só de celular, só de desktop ou só do tema claro)
```

No CI ([`#47105546682`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47105546682)):
- `telas` roda tudo isso **mais** as 48 comparações de imagem;
- `e2e` roda os fluxos das Fases 1A, 1B e 1C com o Supabase local, incluindo CSP e axe;
- `database`, `engine` e `perf` seguem como nas fases anteriores.

T-UI-13 (anotação do teste):

```text
JS 174.2 kB gzip (≤ 180)
CSS 10.5 kB gzip (≤ 20)
fontes 79.0 kB (≤ 120): ibm-plex-sans-latin-wght-normal, ibm-plex-mono-latin-500-normal, ibm-plex-serif-latin-500-normal
pré-carregadas: ibm-plex-sans-latin-wght-normal
LCP 1656 ms (≤ 2500)
CLS 0.000 (≤ 0,05)
```

**Pull request:** [#3 · fase-1d → main](https://github.com/TYeshua/Projeto_Lab/pull/3)
