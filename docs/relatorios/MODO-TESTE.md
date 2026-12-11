# Relatório do Modo teste

Prompt: `docs/prompts/PROMPT-MODO-TESTE.md`. Os ajustes do responsável, de 11/12/2026, estão no topo do prompt:
- o uso é pequeno, só para o orientador testar;
- a entrada pede uma senha, guardada só no secret `MODO_TESTE_SENHA` da função;
- não há barreira para levar as contas de teste a outros laboratórios;
- não há limites de convite.

A entrega tem quatro blocos, cada um com o próprio PR:

| Bloco | Conteúdo |
|---|---|
| T1 | Banco |
| T2 | Função `modo-teste` |
| T3 | Tela |
| T4 | Integrações e documentos |

Nada foi aplicado na nuvem sem autorização.

---

## T1 — Banco

**Data:** 11/12/2026 · **Branch:** `modo-teste-t1`

**Migrações:**
- `20261222000001_modo_teste_tipo_de_aviso.sql`: o tipo de aviso `MODO_TESTE`;
- `20261222000002_modo_teste_banco.sql`.

### O que entrou

- **Tabela `sandboxes`:** guarda a dona, o laboratório, a Coordenação de teste, a Bolsista de teste, as quatro pessoas fictícias, o fuso, o prazo e a situação.
  - Situações: `CRIANDO`, `ATIVO`, `APAGANDO` e `APAGADO`.
  - Cada pessoa tem no máximo um teste por vez, e o prazo nunca passa de 60 dias desde a criação.
  - O app não tem acesso direto à tabela. A leitura é por `my_sandbox()`, que responde à dona e às duas personas e diz quem é quem.
- **Marcações** `laboratories.is_sandbox` e `profiles.is_synthetic`. Só o servidor as muda: um gatilho recusa a mudança vinda do app. Sem isso, alguém poderia se marcar como "sintético" e escapar da verificação em duas etapas.
- **Verificação em duas etapas:**
  - `session_aal()` ganhou o caso 4: uma conta sintética, em sessão direta do app, vale `aal2`;
  - o token de assistente de IA segue a regra de antes;
  - contas reais não mudam;
  - `my_mfa_status()` diz que a segunda etapa não é obrigatória para a conta sintética e informa `synthetic`.
- **Prazo:** `set_sandbox_retention(3, 7, 15 ou 30)` conta a partir da criação. `extend_sandbox()` é o "Manter por mais 7 dias". As duas são só da dona e param em 60 dias.
- **E-mail:**
  - avisos para a Coordenação ou a Bolsista de teste vão para o e-mail da dona, com `[Teste · como coordenação]` ou `[Teste · como bolsista]` no assunto e uma linha dizendo que vêm de um ambiente de teste;
  - pessoas fictícias não geram e-mail;
  - aviso de laboratório de teste para uma conta real convidada leva `[Teste]`;
  - nada sai durante o preenchimento nem durante a limpeza.
- **Painel da plataforma:** `platform_overview()` tira os laboratórios e as contas de teste e mostra só `laboratorios_de_teste`, a contagem de testes ativos. A função antiga virou `_platform_overview_completo()`, sem acesso pelo app.

### Preenchimento (`_sandbox_seed`)

Todas as datas são relativas ao dia da criação, no fuso da dona:

- **Laboratório:** "Laboratório de teste de <nome>", com o assistente de IA ligado, a paleta padrão e o logo de iniciais.
- **Projetos:** dois.
- **Bolsista de teste:** plano homologado nas seis partes, com a versão homologada.
  - Gantt com um macro, três etapas, uma subetapa e um marco.
  - Bolsa ativa até daqui a cerca de 5 meses.
  - Relatórios semanais de cerca de 90 dias: os antigos validados, três deles com imagem; o penúltimo com ajuste pedido; o último aguardando revisão; e o da semana em aberto.
- **Pessoas fictícias:**
  - Rafael Moura, bolsista com relatórios atrasados no Projeto 2;
  - Dra. Luísa Campos, orientadora;
  - Tiago Nunes, colaborador sem plano;
  - Beatriz Lima, egressa.
- **Plano em rascunho** feito pela coordenação, ligado a um convite pessoal ainda não usado.
- **Atividade em andamento:**
  - três tarefas, no quadro do projeto e no do laboratório, uma delas para a Bolsista de teste;
  - duas demandas, uma com prazo em 2 dias;
  - uma reunião passada e uma futura;
  - um aviso;
  - uma conversa de quatro mensagens, com a última ainda não lida;
  - notificações não lidas coerentes com tudo isso.

As imagens de evidência são enviadas ao Storage pela função `modo-teste` (T2). O banco devolve os caminhos.

### Limpeza

- **Passo 1, `_sandbox_purge_list`:** marca o teste como `APAGANDO` e lista o que a função apaga fora do banco:
  - as seis contas no Auth;
  - os arquivos dos buckets de evidências, tarefas, mensagens, laboratórios, fotos e currículos que são do teste.
- **Passo 2, `_sandbox_purge_db`:**
  - apaga em ordem (relatórios, versões homologadas, depois o laboratório em cascata);
  - avisa as pessoas reais que tinham entrado no laboratório de teste, sem tocar em nada delas fora dele;
  - deixa no `audit_log` só as contagens.
- **Retomada:** as duas funções podem ser chamadas de novo e continuam de onde pararam.
- **Versões homologadas:** `plan_versions` continua imutável para todos. A única exceção é a limpeza apagando as versões de um plano de laboratório de teste, e um teste confere que, fora dela, apagar ainda é recusado.
- **Histórico:** o gatilho genérico de auditoria não grava conteúdo enquanto o teste é preenchido ou apagado.

### Decisões

- **Métricas do piloto (`pilot_facts`):** são por laboratório. Os laboratórios reais nunca somam o de teste, e o de teste mostra as próprias métricas, para o orientador ver a tela funcionando.
- **Robô diário:** continua passando pelo laboratório de teste, para as personas receberem os lembretes de prazo como numa conta real.
- **Contas de teste em laboratórios reais:** é possível, por decisão do responsável. A dispensa da segunda etapa vale para a conta sintética onde ela estiver. A Coordenação de teste continua sem poder ser coordenadora de um laboratório real sem que a coordenação real a escolha.

### Testes

pgTAP `048_modo_teste`, com 65 testes:
- criar, inclusive o recusado pelo app, o recusado para conta não real e o de um teste por pessoa;
- tudo o que o preenchimento cria, sem e-mail e sem histórico;
- segunda etapa: persona, token de IA e conta real;
- marcações protegidas;
- `my_mfa_status` e `my_sandbox` por papel;
- conta de teste entrando em laboratório real;
- prazo: valores, "Manter por mais 7 dias" e o teto de 60 dias;
- e-mail redirecionado, pessoa fictícia sem e-mail e `[Teste]` para conta real;
- painel da plataforma;
- limpeza: lista, apagamento, versões homologadas, histórico, aviso a quem é real, vínculos de fora intactos e repetição.

---

## T2 — Função `modo-teste`

**Data:** 11/12/2026 · **Branch:** `modo-teste-t2` · **Sem migração**

### Rotas

Todas são `POST`. A função tem `verify_jwt = false` e valida o JWT do app por dentro.

| Rota | Quem chama | O que faz |
|---|---|---|
| `/criar` | conta real logada, com a **senha** | Cria seis contas sintéticas no Auth e preenche o laboratório de teste (`_sandbox_begin` e `_sandbox_seed`). Envia as imagens de evidência. Se algo falhar no meio, desfaz tudo. |
| `/entrar` `{ persona }` | a dona do teste ou uma das personas, com a **senha** | Devolve a sessão da Coordenação de teste ou da Bolsista de teste. |
| `/apagar` | só a dona | Apaga agora: arquivos em lotes de 100, banco e contas. |
| `/recriar` | só a dona, com a **senha** | Apaga e cria de novo do zero. |
| `/limpar-vencidos` | pg_cron, com o cabeçalho `x-segredo-limpeza` | Apaga os testes vencidos, os pedidos para apagar e os que ficaram pela metade. |

### Senha e segredos

Nenhum dos dois fica no repositório:
- **`MODO_TESTE_SENHA`:** a senha do Modo teste.
  - Sem ela, a função responde que o Modo teste está desligado.
  - A comparação é feita em tempo constante, pelo resumo SHA-256.
  - Uma senha errada espera 1,5 s antes de responder.
- **`MODO_TESTE_SEGREDO_LIMPEZA`:** o segredo da limpeza diária, que também vai para o Vault.

### Sessão da persona (o método usado)

1. `auth.admin.generateLink({ type: 'magiclink', email })` devolve `properties.hashed_token` e não envia e-mail.
2. Num cliente novo, sem memória, `auth.verifyOtp({ token_hash, type: 'email' })` troca o token por uma sessão.
3. A sessão vai só para quem pediu. Cada entrada fica no `audit_log` como `MODO_TESTE_ENTROU`.

Os nomes dos campos foram conferidos nos tipos da `@supabase/auth-js` instalada (`GenerateLinkProperties.hashed_token` e `VerifyTokenHashParams`), porque a página da documentação não detalha o retorno.

### Contas sintéticas

- **E-mail:** `papel.xxxxxx@teste.invalid`. O domínio pode mudar pelo secret `MODO_TESTE_DOMINIO`, caso o Auth recuse o `.invalid`.
- **Senha:** aleatória, com 64 caracteres. Ela não sai do servidor e não aparece na resposta.
- **Contas levadas a laboratórios reais:** se a conta tem dados num laboratório real, o Auth não deixa apagá-la. Ela fica **desativada** (sem conseguir entrar) e o resto do teste é apagado.

### Imagem de evidência

Um gráfico de barras de 480 × 320, sem pessoas, gerado em PNG dentro da própria função, sem biblioteca. O teste confere que o arquivo é um PNG válido, e a verificação com a `zlib` conferiu os CRCs e os dados.

### Testes

Deno (`modo-teste/tratador_test.ts`), 14 testes:
- a senha confere em tempo constante;
- sem o secret, o Modo teste fica desligado;
- senha errada é recusada, com espera;
- sem conta logada, nada é feito;
- criar: seis contas no domínio de teste, com senha longa que não volta na resposta; preenchimento; imagens;
- uma falha no meio desfaz tudo;
- um teste por pessoa;
- entrar como cada persona, inclusive trocando de uma para a outra, sem entrar no teste de outra pessoa e recusando persona inválida;
- apagar em lotes, com a conta que não sai ficando desativada;
- só a dona apaga;
- recriar pede a senha;
- a limpeza diária só roda com o segredo;
- CORS;
- o PNG.

A varredura de segredos do CI passou a aceitar a chave de serviço também na `modo-teste`. A `mcp` continua sem ela.

### Para o responsável (quando formos ligar)

- **Publicar as funções** (workflow `publicar-funcoes`, que já inclui `modo-teste`).
- **Secrets da função:**
  - `MODO_TESTE_SENHA`: a senha, que você mesmo digita no painel;
  - `MODO_TESTE_SEGREDO_LIMPEZA`: um texto aleatório.
- **Vault e pg_cron:** os segredos e o agendamento diário da limpeza. O passo a passo vai em `docs/MODO-TESTE.md`, no T4.

---

## T3 — Tela

**Data:** 11/12/2026 · **Branch:** `modo-teste-t3` · **Sem migração**

### O que entrou

- **Meu perfil → Modo teste:**
  - **Sem teste:** escolha do prazo (3, 7, 15 ou 30 dias) e o botão **Ligar o modo teste**, que pede a senha.
  - **Com teste:**
    - o nome do laboratório e a data em que tudo será apagado;
    - a troca do prazo e **Manter por mais 7 dias**;
    - **Entrar como Coordenação de teste** e **Entrar como Bolsista de teste**;
    - **Recriar do zero**, que pede a senha;
    - **Apagar agora**, com confirmação.
  - **Estando numa persona:** a seção só explica como voltar para a própria conta.
- **Barra do Modo teste**, no topo do conteúdo, fixa ao rolar a página. Ela só aparece para quem tem um teste.
  - Mostra o seletor **Ver como: Eu · Coordenação de teste · Bolsista de teste** e o "?".
  - Numa persona, vira uma faixa: "Você está no Modo teste como Coordenação de teste. Os dados serão apagados em DD/MM.", com **Voltar para minha conta**.
  - Se o teste for apagado ou vencer enquanto se está numa persona, o app volta sozinho para a conta real.
- **"?" do Modo teste:** a chave `modo-teste` e uma seção "Modo teste" nos dois manuais, com os PDFs refeitos.

### Troca de sessão (`features/modoTeste/sessoesDeTeste.ts`)

- **Uma conexão só com o Supabase**, trocando a sessão com `auth.setSession`.
- **Guardado neste aparelho:** a sessão real fica guardada à parte, e cada persona tem a própria chave (`lab-manager:modo-teste:sessao:<quem>`).
- **Voltar para "Eu"** usa a sessão guardada e não pede login.
- **Voltar a uma persona já aberta** também não pede a senha.
- **A senha:** fica só na memória da aba e só é pedida quando a persona não tem sessão guardada ou quando a guardada não vale mais.
- **A cada troca:** o cache de dados da tela é limpo e o app abre o Início.
- **O controle de login não estranha a troca:** `setSession` dispara um evento de entrada, e não de saída, então nem o diagnóstico de "saída inesperada" nem o aparelho confiável são acionados.
- **"Sair" numa persona:** sai da persona, esquece as sessões de teste e então sai da conta real, como sempre.
- **Sessão real que não vale mais** (saiu em outro aparelho, por exemplo): o app pede para entrar de novo.

### O que ficou de fora

**E2E do Modo teste.** O Supabase local do CI não executa as Edge Functions, então o fluxo real só pode ser testado na homologação. O passo a passo vai no `docs/MODO-TESTE.md`, no T4. A troca de sessão está coberta pelo Vitest, com um cliente falso.

### Testes

| Suíte | Novos |
|---|---|
| Vitest (`modoTeste.test.tsx`) | 8 |

Os testes cobrem:
- sem sessão guardada, a senha é pedida e nada troca;
- com a senha, a persona entra e a volta não pede login;
- voltar à persona usa a sessão guardada, sem chamar a função;
- persona para persona usa a senha da aba;
- sessão guardada vencida pede uma nova;
- "Sair" numa persona;
- a barra e a seção sem teste, com teste e numa persona.

### Linhas de base

Nenhuma mudou: nas fixturas do banco de telas não há teste, e a barra não aparece.

---

## T4 — Integrações e documentos

**Data:** 11/12/2026 · **Branch:** `modo-teste-t4` · **Migração:** `20261223000001_modo_teste_avisos.sql`

### O que entrou

- **Aviso de vencimento:**
  - A limpeza diária chama primeiro `_sandboxes_avisar_vencimento()`. Ela avisa a dona de cada teste que vence nas próximas 36 horas, uma vez por prazo. Como a limpeza roda uma vez por dia, o aviso chega cerca de um dia antes.
  - O aviso `MODO_TESTE` sai também por e-mail, na hora (novo padrão desse tipo).
  - Tanto o aviso quanto o e-mail levam a `/perfil#modo-teste`, onde fica o **Manter por mais 7 dias**.
  - Mudar o prazo ou adiar zera o aviso, para que ele volte no novo prazo.
- **`[Teste]` nos convites:**
  - pelo **Gmail**: `prepare_invite_email` devolve `teste_de`, e o texto do convite ganha `[Teste]` no assunto e a linha "Este convite vem de um ambiente de teste do lab-manager, de …";
  - pelo **Brevo**: o convite pessoal do plano é reconhecido pelo código do link e leva o mesmo `[Teste]`.
- **Google na limpeza:**
  - `_sandbox_purge_list` cancela os eventos do teste que estão no Google Agenda, sem avisos nem e-mails;
  - a função chama o `agenda-sync`, que os cancela lá;
  - a função revoga no Google o acesso das contas de teste e apaga essas conexões antes de apagar as contas.
- **Conectar o Google numa conta de teste:** a confirmação avisa que os eventos serão criados na agenda Google de quem testa e cancelados quando o teste for apagado.
- **Termos, privacidade e "O que mudou":**
  - dados de teste guardados só até o prazo, com o histórico ficando só com as contagens;
  - e-mails das contas de teste redirecionados;
  - pessoas fictícias sem e-mail;
  - aviso a quem foi convidado.
- **`docs/MODO-TESTE.md`:** o passo a passo para ligar num ambiente e o texto para quem vai testar.

### O que ficou de fora

- **Cancelar eventos no Outlook:** o app ainda não tem a integração com a Microsoft. A limpeza apaga a conexão Microsoft se houver.
- **Assistentes de IA das contas de teste:** as autorizações OAuth somem quando o Auth apaga as contas. Conta que ficou **desativada**, por ter dados num laboratório real, continua com elas até a pessoa revogar.
- **E2E completo** (ligar, validar, trocar, mensagem, convite e apagar): o Supabase local do CI não executa Edge Functions. O roteiro está no teste de fumaça do `docs/MODO-TESTE.md`.

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `049_modo_teste_avisos` | 14 |
| Deno (`modo-teste`) | 3 (total 17) |
| Deno (convite) | 1 |

- **pgTAP:**
  - o aviso só a um dia do prazo, uma vez, com e-mail na hora e o link para o Modo teste;
  - adiar zera o aviso;
  - `[Teste]` no convite pelo Gmail e pelo Brevo;
  - eventos do Google cancelados sem e-mail;
  - a lista das contas para revogar o Google.
- **Deno:**
  - na limpeza, o Google vem antes de apagar as contas;
  - sem eventos, o `agenda-sync` não é chamado;
  - o aviso vem antes da limpeza diária;
  - o texto do convite de teste.

### Para o responsável

- **Migração:** autorizar a `20261223000001` na homologação.
- **Funções:** publicar de novo, porque a `modo-teste` e a `conexoes-oauth` mudaram.
- **Nada novo no painel:** os secrets e o agendamento são os do `docs/MODO-TESTE.md`.
