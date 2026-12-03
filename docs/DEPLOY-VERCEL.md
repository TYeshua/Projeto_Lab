# Publicar o lab-manager no Vercel

Guia para hospedar o frontend no Vercel. Para o banco (Supabase) e a aplicação das migrações, veja [`docs/PILOTO.md`](PILOTO.md).

## 1. Criar o projeto no Vercel

1. Em **Add New → Project**, importe o repositório `TYeshua/Projeto_Lab`.
2. **Root Directory:** `frontend`.
3. **Deixe ligado** "Include files outside the Root Directory in the Build Step", que já vem ligado por padrão. O build copia o motor Python de `../engine` para `frontend/public/engine` (`npm run sync-engine`, no `prebuild`).
4. O resto vem de [`frontend/vercel.json`](../frontend/vercel.json), sem precisar mexer no painel:

| Item | Valor |
|---|---|
| Framework | Vite |
| Instalação | `npm ci` |
| Build | `npm run build` (inclui o `sync-engine`) |
| Saída | `dist` |
| Cabeçalhos | CSP e os outros cabeçalhos de segurança |
| Rotas | reescrita de todas para o `index.html` (app de página única) |
| Cache | `version.json` e `index.html` sem cache; `assets/` com cache permanente (os nomes têm hash) |

5. **Node.js:** 22, a mesma versão do CI.

## 2. Variáveis de ambiente

Em **Settings → Environment Variables**, para *Production* e *Preview*:

| Variável | Valor |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto Supabase (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | chave `anon` pública do projeto |

Sem essas variáveis, o app abre, mas só a **demonstração** funciona: não dá para criar conta nem entrar.

## 3. Supabase: endereços permitidos

Em **Authentication → URL Configuration** do Supabase:

- **Site URL:** o domínio de produção (por exemplo, `https://lab-manager.vercel.app`);
- **Redirect URLs:** o mesmo domínio com `/**` e, para as prévias, `https://*-<sua-equipe>.vercel.app/**`.

Sem isso, os links de confirmação de e-mail e de recuperação de senha apontam para o endereço errado.

## 4. Como os deploys funcionam

- **`push` no `main`:** gera o deploy de produção.
- **Pull request:** gera um deploy de prévia, com endereço próprio.
- **Versão de cada deploy:** é o commit (`VERCEL_GIT_COMMIT_SHA`), gravado em `/version.json` e dentro do app.
- **Aviso de versão nova:** o app consulta `/version.json` a cada minuto e quando a aba volta ao foco. Quando a versão publicada muda, aparece **"Nova versão do app disponível"** com o botão **Atualizar**. O mesmo aviso aparece se a aba aberta tentar baixar um pedaço do app que o deploy novo removeu.

Para conferir qual versão está no ar, abra `https://<seu-domínio>/version.json`.

## 5. Demonstração e dados reais

- **Demonstração.** Na tela de entrada, a seção **Conhecer sem conta** abre o app num perfil sintético:

  | Perfil | O que mostra |
  |---|---|
  | Bolsista de IC | plano homologado, em dia, relatório da semana em aberto |
  | Mestrando com atrasos | dois relatórios atrasados, um ajuste pedido e um desvio de escopo |
  | Orientadora pós-doc | três orientandos e o próprio plano devolvido para ajustes |
  | Coordenação de laboratório | três projetos, 40 bolsistas, fila de revisão e métricas do piloto |
  | Pessoa em dois laboratórios | pesquisa num laboratório e é vice-coordenador em outro |
  | Administração da plataforma | painel da plataforma, opiniões recebidas e erros de cliente |

  - **Funcionamento:** os dados são as mesmas fixtures do banco de telas (`frontend/tests/visual/fixtures`). Rodam dentro do navegador, sem tocar no Supabase. As gravações respondem "sucesso", mas **nada é salvo**, e recarregar volta ao estado inicial.
  - **Saída:** uma faixa no topo lembra que é demonstração; **Sair da demonstração** volta à tela de entrada.
  - **Datas:** as fixtures foram montadas para 02/12/2026. Contagens como "enviado há X dias" crescem com o tempo, e o resto continua igual.
- **Dados reais.** Em **Criar conta**, com as variáveis do passo 2 configuradas.

## 6. Motor de cálculo (Pyodide)

- **Origem:** o motor que verifica o plano roda em Python no navegador (Pyodide 0.27.5, vindo do jsDelivr, que a CSP já permite).
- **Na tela de entrada:** o carregamento começa assim que a tela abre. O quadro **Motor de cálculo** mostra cada parte chegando: o núcleo do Pyodide, o Python com a biblioteca padrão e cada módulo do motor, conferido por SHA-256.
- **Antes de entrar:** espere o quadro mostrar **"Motor de cálculo pronto"** para a verificação do plano já funcionar ao entrar.
- **Tamanho:** a primeira visita baixa cerca de 10 MB; as próximas usam o cache do navegador.
- **Se falhar** (sem acesso à CDN, por exemplo), dá para entrar mesmo assim; a verificação do plano fica indisponível até o motor carregar.

## 7. Conferir depois do deploy

1. A tela de entrada abre e o quadro do motor chega a "pronto".
2. **Conhecer sem conta → Coordenação de laboratório** mostra a fila de revisão.
3. `/version.json` mostra o commit publicado.
4. Com as variáveis configuradas, criar uma conta e entrar.
