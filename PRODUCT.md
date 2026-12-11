# Product

<!-- impeccable:product-schema 1 -->

> Fonte: `docs/prompts/PROMPT-FASE-1D.md` (seções 0, 1, 3 e 4), `README.md` e `docs/PILOTO.md`.
> O usuário definiu na especificação que o `init` deve ser respondido com as seções 3 e 4; não houve entrevista separada.

## Platform

web

## Users

- **Bolsista (pesquisador):** iniciação científica, mestrado, doutorado e pós-doutorado. Escreve o plano de trabalho uma vez e o relatório semanal toda semana, quase sempre **no celular**, entre aulas ou no ônibus. Meta: relatório em até 3 minutos.
- **Orientador e revisor do projeto:** valida, pede ajuste ou sinaliza desvio de escopo nos relatórios de quem acompanha; revisa no **computador**.
- **Coordenação e vice-coordenação do laboratório:** homologa planos, aprova membros, gera convites (inclusive QR code para turmas), acompanha as métricas do piloto.
- **Administrador da plataforma:** acompanha uso do banco e do bucket, opiniões e erros, sem ler conteúdo de relatórios.

Uma mesma pessoa pode ter vários papéis em vários laboratórios.

## Product Purpose

Planos de trabalho, relatórios semanais e revisão num só caderno de laboratório. O app existe para substituir planilhas e e-mails dispersos por um registro contínuo, verificável e com prazos claros. Sucesso no piloto: relatórios entregues no prazo, tempo de preenchimento baixo, revisão em até 72 h e baixa desistência no cadastro do plano.

## Positioning

Ferramenta acadêmica brasileira, gratuita para operar (Supabase e Vercel no plano gratuito), com regras de prazo calculadas por um motor determinístico em Python e autorização feita no banco (RLS). Não é um gerenciador de tarefas genérico: o objeto central é o plano de trabalho em 6 partes e a grade de prazos que ele gera.

## Operating Context

- Laboratórios de engenharia (piloto na UFPA, fuso de Belém), com até ~150 bolsistas e 40 por laboratório.
- Ciclo: convite → cadastro → plano (6 partes) → homologação → prazos semanais → relatório → revisão.
- Wi-Fi de turma e 4G lento são comuns; o primeiro acesso costuma ser por QR code em sala.

## Capabilities and Constraints

- Português do Brasil, "você", datas no fuso do laboratório.
- Nenhuma regra de negócio, RPC ou política do banco muda na Fase 1D.
- LGPD: nada de serviços de terceiros que recebam o IP do usuário sem necessidade (por isso as fontes são hospedadas no próprio app).
- Orçamento: JS inicial de `/entrar` ≤ 180 kB gzip, CSS ≤ 20 kB gzip, fontes ≤ 120 kB.
- Poder da coordenação (Fase 2B, H1; muda a regra de fundação): coordenação e vice criam planos para membros ou para quem ainda não tem conta (convite pessoal ligado ao plano), editam qualquer plano do laboratório em qualquer situação, homologam o plano que criaram, corrigem relatórios e evidências (mesmo validados) e o perfil acadêmico de membros. Toda mudança pede motivo, guarda a versão anterior, vai para o `audit_log` e avisa a pessoa; num plano homologado, o bolsista dá ciência (não precisa concordar). "Ninguém aprova o próprio plano" continua: a coordenação não age como coordenação no plano em que ela é responsável ou co-responsável, e bolsista, orientador e revisor seguem como antes. A coordenação nunca altera senha, e-mail de login, 2FA ou mensagens de outras pessoas, nem dados de outro laboratório; o assistente de IA não ganha nenhuma dessas ações.
- Vários laboratórios (Fase 2B, H2): uma pessoa pode ter planos em mais de um projeto e laboratório, e papéis diferentes em cada um. Papel de colaborador(a): tarefas, demandas, agenda e avisos, sem plano nem relatório, fora do semáforo e das métricas do piloto. Seletor de laboratório no topo da navegação ("Todos" ou um), lembrado no aparelho.
- Atividades fora do plano (Fase 2B, H3): tarefa no nível do laboratório, sem projeto ("Atividades do laboratório"), atribuída a qualquer membro ativo pela coordenação e pela vice, ou pelo orientador aos orientandos. "Atribuir atividade" escolhe entre tarefa e demanda. Concluir não é entrega.
- Avisos por e-mail (Fase 2B, H5): todo aviso do app pode chegar por e-mail (Brevo, 300 por dia no plano gratuito), na hora, no resumo diário das 7h ou só no app, por escolha da pessoa e por tipo; descadastro de um clique. Nenhum e-mail leva valor de bolsa nem texto de relatório.
- Mensagens diretas (Fase 2B, H4): conversa de duas pessoas dentro de um laboratório, em texto puro com anexo opcional. Coordenação, vice e orientação falam com todos; pesquisador com pesquisador só com o interruptor do laboratório ligado (vem desligado). Só as duas pessoas leem: a coordenação não lê conversas de que não participa, e o assistente de IA não lê nenhuma. O aviso e o e-mail de mensagem nova dizem só quem escreveu. Quem sai do laboratório vira "Ex-membro".
- Logo e banner do laboratório (Fase 2B, H6): a coordenação e a vice enviam o logo (quadrado, mostrado redondo) e o banner (4:1), recortados no navegador e convertidos para WebP. Eles aparecem na página do laboratório, no seletor de laboratório, no convite, no relatório geral e nos e-mails. Sem imagem, o app usa a cor de destaque e as iniciais.
- Paletas de cores (Fase 2B, H7): oito paletas prontas na proporção 60/30/10 (base, principal e destaque), escolhidas em Meu perfil → Aparência (guardadas no perfil, junto com o tema) ou pela coordenação para o laboratório. O app gera os tokens do claro e do escuro e ajusta a luminosidade até passar no contraste; as cores de situação não mudam. "Sugerir paleta a partir da imagem" propõe uma paleta a partir da foto ou do logo, no navegador.
- Ajuda em cada parte (Fase 2B, H8): botão "?" ao lado do título das partes principais, com o que é, como usar (2 a 4 passos, com o texto da coordenação quando muda) e o link para a seção do manual. Os textos ficam num só arquivo (`features/ajuda/textosDeAjuda.ts`) e são carregados só quando alguém abre.
- Acesso (Fase 2B, H0): e-mail e senha ou Google (só identidade). Com a verificação em duas etapas, o código é pedido uma vez por aparelho a cada 30 dias (aparelho confiável, revogável em Segurança); gerar códigos de recuperação e autorizar um assistente de IA sempre pedem o código. O assistente de IA nunca herda a confiança do aparelho.

## Brand Commitments

- Nome: `lab-manager` (constante `APP_NAME`, pode mudar).
- Três cores definidas pelo usuário, proporção 60/30/10: branco gelo (fundo), petróleo profundo (estrutura, texto, ações), pêssego suave ("sua vez").
- Interface técnica, calma e premium; um instrumento sério de laboratório.

## Evidence on Hand

- Não há depoimentos, clientes ou números reais publicáveis. Telas de exemplo usam dados simulados (`frontend/tests/visual/fixtures`), sem números perfeitos nem nomes genéricos.

## Product Principles

1. Não disputar atenção que não foi conquistada: uma coisa principal por tela.
2. Estrutura antes de enfeite.
3. Dado é texto sério: datas num formato só, unidades escritas.
4. "Sua vez" é sagrado: o que pede ação desta pessoa agora fica evidente.
5. Celular primeiro para quem relata, tela grande primeiro para quem revisa.

## Accessibility & Inclusion

WCAG 2.2 nível AA (checklist da seção 8 da especificação), incluindo foco visível não coberto por barras fixas, alvos de 44 px, alternativa ao arraste, `prefers-reduced-motion` e tema escuro.
