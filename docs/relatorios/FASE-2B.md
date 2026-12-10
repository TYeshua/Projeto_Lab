# Relatório da Fase 2B — Poder da coordenação, vários laboratórios, mensagens, e-mail, identidade visual e acesso

Prompt: `docs/prompts/PROMPT-FASE-2B.md`. Ordem dos blocos: H0 → H1 → H2 → H3 → H5 → H4 → H6 → H7 → H8, uma branch e um PR por bloco. Nada foi aplicado em produção nem na homologação.

Os robôs (`robos.yml` e `simulacao.yml`) foram desligados em 09/12/2026 a pedido do responsável: os testes desta fase são manuais. O `robo-diario` (manutenção, avisos e cópias) continua ligado.

---

## H0 — Acesso: 2FA sem repetição e login com Google

**Data:** 09/12/2026 · **Branch:** `fase-2b-h0` · **Migração:** `20261214000001_h0_aparelho_confiavel.sql`

### H0.1 Diagnóstico: por que o código voltava depois de um dia

| Onde | O que foi conferido | Resultado |
|---|---|---|
| Painel (Authentication → Sessions) | "Time-box" e "Inactivity timeout" | **0 (nunca)**, conferido pelo responsável. No plano gratuito nem podem mudar (são do Pro). Não é a causa. |
| `lib/supabase.ts` | Clientes, `storageKey`, `autoRefreshToken` | Um único cliente real, com a chave padrão e `autoRefreshToken: true`. O cliente da demonstração usa outra chave (`CHAVE_SESSAO_DEMO`) e não renova. Nenhum conflito no código. |
| `AuthProvider.tsx` | `signOut()` disparado por erro | Só há saída explícita (menu, termo recusado, "Sair" da verificação). Nenhum `signOut` em erro de rede ou 401. |
| `config.toml` | Token e rotação | `jwt_expiry = 3600`, rotação ligada, reúso tolerado por 10 s. A sessão renovada mantém `aal2`. |
| Celular | iPhone e app instalado | O Safari apaga os dados do site após 7 dias sem uso (ITP). O app instalado tem armazenamento separado do Safari: um link aberto do e-mail ou do WhatsApp cai no Safari, sem a sessão do app, e pede senha e código. |

**Conclusão:** a sessão **termina** (não perde o `aal2`). Pelo código, as causas possíveis são a revogação por reúso do token de renovação (várias abas, app instalado e navegador ao mesmo tempo, fora dos 10 s) e o armazenamento separado ou apagado no celular. A confirmação depende dos registros de Auth da nuvem, que eu não leio. Por isso:

1. **Diagnóstico gravado:** quando o Supabase avisa `SIGNED_OUT` sem a pessoa ter tocado em "Sair", o app anota a hora, se a aba estava visível e se estava online. No login seguinte, isso vai para **Painel da plataforma → Erros de cliente**. Um "Sair" em outra aba não conta (o "Sair" fica anotado por 60 s).
2. **Teste da sessão longa (E2E):** sessão `aal2`, relógio do navegador 3 dias à frente, app reaberto: continua no app, com o token `aal2` (o supabase-js renova o token vencido e o nível é mantido).
3. **Aparelho confiável (H0.2):** resolve o sintoma em qualquer das causas. Mesmo que a sessão termine, o novo login nesse aparelho não pede o código.

A causa não está no painel, então não houve parada.

### H0.2 Aparelho confiável

- Tela de verificação: caixa **"Não pedir o código neste aparelho por 30 dias"**, marcada. Ela fica **antes** do campo do código, porque o campo envia sozinho no sexto número. No modo "código de recuperação" ela não aparece.
- Ao confirmar o código, o app gera 32 bytes aleatórios (base64url), guarda no `localStorage` por pessoa e chama `register_trusted_device(p_secret, p_label)`. O banco guarda só `sha256(user_id:segredo)`, o rótulo ("Chrome no Windows", "App instalado no Android") e as datas.
- Novo login (senha ou Google) nesse aparelho: a sessão nasce `aal1`; o `AuthProvider` chama `trust_session_from_device(p_secret)` e, enquanto o banco confere, a sessão fica "carregando" (sem piscar a tela de verificação). Com `true`, o `session_id` do token fica em `trusted_sessions` e `session_aal()` passa a responder `aal2`. `sessaoIncompleta(sessao, confiaveis)` usa o mesmo estado: só considera confiável a sessão que o banco confirmou.
- Recusa (removido, vencido, 2FA ou senha trocados): o app apaga o segredo local e pede o código.
- **Perfil → Segurança → Aparelhos confiáveis:** lista com "Este aparelho", último uso e validade; **Remover** e **Remover todos**. Remover o aparelho da sessão atual, numa sessão que entrou por ele, recarrega e pede o código na hora.
- **Revogação automática:** remover o último fator (Desativar, Trocar de aplicativo, código de recuperação) e trocar a senha (gatilho em `auth.users.encrypted_password`) apagam todos os aparelhos e as sessões elevadas por eles.
- **O que continua pedindo o código digitado** (token `aal2`, não basta o aparelho): gerar códigos de recuperação (`generate_mfa_recovery_codes` endurecida; a tela pede o código antes), registrar outro aparelho e autorizar um assistente de IA (`ai_register_consent` continua exigindo o token `aal2`; a tela de consentimento manda para a verificação com `state.confirmar`). Desativar e trocar o aplicativo já pediam o código.
- `my_mfa_status()` ganhou `code_verified` e `trusted_device`.
- **IA:** sessões com `client_id` (servidor OAuth) nunca usam aparelho confiável (`session_aal`, `trust_session_from_device` e `register_trusted_device` recusam). A varredura de chaves sensíveis das RPCs `ai_*` (T-AI-C05a) passou a procurar também `trusted`, `device` e `aparelho`.
- **audit_log:** `APARELHO_CONFIAVEL_ADICIONADO`, `SESSAO_CONFIADA_PELO_APARELHO` (uma vez por sessão), `APARELHO_CONFIAVEL_REMOVIDO`, `APARELHOS_CONFIAVEIS_REMOVIDOS` (com o motivo: `PEDIDO_DA_PESSOA`, `MFA_REMOVIDO`, `SENHA_TROCADA`).
- Limite de 20 aparelhos por pessoa (sai o usado há mais tempo); vencidos são limpos a cada registro.

**`session_aal()` (redefinida uma vez, casos listados no teste 039):**
1. token `aal2`;
2. token OAuth vinculado a consentimento dado em `aal2` (IA-3b);
3. sessão direta do app elevada por aparelho confiável dentro do prazo;
4. senão, `aal1`.

### H0.3 Entrar com Google

- Botão **Entrar com Google** abaixo do formulário de `/entrar`, com "ou"; **Criar conta com Google** em `/cadastro`. Marca oficial em SVG estático (`public/marcas/google.svg`), fora do pacote de JS e sem cores soltas nos `.tsx` (T-UI-02).
- O código de OAuth (`entrarComGoogle.ts`) só carrega no clique. Antes de sair para o Google, ele confere em `/auth/v1/settings` se o provedor está ligado; desligado, mostra "A entrada com o Google ainda não está ligada neste servidor" em vez da página de erro do Supabase.
- Escopos: `openid email profile`. Volta para `/entrar`; o convite pendente (guardado no aparelho) continua valendo.
- Erro ou cancelamento na volta: "Entrada com o Google cancelada" ou "Não foi possível entrar com o Google…".
- `handle_new_user` aceita `full_name` ou `name`. Nível acadêmico e termo ficam nulos e são pedidos no primeiro acesso (1C A1 e B4).
- Conta existente com o mesmo e-mail: o Supabase liga sozinho quando o e-mail está confirmado. Com 2FA, o login pelo Google passa pela verificação (ou pelo aparelho confiável), igual à senha.
- A sessão do Google é a mesma do Supabase (renovada até "Sair").

### Migração

1. `20261214000001_h0_aparelho_confiavel.sql`: `trusted_devices`, `trusted_sessions` (sem grants), `_trusted_device_hash`, `session_aal()`, `_revoke_trusted_devices`, `register_trusted_device`, `trust_session_from_device`, `list_my_trusted_devices`, `remove_trusted_device`, `remove_all_trusted_devices`, `audit_mfa_factor_change()` (revoga aparelhos), gatilho de senha em `auth.users`, `generate_mfa_recovery_codes()` (exige o código), `my_mfa_status()` (dois campos novos), `handle_new_user()` (nome do Google).

### Testes

| Suíte | Novos |
|---|---|
| pgTAP `039_h0_aparelho_confiavel` | 48: tabelas fechadas; registro exige `aal2` e sessão direta; só o hash; segredo errado, vencido, de outra pessoa e removido; a sessão confiável passa nas guardas da coordenação; token OAuth com o `session_id` de uma sessão confiável continua `aal1`; recuperação exige o código; remover o 2FA e trocar a senha apagam; "Remover todos"; casos de `session_aal()` com a IA-3b; anon sem acesso; conta nova pelo Google |
| pgTAP `031` | T-AI-C05a procura também `trusted`, `device`, `aparelho` |
| Vitest | 264 no total (era 254 + os da 2A). Novos: T-FE-2B-H0a a H0f (sessão confiável em `sessaoIncompleta`, caixa marcada e antes do campo, `state.confirmar`, segredo base64url por pessoa, rótulo do aparelho) e o consentimento da IA numa sessão do aparelho |
| E2E `fluxo-fase2b-h0` | Código com a caixa marcada → sair → senha sem código → "Este aparelho" na lista → Remover pede o código na hora → relógio 3 dias à frente e recarregar: continua `aal2` |
| E2E (ajuste) | O ajudante `confirmarSegundaEtapa` desmarca a caixa por padrão, para os testes da 2A continuarem pedindo o código |
| Telas | Linhas de base de `/entrar` (4) refeitas pelo CI por causa do botão do Google |

### JS de `/entrar`

175,6 kB antes do bloco → 176,2 kB com o aparelho confiável → **176,5 kB** com o botão do Google (teto 180). CSS 14,9 kB.

### O que ficou de fora

- Microsoft (Azure) no login: não foi pedido nesta fase.
- Linha de base visual da tela de verificação: o banco de telas não tem sessão com fator; a tela foi coberta pelo Vitest e pelo E2E.
- Versão dos termos: o texto de privacidade ganhou o parágrafo do aparelho confiável e do Google, mas a versão (`2027-01`) só sobe no H1, junto com a mudança de regra, para pedir um único aceite novo.

### Para o responsável

**Supabase (homologação):**
1. Autorizar a aplicação da migração `20261214000001` (pedido na mensagem de entrega).
2. Authentication → Sign In / Providers → **Google**: ligar com o Client ID e o Client Secret do cliente da agenda.
3. Authentication → URL Configuration: em Redirect URLs, acrescentar `https://projeto-lab-iota.vercel.app/entrar`.
4. Se a 2FA voltar a ser pedida sem motivo, olhar **Painel da plataforma → Erros de cliente** ("Sessão encerrada sem Sair") e, na mesma hora, **Authentication → Logs**.

**Google Cloud** (mesmo cliente OAuth da agenda): acrescentar `https://qwdbdiokhafrvcwairjc.supabase.co/auth/v1/callback` às URIs de redirecionamento.

Passo a passo completo em `docs/CONEXOES.md` §4.5 e §4.6.
