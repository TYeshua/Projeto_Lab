# Contraste dos tokens (T-UI-01)

Gerado por `CONTRASTE_TABELA=1 npx vitest run src/design/contraste.test.ts`. Texto ≥ 4,5:1; controles, foco e grade ≥ 3:1.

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
