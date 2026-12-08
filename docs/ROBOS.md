# Robôs de teste: QA com jeito de gente + varredura de vulnerabilidades

Workflow: `.github/workflows/robos.yml`. Código: `frontend/tests/robos`, `frontend/scripts/robos` e `frontend/playwright.robos.config.ts`.

## O que roda e onde

As decisões do responsável (08/12/2026) definem onde cada coisa roda:

| Onde | Quando | O que roda |
|---|---|---|
| **CI local** (Supabase local, descartável) | Em cada PR (rodada rápida) | As jornadas `@rapida` no desktop, o teste de autorização pela API e a varredura **passiva** do ZAP sobre o tráfego dos robôs. |
| **CI local** | Toda noite, às 03:17 de Belém, e no botão; num PR, com o rótulo `robos-completo` | Todas as jornadas no desktop e no celular, o **robô curioso**, a varredura **ativa** do ZAP (até 25 min) e o **Nuclei**. |
| **Homologação** (`projeto-lab-iota.vercel.app`) | Toda noite e no botão (nunca em PR) | Só as jornadas `@leve` (leitura) e a varredura **passiva** do ZAP. Nada de ataque. |

**O que nunca roda:**
- nada na produção;
- nada de teste de carga ou negação de serviço, que a Vercel e o Supabase proíbem na infraestrutura deles;
- nada contra domínios de terceiros (Google, Gmail, Claude).

O script do ZAP recusa a varredura ativa fora de `127.0.0.1` ou `localhost`.

## As peças

- **`humano.ts`:** o jeito humano de usar a tela.
  - Pausas de leitura proporcionais ao texto, mouse que anda até o alvo, hesitação antes do clique.
  - Digitação com ritmo e, às vezes, uma letra errada corrigida.
  - Rolagem aos poucos e toque no celular.
  - Tudo sai de uma semente: para repetir uma execução que falhou, use o botão do workflow com a `semente` anotada no relatório.
- **`robo.ts`:** o vigia de cada teste. Reprova o teste se aparecer:
  - erro no console ou erro na página;
  - resposta 5xx do app ou da API;
  - "Não foi possível carregar…" na tela.
- **`jornadas.robo.ts`:** as personas.
  - **Bolsista:** início, notificações, tarefas, plano até o cronograma, agenda e "Dar opinião".
  - **Orientador:** orientandos e a fila de revisão.
  - **Coordenação:** entra com a segunda etapa e passa por laboratório, projetos e agenda.
  - Chegam aos lugares pela navegação da tela, inclusive pela folha "Mais" no celular.
- **`curioso.robo.ts`:** clica ao acaso no que vê, por 45 passos, e no fim roda o axe. Não aperta nada que apague, envie ou decida.
- **`autorizacao.robo.ts`:** pede direto à API, com o token de cada papel, o que a tela nunca mostraria (IDOR). Cobra quatro invariantes:
  1. quem não entrou não lê nada;
  2. um laboratório não enxerga o outro;
  3. dado privado só aparece para o dono;
  4. ninguém se promove nem aprova o próprio plano pela API.

  A lista de tabelas sai das migrações, então tabela nova entra no teste sozinha.
- **OWASP ZAP:** os robôs navegam através dele (`ZAP_PROXY`), e ele aprende o app pelo que eles fazem, com sessão e tudo. A varredura passiva acontece durante a navegação; a ativa (`scripts/robos/zap.mjs ativo`) ataca o que os robôs visitaram.
  - Reprova com alerta de risco **Alto**.
  - Alerta aceito vai em `tests/robos/zap-aceitos.json`, sempre com o motivo.
- **Nuclei:** configuração exposta, falhas conhecidas e logins padrão, só no CI local. Reprova com achado alto ou crítico.

## Onde ver o resultado

- **Resumo da execução** (aba *Summary* do workflow): os alertas do ZAP e os achados do Nuclei.
- **Artefato `robos-local`:**
  - relatório do Playwright, com trace, vídeo e captura das falhas;
  - `zap.html` e `zap.json`;
  - `nuclei.jsonl`.
- **Artefato `robos-homologacao`:** só o `zap.json`, com tipos de alerta e URLs sem query string.
  - Nada de trace, vídeo ou captura, porque eles gravam o que é digitado, inclusive a senha.
  - O repositório é público, então os artefatos também são.

## Passo a passo: contas de robô na homologação

O responsável faz isto uma vez; o agente nunca vê as senhas.

1. **Três e-mails.** Com o Gmail dá para usar apelidos do mesmo endereço, e as confirmações chegam na mesma caixa:
   - `seuemail+robo-bolsista@gmail.com`
   - `seuemail+robo-orientador@gmail.com`
   - `seuemail+robo-coordenador@gmail.com`
2. **Cadastrar as três** em `https://projeto-lab-iota.vercel.app/cadastro`, com senhas fortes e diferentes, e aceitar os termos. Se o Supabase pedir confirmação por e-mail, confirme.
3. **Coordenador de robô:**
   1. Entre com ele e crie o laboratório **"Laboratório dos Robôs"**. O app pede a verificação em duas etapas antes.
   2. Na tela do QR code, copie a **chave** que aparece em "Sem câmera? Digite esta chave". Ela é o segredo `ROBO_COORDENADOR_TOTP`; os espaços não importam.
   3. Adicione a mesma chave no seu aplicativo autenticador, para você também conseguir entrar com essa conta.
   4. Guarde os códigos de recuperação.
4. **No Laboratório dos Robôs:**
   1. Crie um projeto.
   2. Convide o bolsista de robô como pesquisador e o orientador de robô como orientador.
   3. Entre com cada um e aceite o convite.
   4. Com o bolsista, crie um plano curto e envie.
   5. Com o coordenador, homologue o plano.

   Assim as jornadas têm o que abrir. **Não ponha pessoas de verdade nesse laboratório.**
5. **Segredos do repositório.** No GitHub, em *Settings → Secrets and variables → Actions → New repository secret*:

   | Segredo | Valor |
   |---|---|
   | `ROBO_BOLSISTA_EMAIL` / `ROBO_BOLSISTA_SENHA` | conta do bolsista de robô |
   | `ROBO_ORIENTADOR_EMAIL` / `ROBO_ORIENTADOR_SENHA` | conta do orientador de robô |
   | `ROBO_COORDENADOR_EMAIL` / `ROBO_COORDENADOR_SENHA` | conta do coordenador de robô |
   | `ROBO_COORDENADOR_TOTP` | a chave do passo 3 |

6. **Testar:** em *Actions → robos → Run workflow*, na branch `main`. O job `homologacao` roda as jornadas `@leve`.

Enquanto os segredos não existirem, o job da homologação só avisa no resumo e termina sem falhar.

## Rodar na sua máquina

Precisa do Supabase local (Docker). O ZAP é opcional:

```sh
cd frontend
npx playwright test -c playwright.robos.config.ts --project=desktop --grep @rapida
ROBO_SEMENTE=12345 npx playwright test -c playwright.robos.config.ts -g "curioso como bolsista"
```
