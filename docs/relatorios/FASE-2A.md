# Relatório — Fase 2A

**Especificação:** [`docs/prompts/PROMPT-FASE-2A.md`](../prompts/PROMPT-FASE-2A.md) · **Auditoria:** [`docs/auditoria/AUDITORIA-FASE-2A.md`](../auditoria/AUDITORIA-FASE-2A.md)

Ordem de execução: A → E → F → G → B → D → C. Uma branch e um PR por bloco.

## Decisões do usuário (05/12/2026)

| Pergunta | Decisão |
|---|---|
| PR #5 (agenda, avisos e planos compartilhados) ainda aberto | Esperar o merge antes do Bloco G. O G reaproveita `lab_announcements` do #5 em vez de criar `announcements`. O Bloco A começou antes, porque não toca nada do #5 |
| Acúmulo de bolsas | Opção por laboratório, **bloqueado por padrão** (Bloco E) |
| Quem vê os valores das bolsas | Só a coordenação (coordenador e vice, que tem os poderes da coordenação) |
| 2FA do administrador desde o primeiro dia | Obrigatório já para coordenação e vice. O administrador tem **14 dias** de carência, para ninguém ficar trancado antes de guardar os códigos |
| Versão dos termos (06/12/2026) | **Subir para `2027-01`**: todos aceitam de novo no próximo acesso, vendo o que mudou |
| Matrícula de ex-membros (06/12/2026) | **Mantida** para a coordenação, pensando no banco de egressos (Bloco F) |
| Próximo bloco (06/12/2026) | A meu critério: o Bloco E começa numa branch em cima da `fase-2a-bloco-a`, como na Fase 1E |

## Estado de partida reconferido

A tabela da especificação confere com o código, com três correções:
- **O PR #5 se sobrepõe a esta fase.** Ele cria `lab_announcements` (com alvos e leituras), `lab_demands`, `agenda_events`, `work_plan_members` e `schedule_activity_assignees`. Na `main`, "avisos não existem" continua verdadeiro.
- **`notifications` não existe** nem na `main` nem no #5.
- **`memberships` é por projeto, não por laboratório.** O banco de egressos (F) agrega os projetos do laboratório.

As migrações desta fase começam em `20261210…`, para ficar depois da `20261206000001` do #5.

---

## Bloco A — Perfil completo e 2FA

**Data:** 05/12/2026 · **Branch:** `fase-2a-bloco-a` · **Migração:** `20261210000001_phase2a_block_a.sql`

**CI do pull request:** [execução `#47534191823`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47534191823), PR [#7](https://github.com/TYeshua/Projeto_Lab/pull/7). Os seis jobs estão verdes: `engine`, `frontend`, `database`, `perf`, `telas` e `e2e`. O E2E percorre o TOTP de verdade contra o Supabase local.

### O que foi feito

**A1. Matrícula e vínculo institucional**
- Campos "Matrícula" e "Universidade ou órgão" em *Meu perfil → Dados pessoais*, com a nota "Só você e a coordenação do laboratório veem".
- Validação no banco, por gatilho:
  - matrícula de 3 a 30 caracteres, com letras, números, ponto, hífen ou barra, aparada;
  - órgão de 2 a 120 caracteres, aceitando nomes por extenso.
- A coordenação vê a coluna "Matrícula" na aba *Membros* do projeto.
- **Mudança de desenho:** os campos ficam em `profile_private`, não em `profiles`. A linha de `profiles` é legível pelos colegas de projeto, e o Postgres não filtra por coluna (auditoria, A-1).

**A2. Foto de perfil**
- Bucket privado `avatares`: 1 MiB, WebP/JPEG/PNG, caminho `<id>/avatar.webp`.
- A foto vai em WebP de até 512 px, convertida no navegador pela mesma rotina das evidências (HEIC incluído).
- `profiles.avatar_updated_at` só muda pela RPC `set_my_avatar`, que confere se o arquivo existe.
- Leitura: o dono, quem compartilha laboratório ativo e a coordenação (também de ex-membros).
- O avatar mostra a foto por URL assinada de 10 minutos e volta às iniciais se ela não carregar. Aparece no menu da conta e na lista de membros.

**A3. Currículos**
- `profile_curricula`, com até 10 por pessoa.
- Validação por tipo:
  - Lattes em `lattes.cnpq.br`;
  - ORCID com dígito verificador (ISO 7064 11,2), normalizado para `https://orcid.org/…`;
  - demais tipos com `https://`.
- PDF de até 5 MiB no bucket privado `curriculos`, aberto por link de 1 minuto. Um PDF recusado pelo banco é apagado do bucket.
- `profiles.lattes_url` foi migrada para a tabela nova pela função idempotente `_migrar_lattes_para_curriculos` e marcada como **obsoleta** (comentário na coluna). Ela continua no banco até o próximo bloco; a tela não a usa mais.

**A4. Verificação em duas etapas (TOTP do Supabase Auth)**
- *Meu perfil → Verificação em duas etapas*:
  - QR code e chave manual;
  - primeiro código;
  - **10 códigos de recuperação** mostrados uma vez, com opções de copiar e baixar. O banco guarda só o SHA-256 (com o id da pessoa) em `mfa_recovery_codes`, sem acesso pelo cliente.
- **Login:** depois da senha, quem tem fator vai para `/entrar/verificacao`. Lá entra com o código do aplicativo ou, sem o celular, com um código de recuperação. Este vale uma vez, desliga a verificação e leva ao perfil para cadastrar de novo.
- Toda rota protegida trata a sessão `aal1` com fator como incompleta.
- **Obrigatoriedade:**
  - **No banco:** coordenação e vice só exercem a gestão com `aal2`. A exigência está em `is_lab_coordinator`, `is_project_coordinator`, `supervised_plan_ids` e `shares_project_with`. `is_platform_admin` exige `aal2` depois da carência de 14 dias.
  - **Na tela:** a guarda `RequireDuasEtapas` mostra o cadastro no lugar das telas. Na carência, o administrador vê um aviso com a data. Quem vai criar laboratório ativa antes (`AntesDeCoordenar`).
- **Remover ou trocar** o aplicativo pede o código atual ou um código de recuperação.
- **Em `audit_log`:**
  - por gatilho em `auth.mfa_factors`: ativação (`MFA_ATIVADO`) e remoção (`MFA_REMOVIDO`);
  - pelas RPCs: geração de códigos, uso e tentativa recusada.
  - Há limite de 10 tentativas recusadas a cada 15 minutos.
- **`supabase/config.toml`:** `[auth.mfa.totp]` ligado. O passo equivalente no painel está em `docs/PILOTO.md`, seção 15.

**Privacidade:** `PrivacyPage` e `TermsPage` descrevem os dados novos (matrícula, foto, currículos e 2FA), quem vê cada um e a regra da coordenação.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `020_phase2a_block_a` (A1, A2, A3, A4) | ✅ 61/61, no PostgreSQL 17 emulado |
| pgTAP 001–011 | ✅ 668/668. Os auxiliares de login passaram a usar `aal2`, que é como a coordenação entra depois da segunda etapa |
| Vitest | ✅ 155. Novos: matrícula, ORCID, links por tipo, decisão da guarda, sessão incompleta, formato dos códigos e redirecionamento de rota protegida |
| Banco de telas (sem imagens) | ✅ 477: acessibilidade, reflow, responsividade, proporção e orçamento de `/entrar` |
| E2E `fluxo-fase2a-bloco-a` | Roda no CI: perfil completo; login com e sem 2FA; código errado; código de recuperação; coordenação ativando antes de criar o laboratório |
| E2E antigos | Ajustados: a coordenação cadastra o aplicativo depois de criar a conta. O helper `entrar` faz a segunda etapa sozinho (TOTP RFC 6238 com `node:crypto`) |

**Imagens de linha de base.** As 4 imagens do perfil (`perfil-{desktop,celular}-{claro,escuro}.png`) mudaram de propósito: a tela ganhou foto, matrícula, currículos e segurança. Foram geradas de novo pelo CI (Linux) na execução `#47534191823` e trazidas do artefato `linha-de-base`, como na Fase 1E.

**O que o CI pegou e virou correção:**
- os códigos de recuperação sumiam logo depois da confirmação do primeiro código (auditoria, A-6);
- dois controles do formulário de currículo tinham o mesmo nome acessível ("Link").

### O que ficou de fora e por quê

- **Coluna `profiles.lattes_url` não foi removida.** A especificação manda manter até o próximo bloco.
- **Ver currículos e foto de outras pessoas fora da lista de membros.** A ficha do membro e a do egresso chegam no Bloco F, que usa os mesmos dados.
- **Recuperação do segundo fator por e-mail.** Não há SMTP próprio; o atendimento é manual (PILOTO, seção 15.3).

### Migração para aplicar (precisa de aprovação humana)

1. **Antes:** ligar o TOTP no painel do Supabase de homologação e de produção (PILOTO, seção 15.1). Sem isso, a coordenação fica trancada.
2. Aplicar `20261210000001_phase2a_block_a.sql` em **homologação** pelo workflow *Aplicar migrações*, e só depois em produção.
3. Avisar coordenação e vice: no primeiro acesso, o app pede o cadastro do aplicativo (cerca de 2 minutos).

### Decisões humanas

1. **Versão dos termos:** subiu para `2027-01` (`current_terms_version()` na mesma migração, `termsConfig.ts`, fixturas e carga). Quem aceitou `2026-12` vê a tela de aceite com um quadro "O que mudou desde a versão que você aceitou". Teste `T-DB-2A-A5`.
2. **Matrícula de ex-membros:** mantida para a coordenação.
3. **TOTP no Supabase:** já estava ligado nos projetos hospedados (confirmado pelo usuário).

---

## Bloco E — Bolsas

**Data:** 06/12/2026 · **Branch:** `fase-2a-bloco-e` (criada em cima da `fase-2a-bloco-a`, PR #7) · **Migração:** `20261210000002_phase2a_block_e.sql`

**CI do pull request:** [execução `#47657455933`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47657455933), PR [#8](https://github.com/TYeshua/Projeto_Lab/pull/8). Os seis jobs estão verdes. As duas imagens de desktop do laboratório mudaram de propósito (o painel de bolsas aparece na primeira dobra); foram geradas de novo pelo CI e trazidas do artefato `linha-de-base`.

### O que foi feito

**Modalidade da bolsa no plano**
- O campo livre "Tipo de bolsa" virou dois campos:
  - **Modalidade da bolsa**, escolhida numa lista: PIBIC, PIBITI, IC institucional, mestrado, doutorado, pós-doutorado, apoio técnico, produtividade, extensão, outra ou sem bolsa;
  - **Observação sobre a bolsa**, que guarda o texto antigo.
- A modalidade fica na coluna nova `work_plans.grant_modality`. A migração preenche essa coluna a partir do texto antigo (`_modalidade_do_texto`), sem mudar o "atualizado em" dos planos.
- O texto antigo continua em `grant_type` e no retrato das versões. Por isso, nenhum plano homologado ganha uma diferença que o bolsista não fez.

**Bolsas do plano** (`scholarships`)
- Cada bolsa registra:
  - bolsista (a pessoa responsável pelo plano);
  - agência (CNPq, CAPES, FAP, institucional ou outra) e o nome do programa;
  - modalidade, início e fim;
  - situação (ativa, suspensa ou encerrada) e observações.
- **Quem vê a bolsa:** a coordenação e a vice (com `aal2`), o orientador designado do bolsista no projeto e o próprio bolsista. O revisor e os outros pesquisadores não veem.
- **Quem cadastra e edita:** só a coordenação.
- Cadastro e mudanças vão para `audit_log`.

**Valor mensal** (`scholarship_values`)
- O valor fica em centavos, em reais, de R$ 0,01 a R$ 100.000,00.
- **Só a coordenação vê o valor**, por decisão sua de 05/12. Por isso ele fica numa tabela à parte: o RLS do Postgres filtra linhas, não colunas.
- Toda mudança de valor vai para `audit_log`.

**Regras**
- O fim da bolsa precisa ser igual ou posterior ao início.
- O mesmo bolsista nunca tem duas bolsas ativas sobrepostas no mesmo plano.
- **Acúmulo:** no mesmo laboratório, duas bolsas ativas sobrepostas só passam se a opção "Permitir acúmulo de bolsas" estiver ligada. Ela fica desligada por padrão.
- Duas gravações simultâneas para a mesma pessoa esperam uma pela outra (trava por pessoa).

**Telas**
- **No plano**, seção "Bolsa":
  - modalidade, agência, período, meses e meses restantes;
  - para a coordenação, também o valor mensal, o total previsto e os botões de cadastrar e editar.
  - Some para quem não tem bolsa nem papel de coordenação.
- **No laboratório**, painel "Bolsas" (só coordenação e vice):
  - ordem por vencimento, com destaque para as faixas de **90, 60 e 30 dias**;
  - meses restantes, valor mensal e total no período;
  - o interruptor de acúmulo.
  - A RPC `lab_scholarships` calcula tudo no fuso do laboratório.
- **Alerta de vencimento:** a faixa (90/60/30) já sai da RPC. A notificação automática entra no Bloco G, que usa a mesma conta.
- **Demonstração e banco de telas:** a bolsista de IC tem bolsa no plano, e a coordenação vê 6 bolsas, 4 delas nas faixas de alerta.
- **Termos e privacidade:** explicam quem vê a bolsa e o valor. O quadro "O que mudou" da versão `2027-01` também cita as bolsas, já que os Blocos A e E entram juntos nessa versão.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `021_phase2a_block_e` | ✅ 37/37: modalidade, quem cadastra, período, sobreposição, acúmulo, quem vê a bolsa e o valor, meses, total e faixas |
| pgTAP 001–020 | ✅ 733/733 |
| Vitest | ✅ 161. Novos: meses, meses restantes, total, leitura e formatação de reais e faixas de alerta |
| E2E | O fluxo da Fase 1A agora termina com a coordenação cadastrando a bolsa (R$ 700,00 × 12 = R$ 8.400,00) e o bolsista vendo a bolsa sem nenhum valor |

### O que ficou de fora e por quê

- **Opção de mostrar o valor a outras pessoas.** Você decidiu que só a coordenação vê; a opção por laboratório prevista na especificação não foi criada.
- **Notificações de vencimento.** Entram no Bloco G, que espera o merge do PR #5.
- **"Duplicar plano" não copia a modalidade.** A função `duplicate_plan` é antiga e longa. O bolsista escolhe a modalidade de novo no rascunho duplicado.
- **Bolsista diferente do responsável pelo plano.** Hoje a bolsa é sempre da pessoa responsável. Se o PR #5 (planos compartilhados) entrar, essa regra pode precisar aceitar os membros do plano.

### Migração para aplicar (precisa de aprovação humana)

`20261210000002_phase2a_block_e.sql`, depois da do Bloco A, primeiro em homologação.

### Decisões humanas pendentes

Nenhuma nova.

---

## Bloco F — Banco de egressos

**Data:** 06/12/2026 · **Branch:** `fase-2a-bloco-f` (a partir da `main` com os Blocos A e E) · **Migração:** `20261210000003_phase2a_block_f.sql`

**CI do pull request:** [execução `#47674087739`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47674087739), PR [#9](https://github.com/TYeshua/Projeto_Lab/pull/9). Os seis jobs estão verdes. A primeira execução não chegou a começar: a conta tinha esgotado os 2.000 minutos mensais de Actions de repositório privado. O usuário tornou o repositório público, e os minutos passaram a ser ilimitados. As quatro imagens do perfil mudaram de propósito (caixa de consentimento) e foram geradas de novo pelo CI.

### O que foi feito

**Saída registrada**
- O vínculo (`memberships`) ganhou:
  - data de saída (`left_at`);
  - motivo (`left_reason`): conclusão, desligamento, transferência ou outro;
  - observação (`left_notes`, até 500 caracteres);
  - nomes de quem orientava a pessoa no projeto (`left_mentor_names`). As orientações são encerradas na saída, e sem esse registro a ficha perderia essa informação.
- `remove_member` agora **exige data e motivo**. A data não pode ser no futuro nem anterior à entrada, sempre no fuso do laboratório. Continua bloqueando a saída de quem tem plano ativo.
- **Na aba "Membros":**
  - "Remover do projeto" abre o diálogo "Registrar a saída do projeto", com data (hoje por padrão), motivo e observação;
  - se a pessoa tem plano ativo, o fluxo de encerrar o plano e remover reaproveita esses dados;
  - a lista de removidos mostra "Saiu em … · motivo".
- `leave_project` (saída pelo próprio perfil) registra a saída com o motivo "Outro". Quem desiste de um pedido ainda pendente não vira egresso.

**Reativação com histórico**
- `reactivate_member` copia a saída para `membership_history` antes de reativar. O histórico só é visível para a coordenação.
- Uma nova saída não apaga a anterior. A ficha mostra quantas saídas anteriores a pessoa teve.

**Vínculos antigos**
- Quem já estava `REMOVED` e **chegou a ficar ativo** (conferido no `audit_log`) recebeu como data de saída a data de `updated_at`, no fuso do laboratório. O motivo fica "Não informado".
- Pedidos recusados (de pendente direto para `REMOVED`) não viram egressos.
- A função `_preencher_saidas_antigas` é idempotente.

**Tela "Egressos"** (`/lab/:id/egressos`, item "Egressos" na navegação do laboratório, só para coordenação e vice com `aal2`)
- **Lista:** foto, nome, nível, projeto, período, motivo, orientação, último relatório validado e contato.
- **Filtros:** nome, ano de saída, motivo e projeto.
- **Ficha:** período, motivo, observação, orientação, planos no projeto, planos concluídos, relatórios validados, saídas anteriores e os **currículos do Bloco A** (links e PDF). A coordenação continua lendo os currículos de ex-membros.
- **Contato:** o e-mail só aparece se a pessoa marcar **"Manter meu contato no banco de egressos"** em *Meu perfil → Vínculo institucional*. A opção vem desmarcada.
- **Exportar CSV:** só coordenação e vice. A RPC `export_lab_alumni` registra no `audit_log` quem exportou, quando e quantas linhas.
  - O arquivo usa ponto e vírgula e BOM, para abrir certo no Excel em português.
  - Células que começam com `=`, `+`, `-` ou `@` são neutralizadas, para a planilha não executar fórmulas.
  - Exporta o que está filtrado na tela.

**Privacidade:** `PrivacyPage`, `TermsPage` e o quadro "O que mudou" da versão `2027-01` explicam o banco de egressos e o consentimento. Os Blocos A, E e F entram juntos nessa versão.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `022_phase2a_block_f` | ✅ 29/29: data e motivo obrigatórios, datas inválidas, orientadores guardados, histórico na reativação, saída pelo perfil, desistência de pedido pendente, vínculos antigos, egressos, contato só com consentimento, exportação no `audit_log` e isolamento entre laboratórios |
| pgTAP 001–021 | ✅ 770/770. O teste 009 passou a chamar `remove_member` com data e motivo |
| Vitest | ✅ 163. Novos: filtros e CSV, incluindo a proteção contra fórmulas |
| Banco de telas (sem imagens) | ✅ 483, com a tela "Egressos" nova (acessibilidade, reflow, responsividade e proporção). `/entrar` em 179,0 kB |
| E2E | O fluxo 1C-A agora registra a saída do mestrando (com a validação do motivo), confere "Saiu em … · Transferência", abre o banco de egressos e a ficha, e passa o axe |

### O que ficou de fora e por quê

- **"Último relatório validado" é a data, não o relatório.** A ficha não abre o relatório: depois da saída, a pessoa não tem mais plano visível no projeto para a coordenação navegar. Os números (planos concluídos e relatórios validados) estão na ficha.
- **Contato além do e-mail** (telefone, LinkedIn). Não há esses dados no app; o e-mail é o da conta.

### Migração para aplicar (precisa de aprovação humana)

`20261210000003_phase2a_block_f.sql`, depois das dos Blocos A e E, primeiro em homologação.

### Decisões humanas pendentes

Nenhuma nova.

---

## Bloco B — Cronograma com Gantt e hierarquia

**Data:** 06/12/2026 · **Branch:** `fase-2a-bloco-b` (a partir da `main`) · **Migração:** `20261210000004_phase2a_block_b.sql`

**CI do pull request:** [execução `#47687480865`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47687480865), PR [#11](https://github.com/TYeshua/Projeto_Lab/pull/11). Os seis jobs estão verdes. As duas primeiras execuções falharam no E2E e revelaram dois defeitos, corrigidos no mesmo PR:
- o avanço do cronograma usava `DELETE` sem `WHERE` numa tabela temporária, e o Supabase recusa isso pela API (`pg-safeupdate`);
- as datas calculadas a partir dos meses podiam sair da vigência quando ela começa no meio do mês, e o envio era recusado.

O Bloco G (avisos) continua esperando o PR #5. Por isso o B veio antes, como previsto no plano.

### O que foi feito

**Modelo (B1)**
- `schedule_activities` ganhou:
  - `parent_id`, para a hierarquia;
  - `level` (Macro, Etapa, Subetapa, Micro), definido pela **profundidade na hierarquia**: indentar e desindentar muda o nível, com limite de 4 níveis;
  - `start_date` e `end_date`;
  - `percent_complete`;
  - `responsible_id`;
  - `is_milestone` (o marco termina no dia em que começa).
- **Datas são a fonte; meses continuam.** `start_month`/`end_month` são calculados das datas, relativos ao início da vigência, por um gatilho e pela mesma conta no front. Assim o motor, a grade, a aderência e a validação continuam funcionando. Se a vigência muda, os meses acompanham.
- **Atividades antigas** ganharam datas a partir dos meses: do primeiro dia do mês inicial ao último dia do mês final. A função `_datas_das_atividades_antigas` é idempotente e tem teste.
- **Dependências** (`schedule_dependencies`): predecessora e sucessora, tipo FS por padrão, sempre no mesmo plano.
- **Ciclos** na hierarquia e nas dependências são barrados por gatilhos verificados no fim da transação. O editor grava em lote, e estados intermediários de uma indentação não disparam erro falso.
- **Avanço (`percent_complete`)**: o das folhas vem do progresso validado, porque só relatório validado conta. O dos pais é a média das filhas ponderada pela duração. É recalculado quando o cronograma muda e quando um relatório é validado. Fica fora do retrato da versão, para não gerar diferença entre versões.
- **Retrato da versão**: entram a hierarquia, as datas, o marco e as dependências.
- **Validação**, no motor e no SQL com paridade, mensagens em português, bloqueando o envio:
  - pai inexistente;
  - ciclo na hierarquia;
  - nível incompatível com a profundidade;
  - mais de 4 níveis;
  - início antes ou fim depois da vigência;
  - filha fora do período do pai;
  - ciclo nas dependências.
- **Aviso** (só no motor, não bloqueia): sucessora que começa antes do fim da predecessora.
- **Aderência no motor**: numa hierarquia, só as folhas contam. O pai é a soma delas e contá-lo dobraria o planejado.
- **Relatório**: o formulário lista só as folhas. Num cronograma sem hierarquia, nada muda.

**Interface (B2)**
- **Abas "Grade" e "Gantt"** no cronograma, tanto no editor quanto na leitura do plano. A grade continua sendo a visão inicial, então quem já usa não muda de hábito.
- **Gantt, na tela larga**:
  - linha do tempo com zoom por mês ou por semana;
  - barras mais grossas nos níveis mais altos, preenchidas com o avanço validado;
  - marcos em losango, setas de dependência e linha de "hoje";
  - árvore à esquerda, com recolher e expandir.
- **Gantt, edição**:
  - arrastar move a barra, e as bordas mudam o início e o fim;
  - no teclado, com a barra em foco, as setas movem (1 dia no zoom de semana, 1 semana no de mês), Shift+setas mudam o fim e Enter abre o formulário;
  - barra de ferramentas: adicionar, adicionar dentro, editar, colocar dentro da de cima, tirar de dentro, subir, descer e excluir (com confirmação, levando as filhas e as dependências);
  - o formulário edita título, categoria, etapa, datas, marco e "depende de" (só oferece as predecessoras que não fecham ciclo);
  - **o pai cresce sozinho** para cobrir uma filha que passou do período dele;
  - a linha do tempo rola até a barra selecionada.
- **Gantt, no celular**: lista hierárquica recolhível, com datas e avanço. A edição é pela barra de ferramentas e pelo formulário, sem arrastar.
- **Leitura do plano**: a tabela do cronograma segue a ordem da hierarquia, com recuo e nível, e mostra o avanço agregado.
- **Diff de versões e homologação**: a edição segue o fluxo de homologação (só em rascunho ou ajuste) e entra no diff de salvamento (`planDiff.ts`), com as dependências como mais uma lista de filhos. Os prazos dos relatórios continuam vindo da vigência, não do cronograma.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `023_phase2a_block_b` | ✅ 27/27: datas para meses e meses para datas, marco, mudança de vigência, pai de outro plano, ciclos (hierarquia e dependências), dependência entre planos e quem pode criá-la, avanço do pai (25%) a partir de um relatório validado de verdade, retrato e migração das atividades antigas |
| Paridade motor × SQL | ✅ 11 fixturas (4 novas: hierarquia, datas fora da vigência, dependências em ciclo e mais de 4 níveis) |
| pgTAP (todos) | ✅ 15 arquivos |
| Motor | ✅ 63 testes, cobertura de 97% (Python 3.12) |
| Vitest | ✅ 173. Novos: hierarquia (paridade de meses, indentar e desindentar, ajuste dos pais, ciclos e avanço agregado) e Gantt (teclado, colocar dentro, só leitura e marco) |
| Banco de telas (sem imagens) | ✅ 483. `/entrar` em 179,0 kB. O axe passou no Gantt do editor e da leitura, nos temas claro e escuro |
| E2E | O fluxo 1A agora passa pelo Gantt: cadastra um marco pelo formulário, move uma semana pelo teclado, passa o axe e segue até a homologação com a estrutura nova no retrato |

### O que ficou de fora e por quê

- **Escolher o responsável pela atividade na tela.** A coluna existe, mas a escolha deve sair da equipe do plano (`work_plan_members`), que chega com o PR #5. Hoje a única opção seria o próprio bolsista.
- **Arrastar a linha para reordenar.** A ordem muda pelos botões subir e descer, que funcionam com teclado e no celular, como a especificação pede.
- **Tipos de dependência além de FS na tela.** O banco aceita SS, FF e SF; o formulário cria FS, que é o caso do laboratório.

### Migração para aplicar (precisa de aprovação humana)

`20261210000004_phase2a_block_b.sql`, depois das dos Blocos A, E e F, primeiro em homologação. Ela preenche as datas das atividades existentes a partir dos meses e do início da vigência de cada plano.

### Decisões humanas pendentes

Nenhuma nova.

---

## Bloco D — Relatório geral do projeto e folha de resumo

**Data:** 06/12/2026 · **Branch:** `fase-2a-bloco-d` (a partir da `main`) · **Migração:** `20261210000005_phase2a_block_d.sql`

O D dependia do B (hierarquia, datas e marcos) e do E (bolsas), ambos já na `main`.

### O que foi feito

**Banco**
- `plan_general_report(p_plan, p_ate)` devolve, numa chamada, tudo o que o relatório precisa do início da vigência até a data escolhida. Sem data, a data final é hoje no fuso do laboratório.
- **Só o validado entra no consolidado:**
  - o progresso de cada atividade é o maior informado em relatório validado, com a validação feita até a data final;
  - a linha do tempo traz só relatórios validados, cada um com o texto, as atividades, as evidências e as revisões;
  - pendentes, em ajuste e sem envio aparecem apenas na contagem.
- **Versão do plano à época:** cada relatório vem com a versão homologada vigente quando foi enviado (a última com `approved_at` até o envio).
- **Permissão:** quem já pode ver o plano (`can_view_plan`), incluindo o pesquisador no próprio plano. Dentro disso, a bolsa segue a regra da RLS de `scholarships` (bolsista, quem orienta e coordenação), e o valor mensal segue a de `scholarship_values` (só coordenação e vice).
- **Auditoria:** cada geração grava `RELATORIO_GERAL_GERADO` em `audit_log`, com quem gerou e a data final.

**Interface**
- **Botão "Relatório geral"** no cabeçalho do plano (a partir da homologação) e no do projeto. No celular, os dois ficam em "Mais ações".
- **Relatório do plano** (`/planos/:id/relatorio-geral`) e **relatório do projeto** (`/lab/:labId/projetos/:id/relatorio-geral`). O do projeto tem uma capa com os planos incluídos e, depois, o relatório de cada plano homologado, suspenso ou concluído, todos com a mesma data final.
- **Folha de resumo na primeira página:**
  - identificação: plano, pesquisador e nível, projeto e laboratório;
  - período do relatório, vigência, situação e versão vigente, orientação, modalidade e frequência;
  - bolsa vigente, com o valor só para a coordenação;
  - objetivo geral;
  - **planejado × realizado e desvio em p.p.**, com a situação (no prazo, atenção ou crítico);
  - relatórios validados (de N prazos vencidos), aguardando validação, com ajuste pedido e sem envio;
  - atividades concluídas e atrasadas (só as folhas da hierarquia) e marcos cumpridos;
  - cronograma em árvore, com período e progresso validado.
- **Linha do tempo:** período, envio e versão do plano, o que fez, o que travou, próximos passos, atividades com o percentual, imagens (link temporário), links e revisões com o comentário.
- **Planejado × realizado vem do motor Python** (`status_pesquisador`), com as regras de aderência do motor: só as folhas contam, e a data final fica dentro da vigência. Enquanto o motor carrega, a folha mostra "Calculando…". Se ele falhar, o relatório sai mesmo assim e diz que esse número não pôde ser calculado.
- **Impressão sem biblioteca, só CSS:**
  - A4, com cabeçalho (projeto, pesquisador e plano) e rodapé ("gerado em" e "Página X de Y") pelas caixas de margem do `@page`;
  - a folha de resumo termina a primeira página, e cada plano do relatório do projeto começa em página nova;
  - a barra de ferramentas (voltar, data final e "Imprimir ou salvar PDF") some no papel;
  - o papel sai sempre no tema claro.
- **Data final escolhida na própria página** (`?ate=AAAA-MM-DD`), sem aceitar data anterior ao início da vigência.
- As páginas do relatório são documentos: ficam fora do shell, mas continuam atrás das mesmas guardas (sessão, termos, duas etapas).
- **Privacidade e Termos** explicam quem pode gerar, o que entra, o registro em auditoria e que o PDF salvo fica com quem o gerou. A versão dos termos continua `2027-01`, porque nenhuma migração da 2A foi aplicada ainda e todos vão aceitar o texto completo.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `024_phase2a_block_d` | ✅ 13/13. Cobre: contagem por situação; só o validado na linha do tempo; versão do plano à época; comentários de revisão; progresso só de validado e só com validação até a data; orientação; bolsa sem valor para o bolsista e com valor para a coordenação; revisão do projeto sem a bolsa; registro em `audit_log`; coordenação de outro laboratório barrada; data antes da vigência recusada |
| pgTAP (todos) | ✅ 16 arquivos |
| Vitest | ✅ 186. Novos: contas da folha (só folhas, atraso por data ou por mês, marcos, entrada do motor, ordem da árvore, formatos, escape do cabeçalho de impressão) e a página (motor simulado, valor só para a coordenação, falha do motor, erro de permissão) |
| Banco de telas (sem imagens) | ✅ 473, com o orçamento de `/entrar`. As duas telas novas (relatório do plano e do projeto) passam no axe e no reflow em 320 px, nos dois temas. A impressão foi conferida gerando o PDF pelo Chromium: A4, cabeçalho, rodapé com "Página 1 de 8" e a folha de resumo inteira na primeira página |
| E2E | O fluxo 1B, depois de validar o relatório com imagem, abre o relatório geral e confere o texto, o comentário do pedido de ajuste, a imagem e o axe |

### O que ficou de fora e por quê

- **Cabeçalho e rodapé no Firefox e no Safari.** As caixas de margem do `@page` existem no Chrome e no Edge. Nos outros navegadores, o relatório sai igual, só sem o cabeçalho e a numeração. Fazer isso à mão exigiria paginar em JavaScript, o que a especificação descarta ("sem biblioteca pesada").
- **PDF gerado no servidor.** A especificação pede geração no navegador. O PDF sai pela impressão do sistema ("Salvar como PDF").
- **Relatório de projeto com datas diferentes por plano.** Uma data final vale para todos os planos. Plano cuja vigência começa depois dessa data aparece com o aviso, sem quebrar os outros.

### Migração para aplicar (precisa de aprovação humana)

`20261210000005_phase2a_block_d.sql`, depois das dos Blocos A, E, F e B, primeiro em homologação. Ela só cria uma função, sem tabela nova nem dados migrados.

### Decisões humanas pendentes

Nenhuma nova.

---

## Aplicação em homologação (06/12/2026)

Com a autorização do usuário ("Aplique"), as migrações `20261210000001` a `…0005` (Blocos A, E, F, B e D) foram aplicadas na **homologação**:
- pelo workflow `aplicar-migracoes`;
- execução [`#47702431574`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47702431574), commit `94f455d`;
- sem erro, e `supabase migration list` confere as cinco.

**Produção não foi aplicada.** O repositório não tem o segredo `PROD_DB_URL`, e o workflow só aplica em produção com ele. Fica como pendência humana.

**Consequência para o PR #5.** A migração do #5 (`20261206000001`) é mais antiga que as já aplicadas na homologação, e o `supabase db push` recusa migração fora de ordem. Ao mesclar o #5, a migração dele precisa ser renumerada para depois da última da 2A.

---

## Bloco C — Tarefas estilo Planner

**Data:** 06/12/2026 · **Branch:** `fase-2a-bloco-c` (a partir da `main`) · **Migração:** `20261210000006_phase2a_block_c.sql` · **Análise:** [`docs/analises/PLANNER.md`](../analises/PLANNER.md)

O CI do Bloco D (PR [#12](https://github.com/TYeshua/Projeto_Lab/pull/12)) ficou verde nos seis jobs, na execução [`#47694688508`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47694688508). A primeira execução de push falhou só na instalação do Chromium do runner e passou ao rodar de novo.

### C1. Análise

- **Acesso ao produto:** não houve. O Planner exige login Microsoft, e nenhum navegador com sessão aberta estava conectado.
- **Fontes usadas:**
  - documentação pública da Microsoft (suporte, acessibilidade e a API Graph, que revela o modelo de dados);
  - os limites publicados e o blog do produto (dezembro de 2024 a novembro de 2026);
  - descrições e capítulos de vídeos;
  - artigos e comparativos.
- **Escopo, a pedido do usuário:** a análise cobre o produto inteiro, não só o que serve a tarefas:
  - estrutura, inventário de funções, modelo de dados, visões e fluxos;
  - acessibilidade, elementos visuais e críticas de usuários;
  - o que não faz sentido para um laboratório;
  - 14 propostas para o lab-manager todo e a tabela recriar / adaptar / descartar.

### C2. O que foi feito

**Banco**
- **Tabelas:**
  - `task_buckets` (colunas por quadro: projeto ou plano);
  - `tasks`, `task_assignees`, `task_checklist_items`;
  - `lab_task_labels` (rótulos do **laboratório**, com nome obrigatório e 6 cores do tema);
  - `task_label_links`, `task_comments`, `task_attachments`;
  - bucket privado `tarefas` (PDF e imagem, 5 MB).
- **Quadro novo** nasce com "A fazer", "Fazendo" e "Feito" (`ensure_task_board`), criados só por quem organiza o quadro.
- **Permissões** (RLS e funções):

  | Quem | O que pode |
  |---|---|
  | Coordenação e vice | Gerenciam tudo (com a segunda etapa) |
  | Orientador designado | Gerencia as tarefas do plano dos orientandos e edita as tarefas atribuídas a eles |
  | Pesquisador | Cria e organiza o quadro do próprio plano e edita as tarefas atribuídas a ele, sem excluir as dos outros nem trocar responsáveis |
  | Revisor sem orientação | Só lê |
  | Responsável por uma tarefa do plano de outra pessoa | Vê e edita **aquela tarefa**, sem passar a ver o plano |

- **Integridade:**
  - a coluna é do mesmo quadro;
  - a atividade ligada é do mesmo plano;
  - a tarefa não muda de quadro;
  - o início não pode passar do prazo;
  - os responsáveis são membros ativos do projeto ou a coordenação;
  - coluna com tarefas não é excluída;
  - excluir o plano leva o quadro junto;
  - limites: 20 colunas, 2.000 tarefas por quadro, 10 responsáveis, 30 itens na lista, 10 rótulos e 10 anexos por tarefa, 30 rótulos por laboratório.
- **Concluir** registra quem e quando; reabrir limpa. **Não mexe no avanço do cronograma nem no realizado do motor** (teste `T-DB-2A-C2b`).
- **Auditoria:** atribuição e remoção de responsáveis, e exclusão de tarefa. Mover cartões não gera registro, para não encher o histórico de ruído.
- **Para a interface:** `pode_editar` e `pode_gerenciar` como campos calculados da tarefa, e `my_task_board_permissions`. A tela mostra só os botões permitidos, sem repetir as regras no front.

**Interface**
- **Quadro de tarefas** no plano (`/planos/:id/tarefas`) e no projeto (`/lab/:labId/projetos/:id/tarefas`), com botão "Tarefas" nos cabeçalhos.
- **Quatro visões, com a escolhida na URL:**
  - **Quadro:** agrupado por coluna, situação ou prazo. **Arrastar muda o campo do agrupamento.** Exemplo: soltar em "Amanhã" muda o prazo; o início acompanha se ficaria depois dele.
  - **Lista:** pelo prazo.
  - **Resumo:** por situação e por responsável, com barras relativas e sem horas.
  - **Cronograma:** o Gantt do Bloco B, só leitura, com as colunas como linhas-mãe.
- **Acessibilidade além do Planner:**
  - todo arraste tem equivalente por teclado (Alt+← e Alt+→ entre grupos, Alt+↑ e Alt+↓ na ordem), com anúncio para leitor de tela;
  - o menu "Mover para…" serve ao toque;
  - "Concluir" fica sempre visível, com 44 px, e não só no passar do mouse;
  - rótulos sempre com nome;
  - atraso com ícone e texto, não só cor;
  - exclusões pedem confirmação.
- **Cartão:** rótulos, título, prévia da primeira imagem anexada, prioridade alta, prazo ou atraso, lista "3/5", anexos, comentários e responsáveis. Cada indicador só aparece se houver dado.
- **Painel lateral da tarefa:**
  - situação, prioridade, coluna, datas e atividade do cronograma;
  - responsáveis e rótulos;
  - notas e lista de verificação; o item da lista pode **virar tarefa**;
  - anexos e comentários (edição só dos próprios, marcada como "editado");
  - exclusão;
  - o link com `?tarefa=` abre direto nela.
- **Filtros na URL** (busca, responsável, rótulo, prioridade, só atrasadas, esconder concluídas), com contagem e "Limpar". No celular ficam recolhidos atrás de "Filtros", para o quadro aparecer na primeira tela.
- **Exportar planilha:** CSV com `;` e BOM, com fórmula neutralizada.
- **Rótulos do laboratório:** a coordenação gerencia pelo botão "Rótulos".
- **Minhas tarefas** (`/tarefas`, item novo na barra lateral): tudo o que está atribuído à pessoa, de todos os projetos, agrupado pelo prazo. "Atrasadas" e "Hoje" aparecem mesmo vazias, e dá para concluir ali mesmo.
- **"Concluir não é entrega"** fica escrito no quadro do plano, no painel da tarefa e em Minhas tarefas.
- **Privacidade e Termos** explicam o que as tarefas guardam e quem vê. A versão dos termos continua `2027-01`.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `025_phase2a_block_c` | ✅ 39/39. Cobre: três colunas iniciais; criação ligada à atividade; criação com `RETURNING`, como a API faz; responsável fora do projeto; coluna de outro quadro; concluir e reabrir; concluir não mexe no avanço; colega responsável vê só a própria tarefa e não o plano; revisor só lê e não comenta; outro laboratório não vê; orientador edita e comenta; coordenação sem a segunda etapa não gerencia; responsável muda a situação e a lista, mas não exclui nem troca responsáveis; rótulos (só a coordenação cria, outro laboratório é recusado); integridade; anexos no Storage; auditoria |
| pgTAP (todos) | ✅ 17 arquivos |
| Vitest | ✅ 197. Novos: prazos e semana, arrastar edita o campo, posição entre vizinhas, filtros da URL, resumo, planilha, e o quadro pelo teclado (Alt+setas com anúncio, sem permissão não move) |
| Banco de telas (sem imagens) | ✅ 491, com o orçamento de `/entrar`. As três telas novas passam no axe e no reflow em 320 px, nos dois temas |
| E2E | O fluxo 1B, depois do relatório geral, abre o quadro do plano, cria uma tarefa, conclui e passa o axe |
| Imagens | As 22 imagens de desktop das telas logadas foram removidas: a barra lateral ganhou "Minhas tarefas". O CI gera de novo no Linux |

### O que ficou de fora e por quê

- **@menção e aviso de atribuição.** Dependem das notificações do Bloco G, que espera o PR #5.
- **Modelos de plano de trabalho** (proposta 7 da análise). É a maior economia de tempo sugerida, mas pede uma decisão humana: quem publica modelos e se o modelo vale para o laboratório inteiro.
- **Histórico por tarefa na tela.** O `audit_log` já registra; mostrar o histórico pede uma decisão de privacidade (quem vê o histórico de quem).
- **Repetição de tarefa, copiar tarefa, paleta de comandos e desfazer.** Ficam para depois, conforme a tabela da análise.
- **Arrastar no toque.** O arraste nativo do navegador não funciona em tela de toque; no celular, mover é pelo menu do cartão.

### Migração para aplicar (precisa de aprovação humana)

`20261210000006_phase2a_block_c.sql`, primeiro em homologação, depois das cinco da 2A que já estão lá. Ela cria tabelas novas e o bucket `tarefas`, sem migrar dados.

### Decisões humanas pendentes

1. **Produção:** configurar o segredo `PROD_DB_URL` no GitHub (ou aplicar por outro caminho que você preferir) para levar a 2A à produção.
2. **Demandas do PR #5 × tarefas.** As demandas do #5 são pedidos do laboratório a pessoas, vistos na agenda; as tarefas são o trabalho de um projeto ou plano. Quando o #5 entrar: as demandas viram tarefas do quadro do projeto, ou continuam separadas e a agenda mostra os dois?
3. **Modelos de plano de trabalho:** vale fazer, e quem publica (só a coordenação)?

---

## Fechamento do Bloco C (07/12/2026)

- **CI do PR [#13](https://github.com/TYeshua/Projeto_Lab/pull/13):** seis jobs verdes nas execuções [`#47739111107`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47739111107) (PR) e [`#47739107134`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47739107134) (push).
- **Correções durante o CI:**
  - criar tarefa pela API dava 403 (achado C-6 da auditoria), corrigido;
  - duas falhas de infraestrutura do runner (limite do registro de imagens e porta ocupada) passaram ao rodar de novo.
- **Homologação:** `20261210000006` aplicada na execução [`#47742228989`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47742228989), com a autorização da seção 0 do prompt de fechamento.

---

## Bloco G1 — Integração do PR #5 (agenda, demandas, avisos e planos compartilhados)

**Data:** 07/12/2026 · **Branch:** `fase-2a-bloco-g` (a partir da `main` em `e94df9d`) · **Prompt:** `docs/prompts/PROMPT-FASE-2A-FECHAMENTO-E-IA.md`

**CI do PR [#14](https://github.com/TYeshua/Projeto_Lab/pull/14):**
- seis jobs verdes nas execuções [`#47746375051`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47746375051) (PR) e [`#47746369209`](https://github.com/TYeshua/Projeto_Lab/actions/runs/47746369209) (push);
- a primeira execução pegou o embed ambíguo de `profiles` (achado G1-5), corrigido;
- as imagens de desktop e de `entrar` foram geradas pelo CI.

O PR #5 já trazia boa parte do antigo Bloco G: avisos com gravidade, alvos e ciência, demandas e compromissos. Ele foi **integrado**, não recriado.

### O que foi feito

- **Fusão:** `merge` da branch do #5 numa branch nova a partir da `main`. A branch do #5 estava 34 commits atrás.
  - Conflitos em sete arquivos, resolvidos somando as duas pontas:
    - tipos e carga do plano: campos do Bloco B mais encarregados por atividade;
    - aba e leitura do cronograma: grade/Gantt mais a caixa "Responsáveis";
    - formulário de relatório: só as folhas, com a equipe;
    - cabeçalho do projeto: "Tarefas", "Relatório geral" e os atalhos da agenda;
    - navegação: "Agenda" e "Minhas tarefas".
  - Imagens de base em conflito: ficou a versão da `main`, e o CI gera de novo.
- **Renumeração:**
  - migração `20261206000001` → **`20261211000001`**, antes de qualquer aplicação;
  - testes `011`/`012` → `026`/`027`, porque já existia um `011`.
- **Sobreposição de funções** (`comm` entre os nomes de `create or replace function` das duas pontas):

  | Função | Bloco A da 2A | PR #5 | Versão final (`20261211000002`) |
  |---|---|---|---|
  | `supervised_plan_ids` | coordenação só com `aal2` | co-encarregados; orientador do co-encarregado; encarregado nunca supervisiona | **soma das duas** |

  O #5 também redefine estas funções, que a 2A **não** redefiniu e que, portanto, não perdem nada:
  - `can_view_plan`, `can_supervise_plan`, `can_edit_plan_content`;
  - `can_insert_evidence_object`, `can_delete_evidence_object`;
  - `enforce_work_plan_update_rules`, `my_plan_permissions`;
  - `submit_plan`, `submit_report`, `resubmit_report`.

  As políticas que o #5 recria (`work_plans`, `periodic_reports`, `field_comments`, `report_reviews`) não foram tocadas pela 2A.
- **Ajustes de coerência na mesma migração:**
  - `my_creatable_scopes`: o escopo de laboratório inteiro exige `aal2`, como todas as regras de gestão da 2A;
  - `can_manage_task_board` (Bloco C): os co-encarregados do plano organizam o quadro de tarefas, como o dono.
- **Testes do #5:** a sessão de teste passa a trazer `aal2`, como foi feito com os testes antigos no Bloco A. A coordenação sem a segunda etapa não gerencia; é a regra da 2A, não uma regressão.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `028_phase2a_block_g1_reconcile` | ✅ 7/7. Os sete casos de supervisão, um por linha: coordenação com e sem `aal2`, revisor, orientador do co-encarregado, dono, co-encarregado e outro laboratório. Mais `my_creatable_scopes` e o quadro de tarefas do co-encarregado. **Sem a migração de reconciliação, 3 falham** (conferido) |
| pgTAP `026`/`027` (PR #5) | ✅ 24/24 e 8/8 |
| pgTAP (todos) | ✅ 20 arquivos |
| Vitest | ✅ 206 |

### Orçamento de JS de `/entrar`

A fusão levou `/entrar` a **180,3 kB**, contra 179,3 na `main` e o teto de 180. O #5 acrescentou ícones e itens à barra. Por isso, o passo A0 da ESPEC-IA, previsto para a IA-1, foi adiantado em parte:
- o painel do motor de cálculo saiu da entrada e carrega sob demanda ("Ver o motor de cálculo");
- o motor começa a baixar depois do login, como já fazia a área logada, e nunca com "economia de dados" ligada.

**Resultado: 178,7 kB.** A IA-1 continua o A0 (meta relativa da ESPEC).

### Migrações para aplicar (em ordem, homologação)

1. `20261211000001_agenda_demands_and_shared_plans.sql`
2. `20261211000002_reconcile_2a_and_agenda.sql`

Autorizadas pela seção 0 do prompt de fechamento. São aplicadas depois do merge.

### Documentos novos

- **`docs/PRODUCAO-2A.md`:** roteiro de produção. Explica o segredo `PROD_DB_URL`, as conferências, a ordem das migrações, a cópia de segurança e como voltar atrás.
- **`docs/BACKLOG.md`:** o que ficou fora.

---

## Bloco G2 — Notificações automáticas

**Data:** 07/12/2026 · **Branch:** `fase-2a-bloco-g2` · **Migração:** `20261211000003_phase2a_block_g2_notifications.sql`

### O que foi feito

- **Tabela `notifications`.**
  - Sem permissão de escrita nem de leitura direta para os usuários.
  - Cada pessoa lê as suas por `my_notifications()`, com o link de cada aviso já montado, e marca com `mark_notification_read` ou `mark_all_notifications_read`.
  - Uma chave de deduplicação impede repetir o mesmo aviso para a mesma pessoa.
- **Tipos de aviso e quem recebe:**

  | Tipo | Quem recebe | Quando |
  |---|---|---|
  | Relatório vencendo (até 2 dias) | Dono e co-encarregados | Diário, uma vez por prazo |
  | Relatório atrasado | Dono e co-encarregados | Diário, uma vez por prazo (janela de 30 dias) |
  | Revisão pendente há mais de 72 h | Quem supervisiona (coordenação, revisores, orientadores); nunca os encarregados | Diário, uma vez por envio (o reenvio conta de novo) |
  | Bolsa a 90, 60 e 30 dias do fim | Só quem já vê a bolsa (bolsista, orientador ativo, coordenação) | Diário, uma vez por faixa; **sem valor em reais** |
  | Plano devolvido para ajuste | Encarregados | Na hora (gatilho) |
  | Tarefa atribuída | A pessoa atribuída (não quem se atribuiu) | Na hora (gatilho) |
  | @menção em comentário de tarefa | A pessoa mencionada | Na hora (RPC `comment_task`) |

- **Menções** ficam em `task_comment_mentions`, à parte do texto. A RPC recusa mencionar quem não acompanha a tarefa (por exemplo, alguém de outro laboratório) e limita a 10 menções por comentário.
- **Gerador diário (`generate_notifications`), idempotente:**
  - **Decisão:** é chamado pelo `robo-diario`, via `psql` com a conexão do dono do banco, logo depois do batimento das 7h17 de Belém.
  - **Por que não `pg_cron`:** a extensão não está garantida no plano gratuito nem no banco emulado do CI, e o robô já tem essa conexão.
  - **Proteção:** o passo só roda se a função existir, então não falha antes de a migração chegar ao banco do robô.
  - A função não tem permissão para os usuários.
- **Interface:**
  - item **"Notificações"** na barra, com contador discreto (notificações e avisos do mural sem ciência, atualizado ao focar e a cada 5 minutos);
  - página `/notificacoes`, que reúne num só lugar as notificações do app e os avisos do mural, com "Não lidas" e "Todas", "Marcar como lida" para cada tipo e um link para abrir o item;
  - no painel da tarefa, o campo **"Mencionar alguém"** acrescenta `@Nome` ao texto e registra a menção.
- **E-mail continua desligado.** Os textos de usuário aparecem como texto, sem HTML.
- **Privacidade e Termos** atualizados; a versão continua `2027-01`.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `029_phase2a_block_g2_notifications` | ✅ 26/26. Cobre: idempotência (duas e três gerações no mesmo dia não duplicam); quem recebe cada tipo; bolsa só para quem a vê e sem valor; faixas de 90/60/30 dias; o gerador fechado para usuários; a tabela fechada para leitura direta; cada pessoa só lê e marca as suas; links; plano devolvido; tarefa atribuída (não a si mesmo); menção registrada à parte e recusada para quem é de fora; contador com avisos do mural |
| Vitest | ✅ 208. Novos: a página de notificações (dois tipos num lugar; marcar usa a RPC certa para cada tipo) |
| Banco de telas | A tela nova passa no axe e no reflow. `/entrar` em 178,8 kB |

### Migração para aplicar (homologação)

`20261211000003_phase2a_block_g2_notifications.sql`, depois das duas do G1.

### O que fica para você na nuvem

- O `robo-diario` usa o segredo `SUPABASE_DB_URL`, que é de **produção**. As notificações diárias só começam lá depois de a 2A ser aplicada em produção.
- Na homologação, para ver as notificações diárias, rode no SQL Editor: `select public.generate_notifications();`.

---

## IA-1 — Feed de calendário (ICS), Edge Functions e orçamento de `/entrar`

**Data:** 07/12/2026 · **Branch:** `fase-2a-ia-1-ics` · **Migração:** `20261212000001_ia1_calendar_feed.sql` · **ESPEC-IA:** `docs/prompts/PROMPT-AGENTE-IA-E-CONEXOES.md` (A0, A3, A5)

### O que foi feito

- **Agenda com tarefas.** `my_agenda_items` passa a trazer as tarefas com prazo atribuídas à pessoa e ainda não concluídas (tipo `TASK`, com selo próprio na Agenda). Para o ICS, traz também `updated_at` (usado no `SEQUENCE`) e, só no feed, os compromissos cancelados (`STATUS:CANCELLED`).
- **Feed por assinatura.**
  - `calendar_feed_tokens` guarda só o hash SHA-256 do token, sem grants.
  - `rotate_my_calendar_feed()` gera 32 bytes aleatórios e devolve o token **uma vez**; trocar invalida o anterior.
  - `revoke_my_calendar_feed()` desliga o link, e `my_calendar_feed()` informa o estado sem o token.
  - Geração e revogação ficam no `audit_log`.
- **Funções internas, só para o service role:**
  - `_calendar_feed_resolve(hash)` acha a pessoa e marca o último uso no máximo uma vez por hora;
  - `_agenda_items_for(p_user, de, até)` assume a identidade da pessoa (sessão `aal1`) dentro da transação, chama a **mesma** `my_agenda_items` e restaura a sessão. O feed nunca mostra mais do que o app mostraria.
- **Edge Functions** (`supabase/functions/`, nova):
  - `_shared/ics.ts`: gerador RFC 5545 **único**, usado pela função e pelo navegador. Faz:
    - dobra em 75 octetos sem cortar acentos;
    - escape de `,` `;` `\` e quebras;
    - horários em UTC;
    - `UID` estável;
    - `SEQUENCE` a partir da última mudança;
    - `STATUS:CANCELLED`;
    - `X-WR-CALNAME`.

    Em cada evento entram só título, horário, local, link da chamada e laboratório.
  - `_shared/cofre.ts`: AES-GCM de 256 bits (secret `CONEXOES_CHAVE`), com IV novo de 12 bytes a cada cifragem. Fica pronto para as conexões da IA-4.
  - `agenda-ics`: `GET /agenda-ics/<token>.ics`, janela de 30 dias atrás a 120 à frente, `Cache-Control: private, max-age=900`. Token desconhecido ou malformado responde 404.
  - `mcp`, `agenda-sync` e `conexoes-oauth`: estrutura criada; respondem 501 até as etapas delas.
  - `deno.json`, `.env.example` (só os nomes) e `verify_jwt` de cada função no `config.toml`.
- **CI:** job `funcoes`, com Deno 2.6.3 e cache: `deno fmt`, `deno lint`, `deno check`, `deno test` e a **varredura** que reprova `service_role` na função `mcp` e segredo escrito no código (T-AI-C08).
- **Workflow `publicar-funcoes`:** disparo manual (`homologacao`/`producao`, confirmação `PUBLICAR`); produção só a partir da `main`; não define secrets das funções.
- **Tela:** Meu perfil → **Conexões → Assinar a agenda**, com:
  - "Gerar link" (o link aparece uma vez), "Copiar link", "Adicionar ao Google Agenda" (`webcal`) e "Adicionar ao Outlook";
  - "Trocar link" e "Desligar link", com confirmação;
  - o aviso de que os calendários assinados atualizam a cada algumas horas.
- **Paridade com o navegador:** o `.ics` de um item baixado na Agenda agora usa o mesmo gerador. Com isso, deixou de levar a descrição livre e a lista de participantes, como a ESPEC exige.
- **Documentos:**
  - `docs/CONEXOES.md` (primeira parte): publicar as funções, os secrets do GitHub e o teste de fumaça do feed;
  - Privacidade e Termos explicam a agenda assinada;
  - `PRODUCAO-2A.md` com a migração nova.

### JS de `/entrar` (A0)

| Momento | JS (gzip) |
|---|---|
| `main` antes da fusão do #5 (`e94df9d`) | 179,3 kB |
| Fusão do #5, sem ajuste | 180,3 kB (acima do teto de 180) |
| G1: motor fora de `/entrar` | 178,7 kB |
| G2 e IA-1 | 178,8 kB |

**Desvio da ESPEC-IA.** A meta relativa (≤ −8%, cerca de 165 kB, antes dos botões de login social) **não** foi alcançada. O que sobra em `/entrar`:
- `vendor-react` (React, React DOM, rotas e React Query): 88,8 kB;
- `vendor-supabase`: 55,0 kB;
- o pacote da entrada: 34,2 kB.

Cortar mais 14 kB exigiria tirar o `supabase-js` da tela de login e falar direto com o Auth por `fetch`. É uma mudança de segurança que merece etapa própria e foi registrada no `BACKLOG.md`. O teto do CI (180 kB) não foi alterado. A IA-4, que acrescenta os botões Google e Microsoft, mede de novo, com o limite de +3 kB.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `030_ia1_calendar_feed` | ✅ 16/16. Cobre: T-CX-A01 (tokens fechados); T-CX-A03 (funções internas fechadas para `authenticated`); T-CX-A04 (trocar invalida o anterior, só o hash é guardado, revogar); tarefa atribuída na agenda e tarefa concluída fora dela; feed **igual** à agenda da pessoa no app; sessão restaurada |
| Deno (`supabase/functions`) | ✅ 13. Cobre: T-CX-A05 (arquivo de referência, dobra com acentos, escape, cancelado, `SEQUENCE`, a função com dependências simuladas, sem vazar texto livre nem participantes, 404 e 405) e T-CX-A06 (cofre: ida e volta, 2.000 IVs sem repetição, adulteração, IV e chave errados) |
| Varredura (T-AI-C08) | ✅ Reprova `service_role` na `mcp` (conferido com um arquivo de teste) |
| Vitest | ✅ Paridade do `.ics` do navegador com o arquivo de referência; links de assinatura |

### O que fica para você na nuvem

1. Aplicar `20261212000001` na homologação (pedido de autorização na mensagem final desta etapa).
2. Cadastrar os secrets do GitHub `SUPABASE_ACCESS_TOKEN`, `HOMOLOG_PROJECT_REF` e `PROD_PROJECT_REF`, e rodar o `publicar-funcoes` ([CONEXOES §1](../CONEXOES.md)).

---

## IA-2 — O lab-manager como servidor MCP (só leitura)

**Data:** 07/12/2026 · **Branch:** `fase-2a-ia-2-mcp` · **Migração:** `20261212000002_ia2_mcp_read.sql` · **ESPEC-IA:** `docs/prompts/PROMPT-AGENTE-IA-E-CONEXOES.md` (Bloco C inteiro)

**Disponibilidade (§11 do prompt de fechamento).** O servidor OAuth 2.1 do Supabase Auth está em **beta** e disponível em **todos os planos, inclusive o gratuito**, sem custo extra (documentação de 07/12/2026: "Deploy MCP servers → Add authentication" e "OAuth 2.1 Server"). Por isso a IA-2 seguiu.

Versões:
- especificação MCP `2026-07-28`, com a `2025-06-18` aceita no modo sem sessão;
- `@modelcontextprotocol/server` 2.4.0;
- `@supabase/server` 1.10.0;
- `zod` 4.6.7;
- Deno 2.6.3.

### O que foi feito

- **Chave do laboratório (C2).**
  - `laboratories.allow_external_ai` (padrão `false`).
  - `set_lab_external_ai(p_lab, p_allow)`: só a coordenação ou a vice, com `aal2`. Cada mudança vai para o `audit_log` (`IA_EXTERNA_ALTERADA`).
  - Na tela do laboratório, o interruptor "Permitir que membros usem assistentes de IA externos (Claude, ChatGPT)", com o aviso da ESPEC.
- **Nove RPCs `ai_*` (C3)**, cada uma `security definer` com `set search_path = ''`, fechadas para `anon` e abertas só para `authenticated`:

  | Ferramenta MCP | RPC |
  |---|---|
  | `quem_sou_eu` | `ai_whoami()` |
  | `minhas_pendencias` | `ai_my_pending(p_periodo, p_lab)`: demandas **e** tarefas, com `tipo` |
  | `minha_agenda` | `ai_my_agenda(p_de, p_ate, p_lab)`: até 62 dias, com tarefas |
  | `buscar_pessoa` | `ai_find_person(p_nome, p_lab)`: sem acento, até 10, só quem a pessoa já vê |
  | `andamento_bolsista` | `ai_researcher_progress(p_pessoa)` |
  | `revisoes_pendentes` | `ai_pending_reviews()` |
  | `resumo_do_dia` | `ai_day_summary(p_data, p_lab)` |
  | `avisos_nao_lidos` | `ai_unread_announcements()` |
  | `minhas_notificacoes` | `ai_my_notifications()` (a 9ª, ver desvios) |

  Todas as RPCs seguem as mesmas regras:
  - só laboratórios com o recurso ligado e vínculos **ativos**;
  - listas de no máximo 50 itens;
  - texto escrito por pessoas em `texto_do_usuario`, cortado em 500 caracteres com `"cortado": true`;
  - fuso do laboratório em cada item;
  - nada de e-mail, telefone, foto, currículo, Lattes ou valor de bolsa.
- **2FA (§1 do fechamento).** `andamento_bolsista` e `revisoes_pendentes` recusam token `aal1` de quem tem papel de coordenação, vice ou administração. A mensagem pede para reconectar entrando com o código do aplicativo. Orientador e revisor não precisam de `aal2`, como no app.
- **Registro e limite (C4).**
  - Cada chamada grava no `audit_log` (`mcp` / `AI_TOOL_CALL`) só `{ferramenta, client_id, contagem_de_resultados}`, sem argumentos de texto.
  - `ai_usage(user_id, dia, leituras, escritas)` não tem grants. Acima de 300 leituras por dia, a resposta é "Limite diário do assistente atingido. Tente amanhã."
- **Função `mcp` (C1).** A pilha é a do guia do Supabase:
  - `withOAuthProtectedResource` publica os metadados RFC 9728 e põe `WWW-Authenticate` no `401`;
  - `withSupabase({ auth: 'user' })` valida o token e cria o cliente com o token **da própria pessoa**;
  - `createMcpHandler` serve por Streamable HTTP, sem sessão, com um servidor por requisição.

  Cada ferramenta tem:
  - `inputSchema` e `outputSchema` (zod);
  - `readOnlyHint: true` e `openWorldHint: false`;
  - as instruções do servidor em português.

  Erros voltam com `isError: true`. Só as mensagens escritas nas RPCs passam; o resto vira "Tente de novo em instantes", sem pilha. A função **não** usa a chave de serviço (varredura T-AI-C08).
- **Consentimento `/oauth/consentir` (C1).** Página carregada com `lazy`, fora do shell. Mostra:
  - o nome do assistente e o domínio para onde ele volta;
  - o que o assistente poderá e não poderá fazer;
  - os laboratórios com o recurso desligado;
  - o aviso sobre os termos da empresa da IA.

  Permitir e Recusar usam `auth.oauth.approveAuthorization` e `denyAuthorization`. Regras:
  - exige `aal2` de quem tem fator verificado (pela guarda da rota);
  - coordenação, vice e administração precisam **ativar** a verificação antes de autorizar, mesmo no prazo de carência;
  - recusa assistente que pede retorno para endereço sem https.
- **Meu perfil → Assistentes de IA (C5).** Tem:
  - o endereço do conector, com botão de copiar;
  - o passo a passo do Claude, do ChatGPT e do Gemini (não disponível no Brasil);
  - a lista de assistentes autorizados, com **Revogar** (`auth.oauth.listGrants` e `revokeGrant`);
  - os laboratórios desligados, com "Peça à coordenação para ligar".
- **Skill e instruções (C6).**
  - `docs/assistente/lab-manager/SKILL.md` (90 linhas, com `minhas_pendencias`, os três roteiros e o modelo de relatório de reuniões);
  - `docs/assistente/INSTRUCOES-CHATGPT.md` (956 caracteres).
- **`config.toml`:** `[auth.oauth_server]` com `authorization_url_path = "/oauth/consentir"` e registro dinâmico.
- **Documentos:**
  - Privacidade §3 e Termos §4 trazem a seção "Assistentes de IA externos e agendas conectadas", que lista o que a IA **nunca** recebe. A versão dos termos **não** subiu;
  - `docs/CONEXOES.md` §3 explica como ligar na nuvem e traz o teste de fumaça.

### Desvios da ESPEC

| ESPEC | Feito | Por quê |
|---|---|---|
| RPCs `ai_*` com `stable` | `volatile` | Cada chamada grava o contador e o `audit_log` (C4). Uma função `stable` não pode escrever |
| `minhas_demandas` (8 ferramentas) | `minhas_pendencias` + `minhas_notificacoes` (9) | §3 do fechamento: demandas e tarefas juntas, com `tipo`; "9 ferramentas de leitura". A 9ª reaproveita as notificações do G2 |
| `ai_pending_reviews` "os mesmos itens de `review_queue_page`" | Mesma regra de quem revisa, com pessoa, plano, período, envio e dias esperando | Resumo compacto para a IA, sem texto do relatório |
| Escopos OAuth | `openid email profile` | O servidor OAuth do Supabase só tem esses escopos. A limitação real vem das RPCs `ai_*` |

### JS de `/entrar`

179,2 kB (soma local dos pedaços em gzip), antes 178,8. A página de consentimento e a seção do perfil ficam em pedaços `lazy`; o acréscimo em `/entrar` é a rota nova. O teto do CI (180 kB) não mudou.

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `031_ia2_mcp_read` | ✅ 27/27. Cobre: T-AI-C01 (anon recebe 42501; a agenda bate com a do app); T-AI-C02 (laboratório desligado some de todas; só a coordenação liga, com registro); T-AI-C03 (orientador designado, revisor e coordenação veem; colega e co-encarregado não; `aal1` da coordenação recusado); T-AI-C04 (homônima de outro laboratório e vínculo removido não aparecem); T-AI-C05 (varredura das chaves: sem e-mail ou telefone); T-AI-C06 (limite de 300 e `audit_log` sem texto livre) |
| pgTAP de desempenho `perf/002_ia2_ai` | ✅ 10/10 (T-AI-C09). Com 150 bolsistas, a mais lenta é `minha_agenda` com 31 dias (20 ms; teto de 150). O CI passa a rodar `perf/0*.test.sql` |
| Deno `mcp/` | ✅ 19 (T-AI-C07): `401` com `WWW-Authenticate` e metadados; `tools/list` com 9 ferramentas `readOnlyHint` e `outputSchema`; cada ferramenta chama a RPC certa; erros sem vazamento; argumento inválido barrado antes do banco. Total de funções: 32 |
| Varredura T-AI-C08 | ✅ |
| Vitest | ✅ 13 novos (T-AI-C10): consentimento (mostra, permite, recusa, exige 2FA da coordenação, recusa retorno sem https, pedido incompleto), perfil (lista, revoga, laboratórios desligados), interruptor só para a coordenação. Total: 224 (mais 1 ignorado) |

### O que fica para você na nuvem

1. Aplicar `20261212000002` na homologação (pedido de autorização na mensagem final desta etapa).
2. Seguir a [CONEXOES §3.1](../CONEXOES.md) na homologação:
   - criar a chave assimétrica de JWT;
   - ligar o servidor OAuth com o caminho `/oauth/consentir` e o registro dinâmico;
   - conferir o Site URL;
   - publicar as funções.
3. Fazer o teste de fumaça (§3.2) com o Claude.

---

## IA-3 — Ações pelo assistente, sempre com confirmação

**Data:** 07/12/2026 · **Branch:** `fase-2a-ia-3-acoes` · **Migração:** `20261212000003_ia3_actions.sql` · **ESPEC-IA:** Bloco D, sem Meet e Teams (ficam para a IA-5)

### O que foi feito

- **Dois passos para toda ação (D1).**
  - `ai_pending_actions` não tem grants. Cada linha guarda: pessoa, `client_id`, tipo, `payload`, resumo, validade de 10 minutos e situação (`PENDENTE`, `CONFIRMADA`, `EXPIRADA` ou `DESCARTADA`).
  - Cada `propor_*`:
    - valida com um **ensaio** da RPC original numa subtransação desfeita. As regras são exatamente as do app (escopo, permissão, título, participantes do escopo), sem cópia que possa divergir;
    - grava a proposta;
    - devolve `{ acao_id, resumo }`, com o resumo legível no fuso do laboratório.
  - `confirmar_acao`:
    - só a mesma pessoa, uma vez e dentro do prazo;
    - executa a RPC **original** (`create_agenda_event`, `cancel_agenda_event`, `create_lab_demand`, `update_lab_demand_status`; para tarefas, `can_edit_task` e o mesmo `update` do app), que repete todas as checagens;
    - reconfere o laboratório (`allow_external_ai`);
    - marca `created_via = 'ASSISTENTE'` em reuniões e demandas;
    - grava `AI_ACTION_CONFIRMED` no `audit_log`.
  - `descartar_acao`.
  - O limite de **20 ações confirmadas por dia** usa `ai_usage.escritas`. Propor e descartar não contam.
- **Ações (D2):**
  - `propor_reuniao`:
    - o horário chega no fuso do laboratório e o servidor converte;
    - dura 30 minutos por padrão;
    - a chamada é `nenhuma` ou `link`; `meet` e `teams` recusam com a explicação de que ainda não estão ligados;
    - recusa horário no passado e participante fora do escopo.
  - `propor_cancelar_reuniao`: só a reunião que a **própria** pessoa marcou. Pelo assistente, nem a coordenação cancela a de outra pessoa.
  - `propor_demanda`, com prioridade `normal`, `alta` ou `urgente`.
  - `propor_status_demanda`.
  - `propor_status_tarefa`. O resumo e a descrição da ferramenta avisam: **concluir tarefa não é entrega**.
  - `marcar_aviso_lido`, sem confirmação.
- **Notificação.** Reunião criada pelo assistente gera, para quem marcou, a notificação "Reunião marcada pelo assistente" (`REUNIAO_PELO_ASSISTENTE`, na tabela do G2).
- **Relatórios (D3).** O servidor entrega os dados, e a IA escreve o texto.
  - `relatorio_reunioes`: até 62 dias, com participantes, link e situação (realizada, cancelada, futura).
  - `relatorio_andamento_equipe`: só para quem supervisiona (`supervised_plan_ids()`), com `aal2` para a gestão. Uma linha por plano: % validado, relatórios em dia, atrasados e aguardando revisão.
- **Leitura da IA-2 com `id`.** Pendências e agenda passam a trazer o `id` de cada item, para a IA poder propor mudanças. A mudança foi feita na própria migração da IA-2, que ainda não foi aplicada em lugar nenhum.
- **Conector:**
  - 10 ferramentas novas, 19 no total;
  - `propor_*` com `readOnlyHint: false` e `destructiveHint: false`;
  - `confirmar_acao` com `destructiveHint: true` e a frase da ESPEC ("Só chame depois que a pessoa ler o resumo e disser que confirma");
  - instruções do servidor atualizadas.
- **Textos:**
  - a tela de consentimento lista as ações e diz que nenhuma acontece sem o "sim";
  - o mesmo vale para o interruptor do laboratório, o perfil, a Privacidade §3 e os Termos §4 (limites de 300 consultas e 20 ações);
  - skill (110 linhas) e instruções do ChatGPT (991 caracteres) com os roteiros completos.

### Desvios da ESPEC

| ESPEC | Feito | Por quê |
|---|---|---|
| `propor_reuniao` com Meet, Teams e "enviar convite" | Só `nenhuma` ou `link`; sem convite | Prompt de fechamento: IA-3 sem Meet e Teams. O convite depende da sincronização de agenda (IA-4) |
| T-AI-D07 com Google simulado e Meet | Com link: proposta → confirmação → reunião com o link em `minha_agenda` do participante | O Meet entra na IA-5, que completa o D07 |
| `confirmar_acao` "destructiveHint quando a ação for cancelamento" | Sempre `true` | A anotação é da ferramenta, não da chamada. Marcar como possivelmente destrutiva é o lado seguro |
| T-AI-D03 "permissão perdida" | Testado com o laboratório desligado e com a coordenação sem `aal2` | A troca de papel no meio do teste exigiria desfazer vínculos do seed; as duas vias provam que a confirmação repete as checagens |

### Testes

| Conjunto | Resultado |
|---|---|
| pgTAP `032_ia3_actions` | ✅ 37. Cobre: D01 (propor não cria; confirma uma vez; `created_via`; notificação); D02 (outra pessoa, proposta vencida, Meet recusado, passado, participante de fora, ensaio sem resíduo); D03 (laboratório desligado e coordenação sem `aal2` entre propor e confirmar; depois confirma); D04; D05 (20 por dia; descartar não conta); D06 (10:00 em Belém = 13:00Z); D07 com link; D08 (igual a `supervised_plan_ids()`, recusa quem não supervisiona e `aal1` da gestão); concluir tarefa pela IA não muda o avanço do plano; aviso lido; relatório de reuniões |
| pgTAP, suíte inteira | ✅ 24 arquivos, 1.028 testes, nenhuma falha (banco local com as migrações até a IA-3) |
| pgTAP de desempenho `perf/002` | ✅ 12/12. `relatorio_andamento_equipe` com 40 bolsistas em 29 ms; `relatorio_reunioes` em 16 ms |
| Deno `mcp/` | ✅ 30 (total de funções: 43). Cobre: 19 ferramentas com as anotações certas; cada uma chama a RPC certa; horário fora do formato barrado antes do banco |
| Vitest | ✅ Textos e testes da IA-2 mantidos |

### O que fica para você na nuvem

1. Aplicar `20261212000003` na homologação, depois da `20261212000002` (pedido de autorização na mensagem final).
2. Publicar de novo as funções (`publicar-funcoes`), porque a `mcp` ganhou as ferramentas de ação.
3. Teste de fumaça das ações: [CONEXOES §3.4](../CONEXOES.md).

---

## IA-3b — Ajustes depois do primeiro teste real (PR #21)

**Data:** 07/12/2026 · **Migração:** `20261212000004_ia3b_trusted_oauth_consent.sql`

O primeiro teste com o Claude, na homologação, mostrou três problemas. O responsável decidiu cada um.

1. **Coordenação recusada pelo assistente.**
   - Causa: o servidor OAuth do Supabase entrega ao assistente um token `aal1`, mesmo quando a autorização é dada com a verificação em duas etapas. A documentação só mostra exemplos com `aal1`.
   - Decisão: "confiar na autorização".
   - O que foi feito:
     - `/oauth/consentir` registra o consentimento numa sessão **direta** em `aal2` (`ai_register_consent`);
     - a função `mcp` vincula a **primeira** sessão OAuth do mesmo assistente nos 10 minutos seguintes (`ai_bind_session`);
     - `session_aal()` vale `aal2` para essa sessão por até 30 dias.
   - Teste: pgTAP `033` (20 testes).
2. **Assistente dentro do app.**
   - Decisão: um botão que abre o assistente da pessoa, com custo zero. A especificação deixou o chat embutido com chave de API fora por custo e privacidade.
   - O que foi feito: o botão flutuante "Perguntar à IA", só para quem tem um laboratório com o recurso ligado. A pessoa escreve ou dita pela voz (reconhecimento de fala do navegador) e abre o Claude ou o ChatGPT com a pergunta pronta.
3. **Endereço do conector com "Copiar"** na tela do laboratório.

---

## IA-4 — Agenda Google e Google Meet

**Data:** 07/12/2026 · **Branch:** `fase-2a-ia-4-conexoes` · **Migração:** `20261213000001_ia4_google_calendar.sql` · **ESPEC-IA:** A2, A4 e Bloco B, **só Google** (decisão do responsável)

### O que foi feito
- **Conexões (A2):**
  - `external_connections`, sem grants, com o refresh token cifrado (AES-GCM, `CONEXOES_CHAVE`);
  - `my_connections()`, que nunca devolve tokens;
  - `disconnect_connection`.
- **`conexoes-oauth` (A4):**
  - `iniciar` monta o consentimento do Google com PKCE, `access_type=offline`, `prompt=consent` e `include_granted_scopes`. O `state` vai **cifrado** com AES-GCM e vale 10 minutos.
  - `retorno` troca o código, recusa a conexão se faltar o escopo da agenda, cifra o refresh token e volta para `/perfil?conexao=ok|recusado|erro`.
  - `desconectar` revoga no Google e apaga o token.
- **Reuniões (B2):**
  - `call_provider` (`NONE`, `LINK`, `GOOGLE_MEET`, `TEAMS`) e `send_invites`;
  - `create_agenda_event` recusa Meet sem agenda Google, Teams (ainda) e `LINK` sem URL.
- **Fila e espelhos:**
  - `agenda_sync_outbox`, preenchida por gatilho (UPSERT na criação, CANCEL no cancelamento), e `agenda_event_mirrors`, ambas sem grants;
  - funções do carteiro só para o service role;
  - `my_event_sync_status` e `retry_agenda_sync`.
- **Carteiro `agenda-sync` (B3):**
  - cria o evento no Google Agenda de quem marcou, com os participantes convidados, `conferenceDataVersion=1` e `createRequest` do Meet;
  - grava o link do Meet de volta;
  - cancela com `DELETE`;
  - é idempotente (o id no Google é o uuid da reunião; 409 vira atualização);
  - recua em 1 minuto, 5, 30, 2 horas e 12 horas;
  - em `invalid_grant`, marca a conexão como `PRECISA_RECONECTAR`;
  - o `pg_cron` a cada 10 minutos é opcional (`CONEXOES.md` §4.3).
- **Assistente:** `propor_reuniao` aceita `chamada: "meet"`, e a `mcp` chama o carteiro depois de uma ação confirmada.
- **Telas (B4):**
  - Meu perfil → Conexões → **Agenda Google** (conectar com consentimento curto, reconectar, desconectar);
  - na criação de reunião, o grupo **Chamada** (Nenhuma, Colar link, Google Meet, Microsoft Teams), com as opções indisponíveis desabilitadas e o motivo, mais "Enviar convite por e-mail aos participantes".
- **Documentos:**
  - Privacidade §3 e Termos §4 dizem o que vai para o Google;
  - `CONEXOES.md` §4 traz o roteiro do Google Cloud, os secrets, o pg_cron e o teste de fumaça;
  - a skill foi atualizada para o Meet.

### Ficou de fora (e por quê)
- **Login com Google (A1):** não foi pedido, e pesaria no `/entrar`, que está a 0,5 kB do teto.
- **Microsoft, Outlook e Teams:** decisão do responsável: depois, numa etapa própria.
- **Selo do espelho na tela da reunião** ("No seu Google Agenda", "tentar de novo"): a RPC existe (`my_event_sync_status`, `retry_agenda_sync`), mas a tela fica para a próxima etapa.

### Desvios da ESPEC
| ESPEC | Feito | Por quê |
|---|---|---|
| `token_ciphertext bytea` | `text` (base64) | O PostgREST serializa `bytea` como texto hex; em base64, o cofre lê e grava sem conversão |
| `state` assinado com HMAC | `state` **cifrado** com AES-GCM | O AES-GCM já garante a integridade e esconde o verificador PKCE que vai dentro dele |

### Testes
| Conjunto | Resultado |
|---|---|
| pgTAP `034` | ✅ 31. Cobre: T-CX-A02; B01 (recusas e chamadas antigas); B02 (gatilho); B03 (tabelas e funções fechadas); B04 (convidados por e-mail, nada de plano, link de volta); B06 (reserva); B07 (recuo, ERRO depois de 5, `invalid_grant`); o assistente com Meet; desconectar |
| pgTAP, suíte inteira | ✅ 26 arquivos, 1.079 testes, nenhuma falha |
| Deno | ✅ 55. O carteiro com Google simulado (Meet, 409 vira atualização, PATCH com espelho, cancelamento, `invalid_grant`, Meet pendente, sem conexão) e a conexão (PKCE, troca, token cifrado, `state` adulterado ou vencido, escopo desmarcado, desconectar) |
| Vitest | ✅ 232 (T-CX-B08: Meet e Teams desabilitados com o motivo; cartão Google) |

### JS de `/entrar`
179,5 kB, abaixo do teto de 180.

### O que fica para você na nuvem
1. Google Cloud e secrets do Supabase: `CONEXOES.md` §4.1 e §4.2.
2. Autorizar a aplicação de `20261213000001` na homologação e a publicação das funções.
3. Opcional: ligar o pg_cron (§4.3).
4. Teste de fumaça (§4.4).

---

## IA-4b — Avisos de reunião e selo do Google (pedido do responsável depois do teste real)

**Data:** 07/12/2026 · **Migração:** `20261213000002_ia4b_meeting_notices.sql`

O teste real confirmou o ciclo inteiro: reunião marcada no app → Google Agenda → link do Meet de volta no app. Também mostrou duas lacunas:
- o Google não avisa quem cria o evento;
- o app não avisava os convidados.

O que foi feito:
- **Aviso aos convidados**, no sininho:
  - ao marcar, "Fulano marcou uma reunião com você: título", com dia, hora (no fuso do laboratório) e o tipo de chamada;
  - ao cancelar, "Reunião cancelada".
  - Quem marcou não recebe. O e-mail continua desligado (decisão da 2A).
  - A notificação abre a Agenda no dia da reunião (`/agenda?dia=AAAA-MM-DD`).
- **Selo do envio ao Google** na reunião, só para quem marcou:
  - "No seu Google Agenda";
  - "Enviando ao Google Agenda…", que se atualiza a cada 5 s;
  - "Não foi possível enviar ao Google", com **Tentar de novo**.
  - Usa `my_events_sync_status` (várias reuniões de uma vez) e `retry_agenda_sync`.
- **Correção do carteiro (PR #23):** a `agenda-sync` não respondia ao preflight de CORS, e o navegador bloqueava a chamada logo depois de criar a reunião. Corrigido e publicado na homologação.

Testes:
- pgTAP `035`: 6 testes. A suíte inteira tem 27 arquivos e 1.087 testes, nenhuma falha.
- Vitest: abrir no dia; selo; tentar de novo.

---

## IA-4c — Convite do projeto por e-mail, pelo Gmail de quem convida

**Data:** 07/12/2026 · **Migração:** `20261213000003_ia4c_invite_email.sql`

**Pedido do responsável:** enviar o convite direto de dentro do app. **Decisão:** a mensagem sai pelo Gmail da própria coordenação, com custo zero, sem domínio próprio e sem cair no spam. Não há serviço de e-mail do app.

O que foi feito:
- **`prepare_invite_email`**, que roda com o token da própria pessoa:
  - confere `is_project_coordinator` (com `aal2`);
  - confere que o convite vale;
  - aplica o limite de 20 por vez e 100 por dia;
  - grava no `audit_log` só o convite e a quantidade.
- **`conexoes-oauth`:**
  - rota `enviar-convite`, que manda uma mensagem por destinatário pela API do Gmail (MIME UTF-8);
  - `iniciar` aceita `gmail: true` (pede o escopo `gmail.send` só quando a coordenação quer enviar convites) e `volta` (a página do app para onde voltar). O `volta` é validado: só caminhos do próprio app.
- **Tela:** "Enviar por e-mail" na lista de convites e no convite recém-gerado. A pessoa cola a lista de e-mails e vê o resultado (enviados, falhas, recusados). Se o Gmail ainda não foi permitido, aparece o botão "Permitir envio pelo Gmail".

Testes:
- pgTAP `036`: 8 testes.
- Deno: 62 no total (envio, sem permissão, recusa do banco, texto, volta segura).
- Vitest: 235.

Na nuvem: ativar a **Gmail API** e acrescentar o escopo `gmail.send` no Google Cloud (CONEXOES §4.3b); depois, aplicar a migração e publicar as funções.

---

## Plano já em andamento (pedido do responsável, 07/12/2026)

**Problema:** um plano que começou antes do lab-manager nascia com os prazos passados atrasados e com o avanço das atividades em 0%, o que prejudicava o bolsista.

**Decisões do responsável:**
- quem ajusta é quem supervisiona o plano (orientação designada ou coordenação/vice), nunca o próprio bolsista nem o co-responsável;
- o avanço declarado **conta** no progresso, com um selo próprio.

**Migração:** `20261213000004_plano_em_andamento.sql`.
- **"Acompanhar a partir de"** (`set_plan_follow_from`):
  - os prazos anteriores à data, **sem relatório**, deixam de existir. Assim, nenhuma conta de atraso os vê: grade, notificações, métricas, assistente.
  - `plan_adoptions` guarda a data, quantos prazos ficaram de fora, a justificativa, quem e quando.
  - Voltar a data recria os prazos daquele trecho.
- **Avanço anterior por atividade** (`set_activity_baselines`, só atividades sem subatividades):
  - `activity_progress.validated_progress` passa a ser o maior entre o declarado e o validado por relatório;
  - a coluna nova `baseline_progress` alimenta o selo "declarado na adesão".
- **Auditoria:** os dois ajustes vão para o `audit_log` (`PLANO_EM_ANDAMENTO` e `AVANCO_ANTERIOR`).

**Telas:**
- Na homologação: "Este plano já estava em andamento antes do lab-manager", com a data e a justificativa. A prévia mostra quantos prazos serão cobrados e quantos foram dispensados.
- No plano, seção Relatórios:
  - a nota "Acompanhado no lab-manager desde…", visível para todos;
  - os botões "Plano já em andamento" e "Registrar avanço anterior", só para quem supervisiona.
- Nas barras de progresso (plano e Início): "inclui X% declarado na adesão".

**Testes:**
- pgTAP `037`: 15 testes.
- Suíte inteira: 29 arquivos, 1.110 testes, nenhuma falha. O desempenho continua dentro do limite.
- Vitest: 242.

### O bolsista pede o registro do próprio avanço (`20261213000005`)

**Pedido do responsável:** o próprio bolsista registra o que já fez, e isso vai para homologação.

O fluxo:
- **O bolsista**, ou um co-responsável do plano, usa o botão **"Registrar avanço"**: informa o % de cada atividade e conta o que fez (`request_activity_baselines`).
  - Há um pedido pendente por plano; um novo substitui o anterior.
  - Quem supervisiona recebe o aviso "… pediu para registrar o avanço já feito".
- **A orientação ou a coordenação**, nunca o próprio bolsista, vê o pedido no plano e decide (`decide_baseline_request`):
  - **Homologar** grava os valores como avanço declarado, que conta no progresso com o selo;
  - **Recusar** exige um motivo, que o bolsista recebe.
- **Auditoria:** tudo vai para o `audit_log` (`AVANCO_PEDIDO`, `AVANCO_HOMOLOGADO` e `AVANCO_RECUSADO`).

**Testes:**
- pgTAP `038`: 12 testes.
- Suíte inteira: 30 arquivos, 1.122 testes, nenhuma falha.
- Vitest: 245.


## Refinos visuais (pedido do responsável, 08/12/2026)

**Pedido do responsável:** adaptar à identidade do lab-manager dez referências de interação da React Bits (Dock, Stepper, Shredder, BranchedMenu, SwipeToast, StatusMark, GlideSelect, SwipeRow, CodeSlots e WarmTooltip), com ideias próprias onde couber.

Nenhuma dependência nova: as referências usavam `motion` e `@hugeicons`, e tudo foi refeito com CSS, Web Animations, os ícones Phosphor e os tokens do tema. Com `prefers-reduced-motion`, nada se move, e o que é animado por script consulta `lib/movimento.ts`.

| Referência | Onde entrou |
|---|---|
| SwipeToast | Aviso flutuante (`PilhaDeAvisos`): pavio pêssego com o tempo restante; pausa com o mouse em cima, com o foco dentro, durante o arraste e com a aba escondida; deslizar para baixo dispensa, com peteleco; Esc fecha. Só é baixado no primeiro aviso. |
| CodeSlots | Código de 6 números do 2FA (`CampoDeCodigo`), em 3 + 3 casas, no login, no cadastro e no perfil. Por baixo continua um campo só, com colar, preenchimento automático e leitor de tela. Completar as casas envia o código no login e no cadastro (no perfil, desativar continua no botão). Um código recusado escorre e o campo esvazia. |
| StatusMark | `MarcaDeConclusao`: o anel tracejado se funde e o visto se desenha. Usada em concluir tarefa (com o título riscado aos poucos), no selo do Google Agenda (gira enquanto envia) e nas partes do editor do plano. |
| Stepper | Editor do plano: número em anel que vira visto quando a parte fica completa; destaque que desliza entre as partes; a parte nova entra pelo lado da navegação. |
| GlideSelect | Pílula de realce que desliza nos menus (`Menu`), menu que cresce do canto do botão e sublinhado que desliza nas abas (`Tabs`), com um gancho comum, `useIndicador`. |
| WarmTooltip | `dica()`: dicas dos ícones da barra lateral recolhida e do trilho. A primeira espera 400 ms; as seguintes abrem na hora e deslizam. A camada é `aria-hidden`, porque o botão já tem nome. |
| Dock | Barra inferior do celular: traço pêssego que desliza, pulinho do ícone ao tocar, contador que pulsa quando sobe. A barra lateral e o trilho também ganharam o destaque deslizante. |
| BranchedMenu | `Sumario` em galhos na página do plano (telas ≥ 1440 px): o traço corre até a seção em leitura e acompanha a rolagem; mostra só as seções presentes. |
| Shredder | `lib/picote.ts`: depois de uma exclusão confirmada que deu certo, o item desce por uma fenda e cai em tiras. Vale para demanda, aviso, tarefa, comentário, anexo e currículo. O gesto de arrastar para excluir não foi adotado: a confirmação continua. |
| SwipeRow | `LinhaDeslizavel`: nas notificações, no toque, deslizar para a esquerda marca como lida. O botão "Marcar como lida" continua para mouse e teclado. |

**Pacote de /entrar (T-UI-13):** caiu de 179,6 para 174,7 kB de JS. A `NaoEncontradaPage` e o `FeedbackDialog`, que estão na carga inicial, importavam o índice `components/index.ts`, e isso levava todos os componentes da área logada para /entrar. Agora eles importam por caminho direto. CSS inicial: 14,3 kB (teto 20).

**Testes:**
- Vitest: 254, com 9 novos em `refinos.test.tsx`.
- E2E: os passos de 2FA deixaram de clicar em "Confirmar", porque completar o código já envia.

### Segunda rodada: interações (pedido do responsável, 08/12/2026)

**Pedido do responsável:** a interface estava "parada" ao apertar, ao passar o mouse e ao trocar de aba.

O critério foi a frequência de uso. O que se usa toda hora tem movimento curto, até 260 ms; o que é raro pode ser mais caprichado.

| Onde | O que acontece |
|---|---|
| Botões, botões de ícone, itens da barra lateral e do trilho | Afundam um pouco ao apertar (0,97, 0,9 e 0,98), menos os desativados. |
| Troca de página | Cabeçalho e conteúdo sobem 6 px enquanto aparecem (`animacao-pagina`). |
| Abas | O conteúdo da aba nova entra pelo lado da aba escolhida, junto com o sublinhado que desliza. |
| Diálogos e folhas | Ao fechar, refazem o caminho da entrada: a folha desce, a lateral volta à direita, o central esmaece. Quem anima é uma cópia visual (`aria-hidden`, inerte); o diálogo de verdade fecha na hora, então a página responde e o foco volta sem esperar a animação (o E2E do Gantt pegou o bloqueio da primeira versão). |
| Listas (recursos, notificações, Minhas tarefas) | Os primeiros 8 itens entram em cascata, com 30 ms entre eles. |
| Cartão do quadro de tarefas | Sobe 2 px com sombra no hover. |
| Linha de lista | Escurece ao toque. |
| Interruptor | O botão passa com um pequeno quique e se alonga ao apertar. |
| Barra de progresso | Enche a partir do zero e anda quando o valor muda. |
| Esqueletos de carregamento | Respiram. |
| `details` | Abre deslizando, nos navegadores que animam até `height: auto`. |

Com `prefers-reduced-motion`, tudo fica parado (T-UI-11). Os testes de telas e o axe dos E2E esperam as animações finitas terminarem antes de medir.

**Medições:**
- /entrar: 175,4 kB de JS e 14,8 kB de CSS.
- Vitest: 254.

### Correções a partir da avaliação dos robôs (08/12/2026)

Os robôs da simulação mediram estes problemas na homologação, nas primeiras sessões do Laboratório Robô Alfa:

| Achado medido | Correção |
|---|---|
| A consulta de planos (`work_plans`) levava 3,9 s na tela inicial da coordenação. A lista carregava todos os planos com o conteúdo inteiro, e o RLS conferia cada linha aninhada | `useVisiblePlans` passa a trazer só o **resumo** (meta, título, vigência, equipe). O "Relatório da vez" e o "Plano em edição" buscam o plano completo, um de cada vez, com esqueleto enquanto carregam. |
| Do "Entrar" até o início pronto: 4,5 a 8 s | Ao enviar o login, a área logada e a tela inicial começam a baixar em paralelo com o pedido. |
| No celular, "Notificações" só pela folha "Mais" | Sino com contador no topo do celular. |
| No celular, "Tarefas" do plano escondido em "Mais ações" | Novo `atalhos` no `PageHeader`: ações de uso diário que ficam à vista também no celular. "Tarefas" é o primeiro. |
| A página do plano "pulava" enquanto carregava | A seção "Relatórios" reserva o lugar com um esqueleto enquanto os prazos carregam. Antes, ela aparecia depois e empurrava o plano para baixo. |

/entrar: 175,4 kB de JS. Os robôs medem de novo a cada rodada, e a comparação entra no painel de avaliação.
