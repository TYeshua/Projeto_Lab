# Auditoria final de design · Fase 1D (etapa 9)

**Data:** 03/12/2026 · **Base:** `fase-1d` em `05ce91e` (antes das correções desta auditoria) · **Evidência:** as 12 telas-chave em [`depois/`](depois/) e a matriz completa do banco de telas (`frontend/tests/visual/saida`, desktop 1366 × 900 e celular 390 × 844, claro e escuro).

## Como foi feita

Mesmo método da [auditoria inicial](auditoria-inicial.md), para a comparação valer:

| Passo | Ferramenta | Como rodou |
|---|---|---|
| Crítica de design (avaliação A) | `impeccable critique` | Subagente isolado, com as capturas e o código; sem ver a avaliação B |
| Detector e auditoria técnica (avaliação B) | `impeccable detect` + `impeccable audit` + regras da `web-design-guidelines` | Subagente isolado, sem ver a avaliação A |
| Segunda opinião | `design-taste-frontend` | Aplicada às capturas por mim, só para "tells" de interface genérica |

O detector rodou em `frontend/src` e `frontend/index.html` e devolveu **1 achado** (`border-accent-on-rounded` em `PlanEditorPage.tsx`), que é **falso positivo**: é o sublinhado da aba ativa num botão sem raio. Achados reais do detector: 0. A sobreposição ao vivo do detector não foi injetada, porque não há backend de verdade no banco de telas; a evidência visual veio das capturas.

## Notas: início e fim

| Avaliação | Início (etapa 1) | Fim (etapa 9) |
|---|---|---|
| Heurísticas de Nielsen (A) | 22/40, aceitável | **26/40** |
| Auditoria técnica (B) | 13/20, aceitável | **15/20, bom** |

### Heurísticas (A)

| # | Heurística | Início | Fim | Problema que sobrou no fim |
|---|---|---|---|---|
| 1 | Visibilidade do status | 3 | 3 | O realce da 1ª linha da fila não dizia o que era (corrigido: "Mais antigo") |
| 2 | Correspondência com o mundo real | 2 | 3 | "Bucket" no admin; nível "Outro" no rodapé da barra |
| 3 | Controle e liberdade | 2 | 3 | "Desativar projeto" no cabeçalho (corrigido: menu "Mais ações") |
| 4 | Consistência | 2 | 2 | Pêssego usado como botão primário fora de "sua vez" (corrigido) |
| 5 | Prevenção de erros | 2 | 3 | Ação destrutiva exposta no cabeçalho (corrigido) |
| 6 | Reconhecimento | 3 | 3 | Quadrado pêssego sem legenda (corrigido: texto e nome acessível) |
| 7 | Flexibilidade e eficiência | 1 | 2 | Sem atalhos de teclado para validar e avançar; sem ação em lote na fila |
| 8 | Estética e minimalismo | 2 | 3 | Selo "Aguardando revisão" repetido em toda a fila (corrigido) |
| 9 | Recuperação de erros | 3 | 2 | Métricas sem o motor: falha em cinza e contagem no aviso amarelo (corrigido) |
| 10 | Ajuda | 2 | 2 | Status explicados só pela legenda da grade |

### Auditoria técnica (B)

| Dimensão | Início | Fim | Achado principal no fim |
|---|---|---|---|
| Acessibilidade | 3 | 3 | Foco quase invisível nos itens do `Menu` (corrigido); erros de autenticação em inglês (corrigido) |
| Desempenho | 3 | 3 | JS inicial perto do teto (174 kB de 180) |
| Temas | 2 | **4** | Tokens rígidos, sem paletas do Tailwind, tema escuro completo |
| Responsivo | 3 | 3 | Toque no cronograma gravava o mês tocado (corrigido) |
| Integridade | 2 | 2 | Mensagens técnicas fora do funil `mensagemParaUsuario` na autenticação e na tela de erro (corrigido); `carregando` não bloqueava o 2º clique (corrigido) |

### Problemas por gravidade

| Gravidade | Início | Fim (A + B, antes das correções) | Ainda abertos depois das correções |
|---|---|---|---|
| P0 | 0 | 0 | 0 |
| P1 | 5 | 4 | 0 |
| P2 | 11 | 9 | 1 |
| P3 | 6 | 6 | 3 |

**O que ficou aberto, e por quê:**
- **P2 · atalhos de teclado na revisão e ação em lote na fila.** É funcionalidade nova; a fase não acrescenta comportamento.
- **P3 · aba salva do editor não é restaurada.** `editor_last_tab` existe para a métrica de desistência por parte (Fase 1C), não para restaurar a aba. Restaurar mudaria o fluxo dos testes E2E.
- **P3 · alvos de 24 px na `GradeDePrazos` interativa.** Ficam no mínimo do WCAG 2.2 (2.5.8, 24 × 24 px), com o quadrado de 14 px dentro. Está em "Perguntas para o usuário".
- **P3 · campos de data em mm/dd/aaaa nas capturas.** Isso vem do idioma do Chromium sem interface no banco de telas. O navegador do usuário mostra o formato do sistema dele.

## Segunda opinião (`design-taste-frontend`)

Os quatro sinais de app gerado da auditoria inicial sumiram:
- a fonte é a IBM Plex própria: Sans para texto, Serif nos títulos e Mono só em dados;
- não há rótulos em maiúsculas espaçadas;
- o raio é pequeno e muda por forma (selo, controle, painel);
- as composições variam: faixa do cabeçalho, grade de prazos, lista de recursos, tabela e painel de decisão.

Sobra um sinal leve: admin e perfil repetem "título + lista" seção após seção. É aceitável em telas de configuração, e a especificação pede essas seções.
