# Auditoria da Fase 2A

Uma seção por bloco, na ordem de execução (A → E → F → G → B → D → C).

---

## Bloco A — Perfil completo e 2FA

**Data:** 05/12/2026 · **Base auditada:** `fase-2a-bloco-a` (a partir da `main` em `5c15182`)

### Veredito

A entrega cumpre a especificação, com uma mudança de desenho (matrícula fora de `profiles`, item A-1 abaixo). Reproduzi aqui:
- **banco:** 12 arquivos e 729 testes no PostgreSQL 17 emulado, 61 deles novos;
- **frontend:** Prettier, ESLint, `tsc`, Vitest (155) e build;
- **banco de telas:** 477 testes sem as imagens, que dependem do Linux do CI.

E2E, imagens e `perf` ficam para o CI.

O ponto mais sensível é a exigência de `aal2` dentro de `is_lab_coordinator`, `is_project_coordinator`, `supervised_plan_ids` e `shares_project_with`. Ela fecha a gestão no banco, não só na tela. O teste `T-DB-2A-A4b..h` confere os dois lados: uma senha vazada (sessão `aal1`) não lê matrícula nem planos do laboratório e não gera convite.

### Achados durante o bloco (já corrigidos)

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| A-1 | **Alta** (de desenho) | A especificação pede `matricula` em `profiles`. Mas a linha de `profiles` é legível por quem compartilha projeto (`profiles_select` → `shares_project_with`), e RLS é por linha, não por coluna: a matrícula vazaria para os colegas | Tabela 1:1 `profile_private`, com RLS própria: o dono e a coordenação/vice (com `aal2`) de laboratório em que a pessoa tem ou teve vínculo |
| A-2 | **Média** | Com `aal2` exigido para a coordenação, a criação do laboratório com o primeiro projeto em `/comecar` falharia no meio: o laboratório seria criado e o projeto recusado pela RLS | `AntesDeCoordenar`: quem vai criar laboratório (em `/comecar` e em "Criar outro laboratório") ativa a verificação antes de ver o formulário |
| A-3 | Média | A situação de 2FA ficava em cache por 60 s; logo depois de criar o laboratório, a guarda ainda achava que a pessoa não precisava de 2FA, e a tela de gestão aparecia vazia | `useCreateLab` invalida `['duas-etapas']` |
| A-4 | Baixa | O orçamento de 180 kB gzip de `/entrar` estourou em 0,6 kB | `sessaoIncompleta` síncrona, num módulo próprio; foto do avatar fora de `components`; traduções de erro do 2FA no pedaço carregado sob demanda. Hoje: cerca de +220 B em relação à `main`, com 85 B de folga |
| A-5 | Baixa | Na demonstração e no banco de telas, a seção de segurança aparecia como erro (sem resposta de `my_mfa_status`) | Sem resposta e sem erro, vale "2FA desligada e opcional" |
| A-6 | **Alta** (achado pelo E2E do CI) | Depois de confirmar o primeiro código, a situação de 2FA era relida e já mostrava o fator ativo. O componente pai trocava o cadastro pela tela seguinte e **os códigos de recuperação sumiam antes de a pessoa guardá-los**. O mesmo aconteceria ao trocar de janela para salvar os códigos | O pai mantém o cadastro na tela do início até "Concluir" (`onIniciar`), e a releitura só acontece no "Concluir". Teste `T-FE-2A-A4g` |
| A-7 | Baixa | O E2E novo usava `__dirname`, que não existe em módulo ESM | Caminho a partir de `process.cwd()`, como nos outros E2E. O helper também deixou de reenviar o código da mesma janela de 30 s |

### Riscos que ficam

1. **Permissões no `auth` do Supabase real.** A migração cria um gatilho em `auth.mfa_factors` e `use_mfa_recovery_code` apaga linhas dessa tabela, como `postgres`. O repositório já tem gatilho em `auth.users`, e o CI usa a pilha local do Supabase. Se o projeto na nuvem recusar, a falha aparece ao aplicar em homologação, e o gatilho de auditoria vira uma chamada pela RPC.
2. **Lockout.** Quem perde o celular e os códigos depende de atendimento manual (`docs/PILOTO.md`, seção 15.3). Sem SMTP próprio, não há recuperação por e-mail.
3. **`accept_invite` em sessão `aal1`.** A checagem "Você já coordena este projeto" usa `is_project_coordinator`, que agora exige `aal2`. A coordenação poderia, em teoria, aceitar convite do próprio projeto como membro numa sessão só com senha. Não dá poder novo (nenhuma tela de gestão abre sem `aal2`). Fica registrado para o Bloco F, que mexe em `memberships`.
4. **Termos de uso.** O texto mudou (dados opcionais e 2FA), mas a versão continua `2026-12`. Subir a versão obriga todos a aceitar de novo. Decisão humana.

### Arquivos

- `supabase/migrations/20261210000001_phase2a_block_a.sql`
- `supabase/tests/020_phase2a_block_a.test.sql`. Os auxiliares de login dos testes 001–011 e `perf` passaram a montar o JWT com `aal2`, que é como a coordenação entra depois da segunda etapa
- `scripts/pg-emulado/bootstrap.sql`: `auth.jwt()` e `auth.mfa_factors`
- `supabase/config.toml`: `[auth.mfa.totp]` e os buckets `avatares` e `curriculos`
- Frontend:
  - `features/auth`: segunda etapa, cadastro do fator e guardas;
  - `features/profile`: foto, matrícula, currículos e segurança;
  - `lib/curriculos.ts`, `lib/duasEtapas.ts`, `lib/sessaoIncompleta.ts`;
  - termos e privacidade;
  - E2E `fluxo-fase2a-bloco-a.spec.ts` e 2FA nos fluxos que criam laboratório.
