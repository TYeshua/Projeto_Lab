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
