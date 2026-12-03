# Auditoria — agenda, demandas, avisos e planos compartilhados

**Data:** 03/12/2026 · **Base auditada:** `agenda-planos-compartilhados` em `2c3e68e` · **Correções:** commit do auditor na mesma branch

## Veredito

A funcionalidade está bem construída:
- as tabelas novas só recebem escrita por RPC;
- as regras de quem cria demandas, avisos e eventos respeitam o laboratório e o projeto;
- o frontend passa limpo (155 testes, lint, tipos, formatação, build).

Mas a migração **não aplicava**: o banco recusava a linha 43. Encontrei também duas falhas de permissão. As três foram corrigidas no próprio arquivo da migração, que ainda não tinha sido aplicado em nenhum ambiente.

## Achados e correções

| # | Gravidade | Achado | Correção |
|---|---|---|---|
| G1 | **Bloqueante** | `is_plan_assignee(p_user uuid default (select auth.uid()))`: o PostgreSQL não aceita subconsulta como valor padrão de parâmetro. A migração parava aí, no emulador e no Supabase real, e a suíte do banco nunca chegou a rodar com ela | Valor padrão `null` e `coalesce(p_user, auth.uid())` no corpo |
| G2 | **Média** | Um co-encarregado **removido do projeto** continuava co-encarregado: via o plano e podia enviar relatórios e imagens por ele. O mesmo valia para quem virava revisor | Trigger `cleanup_plan_members_on_membership_change`: quem deixa de ser pesquisador ativo do projeto sai da equipe dos planos e das atividades desse projeto |
| G3 | Baixa | A política `report_reviews_insert` foi reescrita sem a condição "relatório em SUBMITTED" (da Fase 1B). O trigger da auditoria 1B ainda barrava, mas a política voltou a ser a primeira barreira, como era | Condição restaurada |

## Conferências que passaram

- **Supervisão:** com a carga de 150 bolsistas mais 147 co-encarregados e orientadores de co-encarregados, `supervised_plan_ids()` e `can_supervise_plan()` liberam exatamente os mesmos planos para os 186 usuários.
- **Nenhum encarregado supervisiona o próprio plano**, nem como revisor nem como orientador.
- **Banco (PostgreSQL 16 emulado):** 13 arquivos, **700 testes, PASS** (inclui `012_agenda_audit.test.sql`, com 8 testes novos).
- **Desempenho com a carga:** todas as consultas ≤ 33 ms (limite: 150 ms).

## Decisão de produto em aberto

Hoje o dono do plano adiciona um colega como co-encarregado **sem que o colega aceite**. O plano passa a aparecer em "Meus planos" e na agenda dessa pessoa, com prazos de relatório. Funciona, mas vale decidir se a coordenação deve aprovar ou se o colega deve aceitar.
