# Modo teste: como ligar num ambiente

O Modo teste cria um laboratório de teste com duas contas prontas, a **Coordenação de teste** e a **Bolsista de teste**. Ele serve para alguém experimentar o app sem criar contas. Tudo é apagado sozinho no prazo escolhido.

O código está em:
- `supabase/migrations/20261222000001_modo_teste_tipo_de_aviso.sql` e `20261222000002_modo_teste_banco.sql`;
- `supabase/functions/modo-teste`;
- `frontend/src/features/modoTeste`.

O relatório está em `docs/relatorios/MODO-TESTE.md`.

Nenhuma senha nem segredo vai para o repositório. **Você cadastra os dois secrets no painel**, como explicado abaixo.

---

## 1. Banco (uma vez por ambiente)

Aplique as três migrações, nesta ordem e uma por vez:
1. `20261222000001_modo_teste_tipo_de_aviso.sql`;
2. `20261222000002_modo_teste_banco.sql`;
3. `20261223000001_modo_teste_avisos.sql` (aviso de vencimento, `[Teste]` nos convites e Google na limpeza).

Na homologação, as duas primeiras foram aplicadas em 11/12/2026.

## 2. Secrets da função

No painel do Supabase, abra **Edge Functions → Secrets** (ou **Project Settings → Edge Functions → Secrets**) e adicione:

| Nome | Valor |
|---|---|
| `MODO_TESTE_SENHA` | A senha que quem testa vai digitar. Você a escolhe e a digita direto no painel. |
| `MODO_TESTE_SEGREDO_LIMPEZA` | Um texto aleatório e longo, que só o agendamento diário usa. |

Para gerar o segredo da limpeza no Windows, abra o **PowerShell** e rode:

```powershell
-join ((48..57) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
```

Copie o resultado. Ele é usado aqui e no passo 4.

**Opcional:** `MODO_TESTE_DOMINIO` troca o domínio dos e-mails das contas de teste. O padrão é `teste.invalid`. Use este secret só se o Auth recusar esse domínio ao criar as contas.

Sem o `MODO_TESTE_SENHA`, o Modo teste fica **desligado**: o app avisa que ele não está disponível neste ambiente.

## 3. Publicar a função

Rode o workflow **publicar-funcoes** com `ambiente = homologacao` e `confirmacao = PUBLICAR`. Ele já inclui a `modo-teste`.

A função usa `verify_jwt = false` (em `supabase/config.toml`). As rotas do app conferem o login por dentro, e a limpeza confere o segredo.

## 4. Limpeza diária (Vault e pg_cron)

No **SQL Editor**, troque `<ref>` pelo identificador do projeto (a parte antes de `.supabase.co` na URL) e `<segredo>` pelo texto do passo 2. Rode um comando por vez:

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/modo-teste/limpar-vencidos', 'modo_teste_url');
```

```sql
select vault.create_secret('<segredo>', 'modo_teste_segredo');
```

```sql
select cron.schedule('lab-modo-teste-limpeza', '15 9 * * *', $job$
  select net.http_post(
    url := s.url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo-limpeza', s.segredo),
    body := '{}'::jsonb)
  from (select
      (select decrypted_secret from vault.decrypted_secrets where name = 'modo_teste_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'modo_teste_segredo') as segredo) s
  where s.url is not null and s.segredo is not null;
$job$);
```

O horário `15 9 * * *` é 9h15 em UTC, ou seja, 6h15 em Brasília e Belém.

**Para conferir:**

```sql
select jobname, schedule, active from cron.job where jobname = 'lab-modo-teste-limpeza';
```

**Para rodar a limpeza na hora** (teste):

```sql
select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name = 'modo_teste_url'),
  headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo-limpeza',
    (select decrypted_secret from vault.decrypted_secrets where name = 'modo_teste_segredo')),
  body := '{}'::jsonb);
```

Depois de alguns segundos, `select status_code, content from net._http_response order by id desc limit 1;` deve mostrar `200` e `{"apagados": …}`.

## 5. Conferir as integrações

- **E-mail (Brevo, CONEXOES §5):** os avisos das contas de teste vão para o e-mail de quem ligou o teste, com `[Teste · como …]` no assunto.
- **Google (CONEXOES §4.5):** nada de novo no painel. Se alguém conectar o Google numa conta de teste, os eventos serão criados na agenda dessa pessoa. Na limpeza, eles são cancelados lá (pelo `agenda-sync`) e o acesso é revogado.
- **Aviso de vencimento:** a limpeza diária avisa a dona do teste cerca de um dia antes, no app e por e-mail, com o caminho para "Manter por mais 7 dias".

## 6. Teste de fumaça

1. Entre com a sua conta e abra **Meu perfil → Modo teste**.
2. Escolha **7 dias** e toque em **Ligar o modo teste**. Digite a senha. Montar o laboratório leva alguns segundos.
3. No topo, em **Ver como**, escolha **Coordenação de teste**.
   - A faixa diz quando tudo será apagado.
   - A **Fila de revisão** tem um relatório esperando.
4. Valide o relatório. Troque para **Bolsista de teste** e veja a notificação, as tarefas e a conversa. Responda a mensagem.
5. Toque em **Voltar para minha conta**: o app volta sem pedir login.
6. Toque em **Sair do modo teste**, na barra do topo ou em **Meu perfil → Modo teste**. O teste some, e as contas de teste não entram mais. Depois, dá para ligar de novo normalmente.

---

## Texto para quem vai testar

> Olá! Para testar o lab-manager sem precisar criar várias contas:
>
> 1. Crie a sua conta em https://projeto-lab-iota.vercel.app/cadastro (ou entre, se já tiver).
> 2. Vá em **Meu perfil → Modo teste**, escolha por quantos dias quer manter os dados e toque em **Ligar o modo teste**. A senha do Modo teste é: ********** (eu te passo à parte).
> 3. No topo da tela, use o seletor **Ver como** para alternar entre **Coordenação de teste** e **Bolsista de teste**. Para voltar à sua conta, toque em **Voltar para minha conta**.
>
> Tudo funciona de verdade: o que você fizer fica salvo até o prazo, e os e-mails das contas de teste chegam no seu e-mail, com [Teste] no assunto. No fim do prazo, tudo é apagado sozinho. Para encerrar antes, toque em **Sair do modo teste**, no topo: os dados de teste são apagados, e você pode ligar de novo quando quiser. Para recomeçar do zero sem sair, use **Recriar do zero**.
