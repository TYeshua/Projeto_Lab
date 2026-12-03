# Relatório — Fase 1E

**Data:** 03/12/2026 · **Branch:** `fase-1e` · **Especificação:** [`docs/prompts/PROMPT-FASE-1E.md`](../prompts/PROMPT-FASE-1E.md)

**Base:** criei a `fase-1e` a partir da `fase-1d` em `4c0a7a3`, que é o conteúdo do PR #3. O ponto 0.1 da especificação pede o `main` depois do merge do PR #3, mas esse PR ainda está aberto. Quando o #3 entrar, a `fase-1e` fica com o mesmo histórico do `main` e o PR desta fase mostra só os commits da Fase 1E.

**CI do pull request:** [execução `#47216225446`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47216225446), commit `c12eb13`, PR [#4](https://github.com/TYeshua/Projeto_Lab/pull/4). Os seis jobs estão verdes: `engine`, `frontend`, `database`, `perf`, `telas` (com WebKit e as 48 comparações de imagem) e `e2e`.

---

## 1. Resumo

A Fase 1E mudou **só a forma como a interface se adapta** ao aparelho. Não mudou banco, RPC, regra de negócio, tokens de cor nem identidade.

- **Classes de tamanho** (compacta, média, expandida e altura baixa), decididas em JavaScript só por `useClasseDeTela`. O resto é CSS:
  - ponto de quebra `md` em 600 px;
  - variantes `baixa:`, `toque:` e `teclado:`;
  - container queries.
- **Shell por classe:**
  - expandida: a barra lateral da Fase 1D;
  - média e altura baixa: **trilho lateral** de 80 px (72 px na altura baixa), mais a área segura;
  - compacta: as barras de celular, agora com 48 px em cima e 56 px embaixo.
- **Áreas seguras nos quatro lados** pelas variáveis `--sa-*`. Nenhum arquivo usa mais `env(safe-area-inset-*)` direto.
- **Teclado virtual:** a barra inferior some e as barras de ação deixam de ser fixas.
- **Troca de orientação:** não perde texto, foco, aba nem diálogo aberto.
- **Telas da seção 6:**
  - cabeçalho compacto e "Mais ações";
  - diálogo e folha por classe;
  - linhas, tabelas e filtros por espaço;
  - grade de prazos no toque;
  - formulário do relatório na paisagem;
  - revisão com folha lateral no tablet;
  - galeria em tela cheia;
  - entrada na paisagem e no tablet.
- **O formulário do relatório mostra o primeiro campo sem rolar em 874 × 402**, e também em 874 × 340, com as barras do Safari.

---

## 2. Antes e depois

Capturas do banco de telas em WebKit (o motor do Safari), tema claro. No iPhone, a área segura simulada aparece em preto: a ilha dinâmica e o indicador da tela inicial. As imagens estão em [`docs/design/antes-1e/`](../design/antes-1e/) e [`docs/design/depois-1e/`](../design/depois-1e/).

### iPhone 16 Pro em pé (402 × 874)

| Tela | Antes | Depois |
|---|---|---|
| Entrar | <img src="../design/antes-1e/entrar-iphone-retrato.webp" width="160" alt="Entrar antes"> | <img src="../design/depois-1e/entrar-iphone-retrato.webp" width="160" alt="Entrar depois"> |
| Início do pesquisador | <img src="../design/antes-1e/inicio-pesquisador-iphone-retrato.webp" width="160" alt="Início do pesquisador antes"> | <img src="../design/depois-1e/inicio-pesquisador-iphone-retrato.webp" width="160" alt="Início do pesquisador depois"> |
| Início da coordenação | <img src="../design/antes-1e/inicio-coordenacao-iphone-retrato.webp" width="160" alt="Início da coordenação antes"> | <img src="../design/depois-1e/inicio-coordenacao-iphone-retrato.webp" width="160" alt="Início da coordenação depois"> |
| Formulário do relatório | <img src="../design/antes-1e/formulario-relatorio-iphone-retrato.webp" width="160" alt="Formulário do relatório antes"> | <img src="../design/depois-1e/formulario-relatorio-iphone-retrato.webp" width="160" alt="Formulário do relatório depois"> |
| Fila de revisão | <img src="../design/antes-1e/fila-iphone-retrato.webp" width="160" alt="Fila de revisão antes"> | <img src="../design/depois-1e/fila-iphone-retrato.webp" width="160" alt="Fila de revisão depois"> |
| Revisão de relatório | <img src="../design/antes-1e/revisao-iphone-retrato.webp" width="160" alt="Revisão de relatório antes"> | <img src="../design/depois-1e/revisao-iphone-retrato.webp" width="160" alt="Revisão de relatório depois"> |
| Editor do plano | <img src="../design/antes-1e/editor-plano-iphone-retrato.webp" width="160" alt="Editor do plano antes"> | <img src="../design/depois-1e/editor-plano-iphone-retrato.webp" width="160" alt="Editor do plano depois"> |
| Laboratório | <img src="../design/antes-1e/laboratorio-iphone-retrato.webp" width="160" alt="Laboratório antes"> | <img src="../design/depois-1e/laboratorio-iphone-retrato.webp" width="160" alt="Laboratório depois"> |
| Projeto | <img src="../design/antes-1e/projeto-iphone-retrato.webp" width="160" alt="Projeto antes"> | <img src="../design/depois-1e/projeto-iphone-retrato.webp" width="160" alt="Projeto depois"> |
| Métricas do piloto | <img src="../design/antes-1e/metricas-iphone-retrato.webp" width="160" alt="Métricas do piloto antes"> | <img src="../design/depois-1e/metricas-iphone-retrato.webp" width="160" alt="Métricas do piloto depois"> |
| Painel da plataforma | <img src="../design/antes-1e/admin-iphone-retrato.webp" width="160" alt="Painel da plataforma antes"> | <img src="../design/depois-1e/admin-iphone-retrato.webp" width="160" alt="Painel da plataforma depois"> |
| Meu perfil | <img src="../design/antes-1e/perfil-iphone-retrato.webp" width="160" alt="Meu perfil antes"> | <img src="../design/depois-1e/perfil-iphone-retrato.webp" width="160" alt="Meu perfil depois"> |

### iPhone 16 Pro deitado (874 × 402)

| Tela | Antes | Depois |
|---|---|---|
| Entrar | <img src="../design/antes-1e/entrar-iphone-paisagem.webp" width="340" alt="Entrar antes"> | <img src="../design/depois-1e/entrar-iphone-paisagem.webp" width="340" alt="Entrar depois"> |
| Início do pesquisador | <img src="../design/antes-1e/inicio-pesquisador-iphone-paisagem.webp" width="340" alt="Início do pesquisador antes"> | <img src="../design/depois-1e/inicio-pesquisador-iphone-paisagem.webp" width="340" alt="Início do pesquisador depois"> |
| Início da coordenação | <img src="../design/antes-1e/inicio-coordenacao-iphone-paisagem.webp" width="340" alt="Início da coordenação antes"> | <img src="../design/depois-1e/inicio-coordenacao-iphone-paisagem.webp" width="340" alt="Início da coordenação depois"> |
| Formulário do relatório | <img src="../design/antes-1e/formulario-relatorio-iphone-paisagem.webp" width="340" alt="Formulário do relatório antes"> | <img src="../design/depois-1e/formulario-relatorio-iphone-paisagem.webp" width="340" alt="Formulário do relatório depois"> |
| Fila de revisão | <img src="../design/antes-1e/fila-iphone-paisagem.webp" width="340" alt="Fila de revisão antes"> | <img src="../design/depois-1e/fila-iphone-paisagem.webp" width="340" alt="Fila de revisão depois"> |
| Revisão de relatório | <img src="../design/antes-1e/revisao-iphone-paisagem.webp" width="340" alt="Revisão de relatório antes"> | <img src="../design/depois-1e/revisao-iphone-paisagem.webp" width="340" alt="Revisão de relatório depois"> |
| Editor do plano | <img src="../design/antes-1e/editor-plano-iphone-paisagem.webp" width="340" alt="Editor do plano antes"> | <img src="../design/depois-1e/editor-plano-iphone-paisagem.webp" width="340" alt="Editor do plano depois"> |
| Laboratório | <img src="../design/antes-1e/laboratorio-iphone-paisagem.webp" width="340" alt="Laboratório antes"> | <img src="../design/depois-1e/laboratorio-iphone-paisagem.webp" width="340" alt="Laboratório depois"> |
| Projeto | <img src="../design/antes-1e/projeto-iphone-paisagem.webp" width="340" alt="Projeto antes"> | <img src="../design/depois-1e/projeto-iphone-paisagem.webp" width="340" alt="Projeto depois"> |
| Métricas do piloto | <img src="../design/antes-1e/metricas-iphone-paisagem.webp" width="340" alt="Métricas do piloto antes"> | <img src="../design/depois-1e/metricas-iphone-paisagem.webp" width="340" alt="Métricas do piloto depois"> |
| Painel da plataforma | <img src="../design/antes-1e/admin-iphone-paisagem.webp" width="340" alt="Painel da plataforma antes"> | <img src="../design/depois-1e/admin-iphone-paisagem.webp" width="340" alt="Painel da plataforma depois"> |
| Meu perfil | <img src="../design/antes-1e/perfil-iphone-paisagem.webp" width="340" alt="Meu perfil antes"> | <img src="../design/depois-1e/perfil-iphone-paisagem.webp" width="340" alt="Meu perfil depois"> |

### iPad 11" em pé (820 × 1180)

| Tela | Antes | Depois |
|---|---|---|
| Entrar | <img src="../design/antes-1e/entrar-ipad-retrato.webp" width="200" alt="Entrar antes"> | <img src="../design/depois-1e/entrar-ipad-retrato.webp" width="200" alt="Entrar depois"> |
| Início do pesquisador | <img src="../design/antes-1e/inicio-pesquisador-ipad-retrato.webp" width="200" alt="Início do pesquisador antes"> | <img src="../design/depois-1e/inicio-pesquisador-ipad-retrato.webp" width="200" alt="Início do pesquisador depois"> |
| Início da coordenação | <img src="../design/antes-1e/inicio-coordenacao-ipad-retrato.webp" width="200" alt="Início da coordenação antes"> | <img src="../design/depois-1e/inicio-coordenacao-ipad-retrato.webp" width="200" alt="Início da coordenação depois"> |
| Formulário do relatório | <img src="../design/antes-1e/formulario-relatorio-ipad-retrato.webp" width="200" alt="Formulário do relatório antes"> | <img src="../design/depois-1e/formulario-relatorio-ipad-retrato.webp" width="200" alt="Formulário do relatório depois"> |
| Fila de revisão | <img src="../design/antes-1e/fila-ipad-retrato.webp" width="200" alt="Fila de revisão antes"> | <img src="../design/depois-1e/fila-ipad-retrato.webp" width="200" alt="Fila de revisão depois"> |
| Revisão de relatório | <img src="../design/antes-1e/revisao-ipad-retrato.webp" width="200" alt="Revisão de relatório antes"> | <img src="../design/depois-1e/revisao-ipad-retrato.webp" width="200" alt="Revisão de relatório depois"> |
| Editor do plano | <img src="../design/antes-1e/editor-plano-ipad-retrato.webp" width="200" alt="Editor do plano antes"> | <img src="../design/depois-1e/editor-plano-ipad-retrato.webp" width="200" alt="Editor do plano depois"> |
| Laboratório | <img src="../design/antes-1e/laboratorio-ipad-retrato.webp" width="200" alt="Laboratório antes"> | <img src="../design/depois-1e/laboratorio-ipad-retrato.webp" width="200" alt="Laboratório depois"> |
| Projeto | <img src="../design/antes-1e/projeto-ipad-retrato.webp" width="200" alt="Projeto antes"> | <img src="../design/depois-1e/projeto-ipad-retrato.webp" width="200" alt="Projeto depois"> |
| Métricas do piloto | <img src="../design/antes-1e/metricas-ipad-retrato.webp" width="200" alt="Métricas do piloto antes"> | <img src="../design/depois-1e/metricas-ipad-retrato.webp" width="200" alt="Métricas do piloto depois"> |
| Painel da plataforma | <img src="../design/antes-1e/admin-ipad-retrato.webp" width="200" alt="Painel da plataforma antes"> | <img src="../design/depois-1e/admin-ipad-retrato.webp" width="200" alt="Painel da plataforma depois"> |
| Meu perfil | <img src="../design/antes-1e/perfil-ipad-retrato.webp" width="200" alt="Meu perfil antes"> | <img src="../design/depois-1e/perfil-ipad-retrato.webp" width="200" alt="Meu perfil depois"> |

### iPad 11" deitado (1180 × 820)

| Tela | Antes | Depois |
|---|---|---|
| Entrar | <img src="../design/antes-1e/entrar-ipad-paisagem.webp" width="340" alt="Entrar antes"> | <img src="../design/depois-1e/entrar-ipad-paisagem.webp" width="340" alt="Entrar depois"> |
| Início do pesquisador | <img src="../design/antes-1e/inicio-pesquisador-ipad-paisagem.webp" width="340" alt="Início do pesquisador antes"> | <img src="../design/depois-1e/inicio-pesquisador-ipad-paisagem.webp" width="340" alt="Início do pesquisador depois"> |
| Início da coordenação | <img src="../design/antes-1e/inicio-coordenacao-ipad-paisagem.webp" width="340" alt="Início da coordenação antes"> | <img src="../design/depois-1e/inicio-coordenacao-ipad-paisagem.webp" width="340" alt="Início da coordenação depois"> |
| Formulário do relatório | <img src="../design/antes-1e/formulario-relatorio-ipad-paisagem.webp" width="340" alt="Formulário do relatório antes"> | <img src="../design/depois-1e/formulario-relatorio-ipad-paisagem.webp" width="340" alt="Formulário do relatório depois"> |
| Fila de revisão | <img src="../design/antes-1e/fila-ipad-paisagem.webp" width="340" alt="Fila de revisão antes"> | <img src="../design/depois-1e/fila-ipad-paisagem.webp" width="340" alt="Fila de revisão depois"> |
| Revisão de relatório | <img src="../design/antes-1e/revisao-ipad-paisagem.webp" width="340" alt="Revisão de relatório antes"> | <img src="../design/depois-1e/revisao-ipad-paisagem.webp" width="340" alt="Revisão de relatório depois"> |
| Editor do plano | <img src="../design/antes-1e/editor-plano-ipad-paisagem.webp" width="340" alt="Editor do plano antes"> | <img src="../design/depois-1e/editor-plano-ipad-paisagem.webp" width="340" alt="Editor do plano depois"> |
| Laboratório | <img src="../design/antes-1e/laboratorio-ipad-paisagem.webp" width="340" alt="Laboratório antes"> | <img src="../design/depois-1e/laboratorio-ipad-paisagem.webp" width="340" alt="Laboratório depois"> |
| Projeto | <img src="../design/antes-1e/projeto-ipad-paisagem.webp" width="340" alt="Projeto antes"> | <img src="../design/depois-1e/projeto-ipad-paisagem.webp" width="340" alt="Projeto depois"> |
| Métricas do piloto | <img src="../design/antes-1e/metricas-ipad-paisagem.webp" width="340" alt="Métricas do piloto antes"> | <img src="../design/depois-1e/metricas-ipad-paisagem.webp" width="340" alt="Métricas do piloto depois"> |
| Painel da plataforma | <img src="../design/antes-1e/admin-ipad-paisagem.webp" width="340" alt="Painel da plataforma antes"> | <img src="../design/depois-1e/admin-ipad-paisagem.webp" width="340" alt="Painel da plataforma depois"> |
| Meu perfil | <img src="../design/antes-1e/perfil-ipad-paisagem.webp" width="340" alt="Meu perfil antes"> | <img src="../design/depois-1e/perfil-ipad-paisagem.webp" width="340" alt="Meu perfil depois"> |


---

## 3. Área útil (T-RESP-02)

Fração da altura que sobra para o conteúdo, no topo da página, descontadas as barras fixas de cima e de baixo (as laterais não contam).

| Tela | iPhone em pé (≥ 70%) | iPhone deitado (≥ 60%) | iPad em pé (≥ 80%) | iPad deitado (≥ 80%) |
|---|---:|---:|---:|---:|
| entrar | 100,0% | 95,0% | 100,0% | 100,0% |
| inicio-pesquisador | 77,0% | 95,0% | 100,0% | 100,0% |
| inicio-coordenacao | 77,0% | 95,0% | 100,0% | 100,0% |
| formulario-relatorio | 70,1% | 80,6% | 94,1% | 91,5% |
| editor-plano | 77,0% | 95,0% | 100,0% | 100,0% |
| fila | 77,0% | 95,0% | 100,0% | 100,0% |
| revisao | 70,1% | 80,8% | 94,9% | 100,0% |
| laboratorio | 77,0% | 95,0% | 100,0% | 100,0% |
| projeto | 77,0% | 95,0% | 100,0% | 100,0% |
| metricas | 77,0% | 95,0% | 100,0% | 100,0% |
| admin | 77,0% | 95,0% | 100,0% | 100,0% |
| perfil | 77,0% | 95,0% | 100,0% | 100,0% |

As telas com barra de ação (formulário e revisão) eram as mais apertadas no iPhone em pé. Ficavam com 67,4% e chegaram a 70,1% depois que as barras da compacta ficaram mais enxutas (seção 6).

---

## 4. Testes

| ID | Resultado |
|---|---|
| T-RESP-01 · sem rolagem horizontal | ✅ 12 telas × 4 aparelhos |
| T-RESP-02 · área útil | ✅ tabela da seção 3 |
| T-RESP-03 · áreas seguras | ✅ retrato e os dois lados da paisagem, no iPhone |
| T-RESP-04 · shell por classe | ✅ a navegação certa em cada aparelho e todos os destinos da barra lateral da Fase 1D alcançáveis (pela navegação ou pela folha "Mais") |
| Testes da Fase 1D | ✅ local, nos 4 projetos antigos: axe, reflow, foco, movimento, shell, orçamento e proporção (303 + 58 após as correções); 146 testes unitários |

**Achados dos testes que viraram correção:**
- o conteúdo aparecia sob a faixa do indicador na paisagem; ganhou uma faixa opaca da altura da área segura;
- as métricas tinham 4 px de rolagem horizontal no iPad em pé; a tabela de fatos ganhou colunas de prioridade 3;
- a área útil do formulário ficava abaixo de 70% no iPhone em pé;
- o axe acusou dois problemas na grade de prazos no toque: os links de prazo tinham nome diferente do texto visível, e a área rolável não recebia foco.

**Proporção 60/30/10 (decisão 2.1).** O T-UI-12 usa agora as duas faixas da decisão 2.1:
- **telas "da vez"** (início do pesquisador e do supervisor, fila e revisão): faixas completas;
- **demais telas:** gelo 55–70%, petróleo 24–40% e pêssego ≤ 12%, sem piso.

As exceções caíram de 18 para 8, cada uma com o motivo escrito no teste (`EXCECOES` em `frontend/tests/visual/regressao.telas.ts`).

| Captura | Motivo |
|---|---|
| revisão, desktop | gelo 54,2%: o painel de decisão "da vez" ocupa a coluna da direita |
| início do pesquisador, celular | pêssego 21%: o painel "Relatório da vez" ocupa boa parte da tela de 390 px |
| início do supervisor, celular | pêssego 14%: a linha do próximo da fila tem 3 linhas |
| início da coordenação, celular | pêssego 12,5%: a mesma linha |
| fila, celular | pêssego 12,4%: a mesma linha |
| revisão, celular | pêssego 1,4%: no celular a decisão fica na folha "Decidir" |
| perfil, celular | gelo 73%: tela de formulário, sem faixa de dados |
| métricas, celular | status 13,5%: o aviso amarelo de "cálculo sem o motor" do banco de telas |

**Linhas de base da Fase 1D.** As 24 imagens do celular de 390 px mudaram de propósito, por causa do cabeçalho compacto, das barras enxutas e da grade no toque. Elas foram apagadas e geradas de novo pelo CI (Linux). As 24 do desktop ficaram como estavam e continuam comparadas, para mostrar que a Fase 1E não mexeu no desktop. As 24 novas vieram do artefato da execução `#47175252015` (commit `fd5ce57`) e foram comparadas na execução do PR.

---

## 5. Conferido a olho

| Item | Como conferi | Resultado |
|---|---|---|
| Teclado virtual (5.4) | No WebKit do iPhone em pé: foco em "O que fiz", digitação e saída do campo | Com o foco no campo, a barra inferior some e a barra de ação fica no fim do conteúdo (`position: static`). Ao sair do campo, as duas voltam |
| Troca de orientação (5.5) | Girar com o texto digitado e o foco no campo: 402 × 874 → 874 × 402 → 402 × 874 | O texto, o foco e a página se mantêm. A classe muda de compacta para baixa e volta. A página não é montada de novo, porque só as barras em volta mudam |
| Toque de 44 px (6.8) | Leitura dos componentes e capturas | Controles com 44 px; as fichas de filtro sobem de 32 para 44 px no toque. A grade de prazos não recebe toque e fica coberta pela lista "Prazos em destaque", com linhas de 56 px |
| iPhone SE 375 × 667 | Capturas do formulário, da fila e do início | Sem rolagem horizontal; o primeiro campo aparece |
| iPhone Pro Max 440 × 956 | Idem | Sem rolagem horizontal |
| Android 412 × 915 e 915 × 412 | Idem | Sem rolagem horizontal; deitado, usa o trilho e o cabeçalho de uma linha |
| iPad mini 744 × 1133 | Idem | Trilho de 80 px; a fila em linhas de duas colunas |
| iPad Pro 13" 1032 × 1376 | Idem | Barra lateral (classe expandida) |
| iPhone deitado com as barras do Safari, 874 × 340 | Formulário do relatório | O primeiro campo e "Enviar relatório" aparecem sem rolar |

O teclado de verdade (o `visualViewport` encolhendo) só aparece num aparelho físico. O hook trata o evento, mas isso não foi testado num iPhone real.

---

## 6. Textos que mudaram

**Nenhum teste E2E precisou mudar.** Os nomes acessíveis foram mantidos. O que muda no celular em pé:
- as ações secundárias do cabeçalho ("Todos os prazos", "Ver plano", "Pré-visualizar", "Métricas do piloto", "Mais ações do projeto") ficam atrás do botão **"Mais ações"**;
- a ação principal ("Enviar para homologação", "Editar plano", "Revisar relatório") continua visível.

No trilho, "Dar opinião" fica na folha "Mais" quando o celular está deitado.

---

## 7. Decisões

1. **"Mais ações" é uma folha, não um menu.** As ações do cabeçalho são botões e links quaisquer: um deles abre diálogo, outro é um menu. A folha mostra todos como estão. As cores "sobre a faixa" viram as do botão secundário (`.acoes-na-folha`).
2. **Nova prop `acaoPrincipal` no `PageHeader`.** Ela separa a ação que fica sempre visível das secundárias, que vão para "Mais ações" no celular.
3. **No trilho, "Mais" abre a mesma folha do celular**, com o laboratório em foco quando há mais de um. A conta abre a folha da conta, como no celular, e não o menu suspenso, que não caberia na altura de um celular deitado.
4. **"Laboratório" e "Orientandos" quebram em duas linhas no trilho**, com hífen marcado, em vez de aparecerem cortados.
5. **Faixa opaca sobre a área segura de baixo** fora da compacta. O conteúdo rola por trás dela, como sob as barras do sistema; sem área segura, ela tem 0 px.
6. **A simulação de área segura usa margem igual dos dois lados na paisagem**, como o iOS informa. A ilha aparece só do lado escolhido. O topo de 62 px no retrato é o do app instalado (`standalone`); no Safari comum o navegador cuida dele.

---

## 8. Perguntas para o usuário

1. **Painel "Relatório da vez" no celular.** Sozinho, ele passa de 12% de pêssego na tela de 390 px (21%). Para entrar na faixa, só o cabeçalho do painel teria o fundo pêssego, e o corpo ficaria em superfície neutra. Faço isso?
2. **Revisão no celular** (pêssego 1,4%). A decisão fica na folha "Decidir", por desenho da Fase 1D. A tela pode ficar fora da faixa completa, como as outras telas sem "vez" visível?
3. **Teste num iPhone real.** O teclado virtual e o Safari com as barras recolhidas só se conferem de verdade num aparelho físico. Dá para alguém do piloto abrir o formulário do relatório num iPhone?

---

### Infraestrutura do CI

Duas execuções do PR estouraram o tempo no passo que instala o WebKit. O espelho `apt` do runner entregou os pacotes a poucos kB/s; na execução do push, o mesmo passo levou poucos minutos. O passo agora faz até 3 tentativas de 10 minutos, cada uma aproveitando o que a anterior baixou. Uma imagem Docker do Playwright resolveria de outro jeito, mas trocaria o sistema em que as linhas de base do desktop foram geradas.

## 9. Critérios de aceite

| # | Critério | Situação |
|---|---|---|
| F1E-01 | Classes compacta, média, expandida e altura baixa; `useClasseDeTela` como única fonte em JavaScript | ✅ `frontend/src/components/useClasseDeTela.ts`; `useTelaLarga` removido |
| F1E-02 | Trilho lateral na média e na altura baixa, sem perder destinos | ✅ T-RESP-04 |
| F1E-03 | Áreas seguras nos 4 lados, pelas variáveis `--sa-*` | ✅ T-RESP-03 |
| F1E-04 | Primeiro campo sem rolar em 874 × 402; área útil mínima | ✅ seção 3 |
| F1E-05 | Teclado virtual e troca de orientação sem perda | ✅ conferidos (seção 5) |
| F1E-06 | Telas da seção 6 adaptadas; os 4 testes passando | ✅ |
| F1E-07 | CI do PR verde, com link; testes anteriores passando | ✅ [`#47216225446`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47216225446) |
