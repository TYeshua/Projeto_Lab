import { DocumentoLegal, LinkDoDocumento } from './DocumentoLegal';

/** B4: Política de privacidade pública (versão 2027-02) em linguagem simples. */
export function PrivacyPage() {
  return (
    <DocumentoLegal
      titulo="Política de privacidade"
      secoes={[
        {
          id: 'dados-coletados',
          titulo: '1. Dados pessoais e acadêmicos coletados',
          conteudo: (
            <>
              <p>
                Guardamos apenas o necessário para acompanhar as atividades do laboratório: nome
                completo, e-mail, nível acadêmico, planos de trabalho, relatórios periódicos e
                imagens de evidência enviadas por você.
              </p>
              <p className="mt-3">
                São opcionais, e só existem se você mesmo(a) informar no perfil: matrícula e
                universidade ou órgão de vínculo; foto de perfil; links de currículo (Lattes, ORCID
                e outros) e currículos em PDF.
              </p>
              <p className="mt-3">
                Se você ativar a verificação em duas etapas, o Supabase guarda a chave do aplicativo
                autenticador, e nós guardamos só uma impressão (hash) dos códigos de recuperação,
                nunca os códigos. Ativação, remoção e uso de código de recuperação ficam registrados
                no histórico de auditoria. Se você marcar um aparelho como confiável, guardamos o
                nome do navegador e do sistema (como “Chrome no Windows”), as datas de uso e uma
                impressão (hash) do segredo que fica no aparelho; o segredo em si fica só nele.
                Entrando com o Google, recebemos apenas seu nome e e-mail.
              </p>
            </>
          ),
        },
        {
          id: 'acesso',
          titulo: '2. Acesso por papel no laboratório',
          conteudo: (
            <>
              <p>
                Cada laboratório é isolado dos demais. Pesquisadores veem apenas seus próprios
                registros; orientadores veem apenas seus orientandos; supervisores veem apenas os
                projetos em que foram adicionados; coordenação e vice-coordenação veem apenas o
                próprio laboratório.
              </p>
              <p className="mt-3">
                A matrícula e o órgão de vínculo são vistos só por você e pela coordenação e
                vice-coordenação dos laboratórios em que você tem ou teve vínculo. A foto e os
                currículos são vistos por quem participa do mesmo laboratório que você (colegas,
                orientação, revisão e coordenação). Arquivos ficam em áreas privadas e abrem por
                links temporários.
              </p>
              <p className="mt-3">
                Bolsas: a coordenação registra agência, modalidade, prazo e valor mensal da bolsa
                vinculada ao plano. Você e quem orienta você veem agência, modalidade e prazo; o
                valor é visto só pela coordenação e pela vice-coordenação.
              </p>
              <p className="mt-3">
                Banco de egressos: quando você sai de um projeto, a coordenação registra a data, o
                motivo e uma observação. Ela continua vendo seu nome, o período, o motivo, seus
                planos e relatórios validados e seus currículos. Seu e-mail só aparece se você
                marcar “Manter meu contato no banco de egressos” em Meu perfil, e você pode
                desmarcar a qualquer momento.
              </p>
              <p className="mt-3">
                Tarefas: os quadros de tarefas do projeto e do plano guardam título, notas, datas,
                responsáveis, rótulos, lista de verificação, comentários e anexos (PDF ou imagem de
                até 5 MB, em área privada, aberta por link temporário). As tarefas de um plano são
                vistas por quem vê o plano; as do projeto, por quem participa dele; quem é
                responsável por uma tarefa vê aquela tarefa, sem passar a ver o plano. A atribuição
                e a remoção de responsáveis e a exclusão de tarefas ficam no histórico de auditoria.
                Concluir uma tarefa não conta como entrega no acompanhamento do plano.
              </p>
              <p className="mt-3">
                Notificações: o app guarda, para cada pessoa, avisos sobre os próprios prazos,
                revisões que ela acompanha, bolsas que ela já vê, planos devolvidos, tarefas
                atribuídas e menções em comentários de tarefa (quem mencionou fica registrado à
                parte do texto). Só a própria pessoa lê as suas notificações. Avisos de bolsa nunca
                trazem valor. Cópia por e-mail, só como a pessoa escolher (seção 4).
              </p>
              <p className="mt-3">
                Mensagens diretas: conversas de duas pessoas dentro de um laboratório, com texto e
                anexos (PDF ou imagem de até 5 MB, em área privada). Só as duas pessoas da conversa
                leem; a coordenação não lê conversas de que não participa, e o mantenedor não as lê
                pelo painel. Quem sai do laboratório deixa de ver as conversas dele e aparece como
                “Ex-membro” para a outra pessoa. As mensagens ficam guardadas enquanto o laboratório
                existir. O aviso e o e-mail de mensagem nova dizem só quem escreveu, nunca o texto.
              </p>
              <p className="mt-3">
                Logo e banner do laboratório: enviados pela coordenação, ficam em área privada e são
                vistos pelas pessoas do laboratório e por quem pediu entrada por convite. O logo vai
                também, pequeno, nos e-mails de aviso.
              </p>
              <p className="mt-3">
                Modo teste: quem liga o Modo teste ganha um laboratório de teste com duas contas de
                teste e pessoas fictícias. O que for feito nele fica guardado só até o prazo
                escolhido (de 3 a 30 dias, prorrogável até 60) e então é apagado: o laboratório, as
                contas de teste, os arquivos e o histórico, que guarda só as contagens. Os e-mails
                destinados às contas de teste vão para o e-mail de quem ligou o teste, com [Teste]
                no assunto, e as pessoas fictícias não recebem nada. Quem for convidado para um
                laboratório de teste é avisado quando ele for apagado, e nada dessa pessoa fora dele
                muda.
              </p>
              <p className="mt-3">
                Agenda assinada: se você gerar o link da sua agenda (Meu perfil → Conexões), quem
                tiver o link vê os seus compromissos, prazos, demandas e tarefas com data, com
                título, horário, local, link da chamada e laboratório. Guardamos só uma impressão
                (hash) do link e a última vez que ele foi lido. Você troca ou desliga o link quando
                quiser.
              </p>
              <p className="mt-3">
                Relatório geral: quem pode ver o seu plano (você, quem orienta você, a revisão do
                projeto e a coordenação) pode gerar um relatório geral para imprimir ou salvar em
                PDF. Ele reúne só o que essa pessoa já vê no aplicativo: o plano, os relatórios
                validados com imagens e comentários de revisão. A bolsa entra só para quem já a vê
                (você, quem orienta você e a coordenação), e o valor só no relatório gerado pela
                coordenação. Cada geração fica no histórico de auditoria, com quem gerou e a data
                final escolhida. O PDF salvo fica com quem o gerou, fora do aplicativo.
              </p>
            </>
          ),
        },
        {
          id: 'assistentes',
          titulo: '3. Assistentes de IA externos e agendas conectadas',
          conteudo: (
            <>
              <p>
                Você pode ligar o lab-manager a um assistente de IA seu (Claude, ChatGPT), em Meu
                perfil → Assistentes de IA. O lab-manager não usa nenhum modelo de IA próprio: o
                assistente é seu, no plano que você tem com a empresa da IA. Só funciona nos
                laboratórios em que a coordenação ligou o recurso (ele vem desligado), e só depois
                de você autorizar na tela de consentimento.
              </p>
              <p className="mt-3">
                O assistente lê, em seu nome e com as suas permissões no app: seu nome, nível e
                laboratórios; suas demandas, tarefas, agenda, avisos e notificações; o nome, o nível
                e o laboratório de pessoas que você já vê; e, para quem orienta, revisa ou coordena,
                o andamento dos planos acompanhados e os relatórios esperando revisão. O que o
                assistente ler passa a seguir também os termos e a política da empresa da IA. Planos
                gratuitos dessas IAs podem usar conversas para treinar modelos.
              </p>
              <p className="mt-3">
                O assistente <strong className="font-semibold">nunca</strong> recebe: e-mail,
                telefone, fotos, currículo ou Lattes de outras pessoas; valores de bolsa; dados de
                saúde ou motivos de saída de membros; anexos de tarefas e imagens de relatórios;
                mensagens diretas e os avisos delas; e dados de laboratórios com o recurso
                desligado. Ele também não aprova, devolve nem envia relatórios e planos, e não mexe
                em membros, convites ou papéis. Ações como marcar ou cancelar as suas reuniões,
                criar demandas e mudar a situação de demandas e tarefas só acontecem depois de o
                assistente mostrar um resumo e você confirmar, e ficam registradas como feitas pelo
                assistente.
              </p>
              <p className="mt-3">
                Cada consulta do assistente fica no histórico de auditoria com o nome da ferramenta,
                o assistente que consultou e quantos itens voltaram, sem o texto da sua pergunta. Há
                limites de 300 consultas e 20 ações por dia. Você revoga o acesso quando quiser, em
                Meu perfil → Assistentes de IA, e a coordenação pode desligar o recurso no
                laboratório.
              </p>
              <p className="mt-3">
                Agenda Google conectada: se você conectar a sua agenda Google (Meu perfil →
                Conexões), as reuniões que você marcar vão para o seu Google Agenda com título,
                pauta, horário, local, link da chamada e o e-mail dos participantes, que recebem o
                convite do Google. O lab-manager guarda o e-mail da conta conectada e uma chave de
                acesso cifrada, nunca a sua senha do Google, e não lê seus outros eventos. Dados de
                planos e relatórios não vão para o Google. Você desconecta quando quiser, e a chave
                é apagada e revogada no Google. Outlook e Teams chegam numa próxima etapa. Se a
                coordenação enviar convites de projeto pelo Gmail dela, o e-mail de quem é convidado
                serve só para enviar a mensagem: o lab-manager não o guarda.
              </p>
            </>
          ),
        },
        {
          id: 'armazenamento',
          titulo: '4. Armazenamento e diagnóstico de problemas',
          conteudo: (
            <p>
              O banco de dados e o armazenamento de imagens ficam hospedados no Supabase. Para
              corrigir falhas rapidamente durante o piloto, o mantenedor do aplicativo lê as
              mensagens enviadas em “Dar opinião” e os registros automáticos de erro técnico (que
              registram apenas a tela e a mensagem do erro, sem texto de formulários ou senhas). Os
              avisos por e-mail (e os e-mails de recuperação de senha) saem pelo Brevo, que recebe o
              seu e-mail, o título e o texto curto do aviso. Nenhum e-mail leva valor de bolsa nem
              texto de relatório. Você escolhe, por tipo de aviso, entre receber na hora, no resumo
              diário ou só no app (Meu perfil → Notificações por e-mail), e cada e-mail tem um link
              para deixar de receber aquele tipo.
            </p>
          ),
        },
        {
          id: 'tempo-de-guarda',
          titulo: '5. Tempo de guarda',
          conteudo: (
            <p>
              Os planos, relatórios e evidências podem ser mantidos por até 5 anos depois do fim da
              bolsa —{' '}
              <strong className="font-semibold">
                valor provisório para confirmar com a coordenação
              </strong>{' '}
              do laboratório. Registros técnicos de erro são apagados automaticamente após 90 dias.
            </p>
          ),
        },
        {
          id: 'exclusao',
          titulo: '6. Exclusão da conta e dos dados',
          conteudo: (
            <p>
              Para pedir a exclusão da sua conta, acesse{' '}
              <LinkDoDocumento para="/perfil">Meu perfil</LinkDoDocumento> e clique em “Solicitar
              exclusão da conta”. O pedido chega ao mantenedor do aplicativo, que confirma o
              encerramento junto à coordenação do laboratório. Leia também os{' '}
              <LinkDoDocumento para="/termos">Termos de uso</LinkDoDocumento>.
            </p>
          ),
        },
      ]}
    />
  );
}
