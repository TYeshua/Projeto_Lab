# Auditoria inicial de design · Fase 1D (etapa 1)

**Data:** 02/12/2026 · **Base:** `fase-1d` criada de `main` em `dc25e14` (merge do PR #2) · **Telas:** banco de telas simuladas (`frontend/tests/visual`), 29 rotas × 4 variações (desktop 1366 × 900 e celular 390 × 844, claro e escuro), antes de qualquer mudança visual. As 12 telas-chave em WebP estão em [`antes/`](antes/).

## Como foi feita

| Passo | Ferramenta | Como rodou |
|---|---|---|
| Contexto | `impeccable` (`init`) | `PRODUCT.md` escrito a partir das seções 0, 1, 3 e 4 da especificação, como ela manda. Não houve entrevista: a especificação já responde |
| Crítica de design (avaliação A) | `impeccable critique` | Subagente isolado, com as 24 capturas das telas-chave e o código das páginas |
| Detector e auditoria técnica (avaliação B) | `impeccable detect` + `impeccable audit` + `web-design-guidelines` | Subagente isolado, sem ver a avaliação A |
| Segunda opinião | `design-taste-frontend` (registro de "tells") | Aplicada às capturas por mim, só para padrões genéricos e repetição |

O detector da `impeccable` (v4.7.0) devolveu **0 achados** em `frontend/src` e `frontend/index.html`. Ele só roda regras por expressão regular em `.tsx`; as regras que precisam da página renderizada (contraste, texto pequeno) não rodaram, porque as rotas exigem sessão. Os achados abaixo vêm das leituras de código e das capturas.

A `web-design-guidelines` usou o conjunto de regras empacotado na própria skill (commit `434b7f9` das regras); ela orienta não buscar na rede.

## Notas

### Heurísticas de Nielsen (avaliação A): **22/40, aceitável**

| # | Heurística | Nota | Problema principal |
|---|---|---|---|
| 1 | Visibilidade do status | 3 | "Relatório da vez" é claro; na revisão, a decisão troca de relatório sem confirmação nem posição na fila ("3 de 21") |
| 2 | Correspondência com o mundo real | 2 | Status crus (`VALIDATED`, `NEEDS_ADJUSTMENT`) nas métricas; fuso em formato IANA; datas em ISO, dd/mm e mm/dd |
| 3 | Controle e liberdade | 2 | Validar e sinalizar desvio são definitivos e ficam colados a "Pedir ajuste" |
| 4 | Consistência | 2 | Cabeçalho muda de 1 para 2 linhas conforme a rota; abas em pílula num lugar e sublinhadas em outro |
| 5 | Prevenção de erros | 2 | Três decisões lado a lado sem confirmação; atividade marcada começa em 0% |
| 6 | Reconhecimento | 3 | Bons subtítulos; a revisão não mostra metas do mês ao lado |
| 7 | Flexibilidade e eficiência | 1 | Decisão de revisão no fim da página: cada relatório exige rolagem |
| 8 | Estética e minimalismo | 2 | Tudo é o mesmo cartão branco, com o mesmo peso |
| 9 | Recuperação de erros | 3 | Erros ligados aos campos; mensagens técnicas em vários lugares |
| 10 | Ajuda | 2 | "Desvio de escopo" e "homologar" sem explicação |

### Auditoria técnica (avaliação B): **13/20, aceitável**

| Dimensão | Nota | Achado principal |
|---|---|---|
| Acessibilidade | 3 | Base boa (pular conteúdo, rótulos, foco, 44 px); falta título por rota, setas nas abas, e o indicador de salvamento fala a cada 5 s |
| Desempenho | 3 | Chunk principal leve; Google Fonts bloqueia a renderização; imagens sem dimensões |
| Temas | 2 | 59 `slate-*`, 37 cores cruas (red, emerald, amber, blue), 2 hex; tokens `ok-*` usados sem existir; sem tema escuro |
| Responsivo | 3 | Alvos e quebras corretos; cabeçalho com 9 itens sem colapso no celular |
| Integridade | 2 | Tela de erro presa; 4 formas de formatar data; ~38 mensagens técnicas na tela |

### Problemas por gravidade (avaliações A e B, sem duplicar)

| Gravidade | Quantidade |
|---|---|
| P0 | 0 |
| P1 | 5 |
| P2 | 11 |
| P3 | 6 |

## Conferência com o diagnóstico da seção 1

| # | Diagnóstico do auditor | Confirmado? | Evidência desta auditoria |
|---|---|---|---|
| D1 | Aparência genérica de IA | Sim | Inter + Space Grotesk (`index.html:9`), azul `#1d4ed8` (`index.css:11`), cartões `rounded-2xl` (`ui.tsx:49`), monograma "LM", rótulos em maiúsculas espaçadas ("RELATÓRIO DA VEZ", "O QUE FIZ") |
| D2 | Navegação sem hierarquia | Sim | 7 itens (coordenação) a 9 (admin) iguais; no celular, 3 linhas e ~210 px (`celular-claro/inicio-coordenacao.png`) |
| D3 | Ações principais em excesso | Sim | 21 botões "Revisar" azuis na fila; "Novo plano" e "Escrever relatório" com o mesmo peso na home |
| D4 | Cartão para tudo | Sim | Revisão, editor, laboratório e perfil são pilhas de cartões brancos |
| D5 | Selos sem sistema | Sim | 19 símbolos Unicode como ícone em 10 arquivos (11 lidos pelo leitor de tela); `ok-soft`/`ok-ink` inexistentes deixam "Meta atingida" e "Normal" sem cor |
| D6 | Mensagens técnicas | Sim | ~38 `Alert` com `error.message`; o `ErrorBoundary` mostra o erro JavaScript em inglês; métricas sem motor falam em "fatos brutos retornados pelo banco" |
| D7 | Cinza misturado | Sim | 59 `slate-*` (37 só no diagnóstico) |
| D8 | Dados sem tipografia de dados | Sim | 4 formatadores de data; `tabular-nums` em 0 lugares; `--font-mono` aponta para JetBrains Mono, que não é carregada; "Fuso: America/Belem" |
| D9 | Acessibilidade incompleta | Sim | `document.title` fixo; 0 usos de `prefers-reduced-motion`; 26 spinners e 1 bloco de carregamento; "Diagnóstico" no menu de todos |
| D10 | Fontes de terceiros | Sim | Google Fonts no `index.html` e liberado na CSP do `vercel.json` |

### Achados novos (fora da seção 1)

| # | Gravidade | Achado | Onde | Tratamento na Fase 1D |
|---|---|---|---|---|
| N1 | P1 | A tela de erro nunca se recupera: depois de um erro, navegar mostra a mesma tela | `ErrorBoundary.tsx:29`, `App.tsx:111` | Etapa 3: o limite de erro reinicia na troca de rota, com `ErrorState` e "Tentar de novo" |
| N2 | P1 | Datas de envio exibidas pela data UTC: um envio às 22 h de Belém aparece no dia seguinte | `reportUtils.ts:160` (`formatarDataBr` com `slice(0, 10)`) | Etapa 2: `lib/formatos.ts` formata no fuso do laboratório |
| N3 | P1 | Selos "Meta atingida" e "Normal" sem cor (classes inexistentes) | `AdminPage.tsx:35`, `PilotMetricsPage.tsx:41` | Etapas 3 e 7: `StatusTag`/`MetricTile` |
| N4 | P2 | O indicador "Salvo há 5 s" em `aria-live` é anunciado a cada 5 s | `PlanEditorPage.tsx:310-327` | Etapa 3: `LiveStatus` anuncia só mudança de estado |
| N5 | P2 | Ações destrutivas sem confirmação (revogar convite, encerrar orientação, remover item) | `ProjectPage.tsx:560`, `:727`, `PlanTabs.tsx:78` | Etapas 6 e 7: confirmação em `Dialog` (sem mudar a regra) |
| N6 | P2 | Abas sem setas do teclado | `PlanEditorPage.tsx:225` | Etapa 3: `Tabs` com padrão WAI-ARIA |
| N7 | P2 | Pyodide carregado em todo login, mesmo para quem só escreve relatório | `App.tsx:80-84` | Pergunta para o usuário (muda quando o motor carrega; não é regra de negócio, mas afeta o editor) |
| N8 | P3 | Imagens sem dimensões nem `loading="lazy"`; modais sem `overscroll-behavior` | `ImageGallery.tsx:141`, `ReportForm.tsx:771` | Etapas 6 e 8 |
| N9 | P3 | `vh` em vez de `dvh` em folhas e diálogos | `RequireTermsAcceptance.tsx:38`, `ImageGallery.tsx:175` | Etapa 3 |

## Segunda opinião (`design-taste-frontend`)

Pela lista de "tells" da skill, a interface atual tem quatro sinais de app gerado: a mesma fonte padrão em tudo, rótulos minúsculos em maiúsculas espaçadas acima de títulos, um raio médio (16 px) em todo contêiner e todas as seções com a mesma composição (cartão, título, lista). Ela também concorda com a avaliação A sobre a fila: 21 botões iguais.

Dois pontos da skill **conflitam com a especificação**, e a especificação vence:
- a skill proíbe a fonte mono como "voz técnica" em rótulos. Aqui a Plex Mono fica restrita a **dados** (datas, prazos, códigos, contagens), com algarismos tabulares, que é o que a própria skill aceita ("tabular figures for data"); nada de rótulos em mono;
- a skill proíbe divisórias finas. A especificação pede divisórias de 1 px no lugar de caixas (seção 4.3). Elas ficam, mas só onde agrupam conteúdo, sem grades decorativas.

Os ajustes pedidos pela skill ficam fixados como manda a seção 2: variação de layout **baixa**, movimento **baixo**, densidade **média-alta**.

## O que já funciona e fica

- Alvos de 44 px, foco visível, "Pular para o conteúdo", rótulos ligados aos campos.
- Alternativa por teclado e selects ao arraste do cronograma.
- Status sempre com símbolo e texto.
- Textos de exemplo do domínio ("Rodei 3 simulações com a malha refinada…"), que ensinam o tom do relatório.
- Salvamento automático do plano e rascunho local do relatório.

## Prioridade para as próximas etapas

1. Tokens, fontes próprias e formatador único (etapa 2): D1, D7, D8, D10, N2.
2. Componentes com estados completos (etapa 3): D5, D6, D9, N1, N3, N4, N6.
3. Shell com barra lateral e barras do celular (etapa 4): D2, D9.
4. Fila e revisão como mesa de trabalho, decisão fixa ao lado (etapa 7): D3, heurística 7.
5. Formulário do relatório curto no celular, envio fixo embaixo (etapa 6): jornada do bolsista.
