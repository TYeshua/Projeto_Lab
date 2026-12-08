# Levar a Fase 2A à produção

Roteiro para a pessoa responsável pelo lab-manager. O agente de engenharia **não** tem acesso a segredos e **não** aplica nada em produção: cada passo abaixo é feito por você.

> **Estado em 07/12/2026**
> - Homologação (`qwdbdiokhafrvcwairjc`): todas as migrações da 2A aplicadas, até `20261212000003` (IA-3, execução 47886651310, em 07/12).
> - Produção: nenhuma migração da 2A aplicada.

---

## 1. Antes de tudo: o segredo `PROD_DB_URL`

O workflow `aplicar-migracoes` só aplica em produção com o segredo `PROD_DB_URL`. É a URI do **Session Pooler** do banco de produção.

1. No painel do Supabase de **produção**, abra **Project Settings → Database → Connection string**.
2. Escolha **Session pooler** e copie a URI com a senha do banco.
3. No GitHub, abra **Settings → Secrets and variables → Actions → New repository secret** e cadastre `PROD_DB_URL` com essa URI, ao lado do `HOMOLOG_DB_URL`.
   - **Não** use **Settings → Environments**: os workflows leem só os segredos do repositório, e um segredo de ambiente ficaria invisível para eles.
4. Não cole a URI em nenhum arquivo do repositório.

---

## 2. Conferências antes de aplicar

| # | Conferir | Por quê |
|---|---|---|
| 1 | **Authentication → Multi-Factor → TOTP** ligado em produção ([PILOTO §15.1](PILOTO.md)) | A migração `20261210000001` passa a exigir a segunda etapa da coordenação. Sem TOTP ligado, a coordenação fica travada |
| 2 | A homologação está com **todas** as migrações da lista abaixo e o teste de fumaça passou ([PILOTO §8](PILOTO.md)) | O workflow bloqueia a produção se o mesmo commit não estiver no `deploy_log` da homologação |
| 3 | Uma cópia do banco de produção tirada **no dia** (seção 5) | As migrações não têm volta automática |
| 4 | Aviso aos laboratórios | Os termos sobem para `2027-01` e todos aceitam de novo no próximo acesso. A coordenação cadastra o autenticador. O administrador tem 14 dias de carência |
| 5 | O frontend da `main` em produção (Vercel) vai junto | As telas novas dependem das funções novas do banco |

---

## 3. Migrações, em ordem

Todas vão no mesmo `supabase db push`, na ordem dos nomes. A tabela é para conferência.

| Ordem | Migração | O que faz |
|---|---|---|
| 1 | `20261210000001_phase2a_block_a.sql` | Perfil completo, fotos e currículos, 2FA, termos `2027-01` |
| 2 | `20261210000002_phase2a_block_e.sql` | Bolsas e valores (só a coordenação vê o valor) |
| 3 | `20261210000003_phase2a_block_f.sql` | Saída de membros e banco de egressos |
| 4 | `20261210000004_phase2a_block_b.sql` | Cronograma com hierarquia, datas e dependências (preenche as datas das atividades antigas) |
| 5 | `20261210000005_phase2a_block_d.sql` | Relatório geral |
| 6 | `20261210000006_phase2a_block_c.sql` | Tarefas (bucket `tarefas`) |
| 7 | `20261211000001_agenda_demands_and_shared_plans.sql` | Agenda, demandas, avisos e planos compartilhados (antigo PR #5) |
| 8 | `20261211000002_reconcile_2a_and_agenda.sql` | Reconciliação da 2A com a agenda |
| 9 | `20261211000003_phase2a_block_g2_notifications.sql` | Notificações (geradas todo dia pelo `robo-diario`) |
| 10 | `20261212000001_ia1_calendar_feed.sql` | Agenda assinada (ICS) e tarefas na agenda; depois dela, publique as funções (`docs/CONEXOES.md`) |
| 11 | `20261212000002_ia2_mcp_read.sql` | Conector de assistentes de IA (só leitura). O recurso vem desligado em todos os laboratórios. Antes de publicar a função `mcp`, siga a `docs/CONEXOES.md` §3.1 (chave JWT assimétrica e servidor OAuth) |
| 12 | `20261212000003_ia3_actions.sql` | Ações pelo assistente em dois passos (propor → confirmar) e relatórios. Depois dela, publique as funções de novo |
| 13 | `20261212000004_ia3b_trusted_oauth_consent.sql` | A autorização dada com a verificação em duas etapas vale para a sessão do assistente (coordenação pelo assistente) |
| 14 | `20261213000001_ia4_google_calendar.sql` | Agenda Google conectada, Google Meet e fila de sincronização. Antes de publicar as funções, cadastre os secrets do Google (`docs/CONEXOES.md` §4.2) |
| 15 | `20261213000002_ia4b_meeting_notices.sql` | Aviso no app aos convidados de uma reunião (marcada e cancelada) e selo do envio ao Google Agenda |
| 16 | `20261213000003_ia4c_invite_email.sql` | Convite do projeto por e-mail, pelo Gmail de quem convida. Antes, ative a Gmail API e o escopo `gmail.send` (`docs/CONEXOES.md` §4.3b) |
| 17 | `20261213000004_plano_em_andamento.sql` | Plano já em andamento: dispensar prazos anteriores à adesão e registrar o avanço já feito (conta no progresso, com selo) |
| 18 | `20261213000005_avanco_pelo_bolsista.sql` | O bolsista pede o registro do avanço já feito; a orientação ou a coordenação homologa ou recusa (com aviso no sininho) |

> As etapas seguintes (notificações e assistente de IA) acrescentam migrações a esta lista. O relatório da Fase 2A traz a lista final.

---

## 4. Aplicar

1. **Homologação primeiro.** No GitHub, abra **Actions → aplicar-migracoes → Run workflow** e escolha:
   - branch `main`;
   - ambiente `homologacao`;
   - confirmação `APLICAR`.
2. Confira no log que `supabase migration list` mostra todas as migrações, sem erro.
3. Rode o teste de fumaça da homologação.
4. **Produção.** Repita o mesmo workflow, com o **mesmo commit** da `main`, ambiente `producao` e confirmação `APLICAR`.
5. Publique o frontend da `main` em produção (Vercel).

---

## 5. Cópia de segurança e como voltar atrás

As migrações não têm desfazer automático. A volta é **restaurar a cópia** e **voltar o frontend**.

**Tirar a cópia, no dia, antes de aplicar.** No computador, com a [CLI do Supabase](https://supabase.com/docs/guides/cli) e a mesma URI do `PROD_DB_URL`:

```bash
supabase db dump --db-url "$PROD_DB_URL" -f producao-antes-2a.sql
supabase db dump --db-url "$PROD_DB_URL" --data-only -f producao-antes-2a-dados.sql
```

Guarde os dois arquivos fora do repositório: eles contêm dados pessoais.

**Se algo der errado logo depois de aplicar:**
1. Volte o frontend para o deploy anterior (Vercel → Deployments → o anterior → **Promote to Production**). Os usuários deixam de ver as telas novas.
2. Se o banco precisar voltar, há duas saídas:
   - no plano pago do Supabase, **Database → Backups**, restaure o ponto anterior;
   - no plano gratuito, restaure as cópias num projeto novo e aponte o app para ele.
   Em qualquer caso, combine uma janela com os laboratórios: o que foi escrito depois da aplicação se perde.
3. Abra um issue com o erro do log do workflow, para a correção sair numa **migração nova**. Uma migração já aplicada nunca é editada.

---

## 6. Depois de aplicar

- [ ] Entrar como coordenação: aparece o cadastro do autenticador; concluir e ver o laboratório.
- [ ] Entrar como bolsista: aceitar os termos `2027-01` e ver os planos.
- [ ] Abrir um plano homologado: cronograma (grade e Gantt), relatório geral e tarefas.
- [ ] Agenda: ver os prazos de relatório.
- [ ] `select count(*) from public.deploy_log where environment = 'producao';` aumentou em 1.
- [ ] Anotar a data no [PILOTO](PILOTO.md), para contar os 14 dias de carência do administrador.
