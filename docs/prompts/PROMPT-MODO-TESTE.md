# PROMPT — Modo teste: laboratório de teste com duas contas prontas e limpeza automática

> **Ajustes do responsável (11/12/2026), que valem sobre o texto abaixo:**
> - O Modo teste é de uso pequeno: serve para o orientador testar as funções sem criar várias contas.
> - Entrar no Modo teste pede uma **senha**. Ela fica só no secret `MODO_TESTE_SENHA` da Edge Function, cadastrado no painel do Supabase, e nunca vai para o repositório (que é público). A senha substitui a confirmação de e-mail por código da seção 1.
> - **Não limitar a liberdade de levar as contas de teste para outros laboratórios.** A barreira "contas sintéticas não saem do laboratório de teste" da seção 1 foi retirada. A dispensa da verificação em duas etapas vale para a conta sintética onde ela estiver (o token de assistente de IA segue a regra atual), porque só se chega a ela pela sessão real da dona do teste e pela senha.
> - Sem os limites de convite da seção 1. Fica o prefixo `[Teste]` nos e-mails.
> - Entrega em quatro blocos: T1 (banco), T2 (função `modo-teste`), T3 (tela) e T4 (integrações e documentos), um PR cada.

Você é o agente de engenharia do **lab-manager** (`TYeshua/Projeto_Lab`). Responda e escreva em português do Brasil. Siga as regras de trabalho das fases anteriores: branch e PR próprios, migração nova, RLS, RPC `security definer` com `set search_path = ''`, testes pgTAP, de front e E2E, linha de base visual por tela nova, auditoria curta e relatório em `docs/relatorios/MODO-TESTE.md`. Nada é aplicado na nuvem por você.

Este prompt **substitui** `PROMPT-CONTAS-DE-AVALIACAO.md`. Não crie dispensa de 2FA para contas reais.

## Objetivo

Qualquer pessoa com conta no lab-manager pode ligar o **Modo teste**. O app então cria um **laboratório de teste** com **duas contas sintéticas, mas reais no banco**:

- **Coordenação de teste**, que coordena o laboratório de teste;
- **Bolsista de teste**, com plano homologado nesse laboratório.

A pessoa alterna entre as duas com um botão, sem senha e sem verificação em duas etapas. Tudo funciona de verdade: o que ela grava fica salvo, as duas contas se comunicam (mensagens, demandas, revisão, reuniões), e ela pode **convidar uma conta real** para o laboratório de teste. Tudo é apagado sozinho no prazo que ela escolher.

Diferença para o "Conhecer sem conta", que continua como está: a demonstração roda no navegador e não salva nada. O Modo teste usa o banco, as funções e as integrações reais.

## 1. Quem pode usar e limites contra abuso

- **Quem pode:** precisa estar logado numa conta real. Antes da primeira ativação, a pessoa confirma o próprio e-mail com um código de 6 dígitos enviado pelo app, porque o cadastro hoje não confirma e-mail e o Modo teste envia mensagens. Guarde a confirmação, para não pedir de novo.
- **Quantidade:** um laboratório de teste ativo por pessoa.
- **Convites para fora:** no máximo 5 convites por e-mail por dia e 20 por laboratório de teste. Todo e-mail que sai de um laboratório de teste traz no assunto `[Teste]` e, no corpo, uma linha dizendo que vem de um ambiente de teste do lab-manager, com o nome da pessoa dona do teste.
- **Interruptor geral:** a administração da plataforma liga e desliga o Modo teste para todos (padrão: ligado), e vê quantos laboratórios de teste existem.
- **Contas sintéticas não saem do laboratório de teste.** Elas não entram em laboratório real, não viram administradoras, e não aparecem em busca de pessoas, na IA ou nas métricas fora do próprio laboratório de teste. Uma conta real convidada pode entrar no laboratório de teste como bolsista ou colaboradora, nunca como coordenação.

## 2. Modelo

- Tabela `sandboxes`: `id`, `owner_id` (conta real), `lab_id`, `coord_user_id`, `researcher_user_id`, `created_at`, `expires_at`, `retention_days` (3, 7, 15 ou 30), `status` (`ATIVO`, `APAGANDO`, `APAGADO`). Sem grants. A leitura é pela RPC `my_sandbox()`.
- `laboratories.is_sandbox boolean not null default false`, e `profiles.is_synthetic boolean not null default false`. Laboratório de teste fica fora das métricas do piloto, do painel da plataforma (exceto a contagem), do robô diário e do relatório de uso.
- **Verificação em duas etapas:** `session_aal()` devolve `aal2` para conta com `is_synthetic` cujo único laboratório é o de teste do qual ela faz parte. Para token de assistente de IA, vale a regra atual. Contas reais não mudam. Escreva testes para cada caso, incluindo uma conta sintética que, por algum caminho, tente entrar num laboratório real e seja recusada.
- **E-mails das contas sintéticas:** usam endereços `@teste.invalid`. Todo e-mail destinado a elas é **redirecionado para a pessoa dona do teste**, com o assunto prefixado por `[Teste · como coordenação]` ou `[Teste · como bolsista]`. Pessoas fictícias extras (veja a seção 4) não geram e-mail. Teste isso na `email_outbox`.

## 3. Criar, alternar e sair

- Edge Function `modo-teste` (pode usar o service role; inclua-a na lista permitida do teste de varredura e mantenha a `mcp` sem service role):
  - `POST /criar`: confere a conta real, a confirmação de e-mail, os limites e o interruptor geral. Cria os dois usuários no Auth (e-mail sintético, senha aleatória longa que nunca sai do servidor) e chama uma função SQL interna `_seed_sandbox(p_sandbox)` que preenche os dados. Grava em `audit_log`.
  - `POST /entrar` com `{ persona: 'coordenacao' | 'bolsista' }`: confere que a chamada vem da dona do teste e devolve uma sessão para aquela conta sintética (pelo método de geração de sessão disponível no Supabase Admin na documentação atual; registre qual foi usado).
  - `POST /apagar`: apaga agora (seção 5).
  - `POST /recriar`: apaga e cria de novo do zero.
- **Interface:**
  - Em "Meu perfil", seção **Modo teste**, com uma explicação curta, a escolha do prazo de limpeza (3, 7, 15 ou 30 dias), e os botões **Ligar o modo teste**, **Apagar agora** e **Recriar do zero**.
  - Com o modo ligado, aparece na barra superior o seletor **"Ver como: Eu · Coordenação de teste · Bolsista de teste"**. A sessão real da pessoa fica guardada à parte (uma chave de armazenamento por persona), e voltar para "Eu" não pede login.
  - Enquanto estiver numa persona de teste, mostre uma faixa fixa: "Você está no Modo teste como Coordenação de teste. Os dados serão apagados em DD/MM." A faixa tem o atalho "Voltar para minha conta".
  - O botão "?" do H8 explica o Modo teste.
- **Prazo:** a pessoa pode mudar o prazo depois. Um dia antes de apagar, ela recebe notificação e e-mail com o botão **Manter por mais 7 dias**. O total máximo é de 60 dias desde a criação.

## 4. Dados iniciais (`_seed_sandbox`)

Datas sempre relativas ao dia da criação, com histórico de cerca de 90 dias, para o app parecer em uso:

1. **Laboratório de teste:** "Laboratório de teste de <nome da pessoa>", no fuso da pessoa, com paleta padrão e logo de iniciais.
2. **Dois projetos guarda-chuva.**
3. **Bolsista de teste no Projeto 1:**
   - plano homologado, com as seis partes em texto curto e coerente;
   - Gantt com macro, etapas e uma subetapa;
   - bolsa ativa, com fim em cerca de 5 meses;
   - relatórios semanais: alguns validados (com uma imagem simples gerada, sem pessoas), um com ajuste pedido, um enviado aguardando revisão e o da semana em aberto.
4. **Três pessoas fictícias**, sem login e sem e-mail:
   - um bolsista com atrasos no Projeto 2, para o semáforo mostrar atenção ou crítico;
   - um orientador designado;
   - um colaborador sem plano.
   Mais **uma egressa**.
5. **Um plano em rascunho** feito pela coordenação, ligado a um convite pessoal ainda não usado, para mostrar o fluxo de criar o plano e convidar.
6. **Atividade em andamento:**
   - tarefas no quadro do projeto e do laboratório, uma delas para a Bolsista de teste;
   - duas demandas, uma com prazo nesta semana;
   - uma reunião passada e uma futura entre as duas contas;
   - um aviso;
   - uma conversa com três ou quatro mensagens;
   - notificações não lidas coerentes com tudo isso.
7. O assistente de IA (`allow_external_ai`) fica **ligado** no laboratório de teste.

## 5. Limpeza

- `pg_cron` diário chama a função `modo-teste` (rota interna `POST /limpar-vencidos`, com segredo do Vault), que, para cada laboratório de teste vencido ou pedido para apagar:
  1. revoga e apaga conexões Google e Microsoft das contas sintéticas, e cancela no Google Agenda ou no Outlook os eventos que o modo teste criou lá;
  2. revoga autorizações de assistentes de IA dessas contas;
  3. apaga os arquivos do Storage (evidências, anexos de tarefas e mensagens, logo, banner, fotos), pelo caminho do laboratório e das contas;
  4. remove do laboratório de teste as contas reais convidadas, **sem tocar** em nada delas fora dele, e avisa essas pessoas;
  5. apaga o laboratório (cascata) e os dois usuários do Auth;
  6. marca o `sandboxes.status = 'APAGADO'` e registra no `audit_log` só contagens, sem conteúdo.
- A limpeza é idempotente e retoma de onde parou se falhar no meio.
- Testes: nada sobra nas tabelas, no Storage e no Auth; conta real convidada continua com seus outros vínculos e dados intactos; uma limpeza interrompida e repetida termina limpa.

## 6. Integrações dentro do Modo teste

- **E-mail:** funciona pelo Brevo, com o redirecionamento da seção 2.
- **Google Agenda e Meet:** a pessoa pode conectar a própria conta Google à Coordenação de teste, em "Conexões". Antes de conectar, mostre um aviso: os eventos serão criados na agenda Google dela e cancelados quando o teste for apagado. O convite para a Bolsista de teste vai para o e-mail da dona, pelo redirecionamento.
- **Convite para conta real:** pelo fluxo normal (link, QR, ou e-mail pelo Brevo ou Gmail), com os limites da seção 1.
- **Assistente de IA:** cada persona pode conectar o Claude ou o ChatGPT, como uma conta normal.
- **Feed ICS:** funciona normalmente, e o link é invalidado na limpeza.

## 7. Entrega

- Antes de começar, entregue um plano de uma tela (migrações, função, riscos, como gerar a sessão da persona) e **espere o "pode seguir"**.
- Testes E2E: ligar o Modo teste; como coordenação, validar o relatório pendente; trocar para bolsista e ver a notificação; mandar mensagem de volta; convidar um e-mail real (simulado no teste) e aceitar com outra conta; apagar agora e conferir que tudo sumiu.
- Atualize os manuais dentro do app, `/termos` e `/privacidade` (dados de teste, redirecionamento de e-mail e prazo de apagamento).
- Escreva em `docs/MODO-TESTE.md` o que o responsável precisa fazer na nuvem: aplicar a migração; publicar a função `modo-teste`; criar o segredo do Vault e o agendamento do `pg_cron`; e conferir que Brevo e Google já estão ligados no ambiente.
- Inclua também um texto curto pronto para enviar a quem vai testar: "crie sua conta, vá em Meu perfil → Modo teste, ligue e use o seletor Ver como".
