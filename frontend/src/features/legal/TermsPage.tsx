import { DocumentoLegal, LinkDoDocumento } from './DocumentoLegal';

/** B4: Termos de uso públicos (versão 2027-02) em linguagem simples. */
export function TermsPage() {
  return (
    <DocumentoLegal
      titulo="Termos de uso"
      secoes={[
        {
          id: 'para-que-serve',
          titulo: '1. Para que serve o aplicativo',
          conteudo: (
            <p>
              O lab-manager apoia o acompanhamento de planos de trabalho e relatórios periódicos de
              bolsistas, orientadores, supervisores e coordenações de laboratório durante o piloto.
            </p>
          ),
        },
        {
          id: 'dados',
          titulo: '2. Quais dados são guardados',
          conteudo: (
            <p>
              Ao usar o sistema, ficam registrados seu nome, e-mail, nível acadêmico, seus planos de
              trabalho, os relatórios periódicos enviados e as imagens ou links anexados como
              evidência. Se você informar, também: matrícula e órgão de vínculo, foto de perfil e
              currículos (links ou PDF).
            </p>
          ),
        },
        {
          id: 'quem-ve',
          titulo: '3. Quem vê cada dado',
          conteudo: (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              <li>
                <strong className="font-semibold">Você (pesquisador/a):</strong> vê seus próprios
                planos, relatórios, evidências e revisões.
              </li>
              <li>
                <strong className="font-semibold">Orientador(a) designado(a):</strong> vê planos,
                relatórios e evidências somente dos orientandos vinculados a ele(a).
              </li>
              <li>
                <strong className="font-semibold">Supervisor(a) do projeto:</strong> vê planos e
                relatórios do projeto em que atua.
              </li>
              <li>
                <strong className="font-semibold">
                  Coordenação e vice-coordenação do laboratório:
                </strong>{' '}
                veem membros, planos, relatórios e métricas agregadas do próprio laboratório, nunca
                de outros laboratórios. Podem também criar planos para membros, editar qualquer
                plano do laboratório em qualquer situação, homologar o plano que criaram, corrigir
                relatórios e evidências (mesmo validados) e atualizar o perfil acadêmico (nome,
                nível, matrícula, foto) de quem tem vínculo ativo. Cada mudança pede um motivo,
                guarda a versão anterior, fica no histórico de auditoria e avisa a pessoa. A
                coordenação nunca altera senha, e-mail de login, verificação em duas etapas ou
                mensagens de outras pessoas, e não age sobre o plano em que ela própria é
                responsável.
              </li>
              <li>
                <strong className="font-semibold">Matrícula e órgão de vínculo:</strong> só você e a
                coordenação e vice-coordenação do laboratório. Foto e currículos: as pessoas do
                mesmo laboratório.
              </li>
              <li>
                <strong className="font-semibold">Bolsa:</strong> agência, modalidade e prazo são
                vistos por você, por quem orienta você e pela coordenação; o valor mensal, só pela
                coordenação e pela vice-coordenação.
              </li>
              <li>
                <strong className="font-semibold">Saída do laboratório:</strong> data, motivo e
                observação da saída ficam no banco de egressos, visto só pela coordenação e pela
                vice-coordenação. O e-mail aparece lá apenas com a sua autorização.
              </li>
              <li>
                <strong className="font-semibold">Tarefas:</strong> as tarefas de um plano são
                vistas por quem vê o plano, e as do projeto, por quem participa dele. A pessoa
                responsável vê a própria tarefa. Supervisores sem orientação só leem.
              </li>
              <li>
                <strong className="font-semibold">Notificações:</strong> cada pessoa vê só as
                próprias, no app. Aviso de bolsa vai só a quem já vê a bolsa, sem valor.
              </li>
              <li>
                <strong className="font-semibold">Mensagens diretas:</strong> só as duas pessoas da
                conversa leem. A coordenação não lê conversas de que não participa, e o assistente
                de IA não lê nenhuma. Pesquisadores conversam entre si só se a coordenação do
                laboratório ligar essa opção.
              </li>
              <li>
                <strong className="font-semibold">Modo teste:</strong> o laboratório de teste e as
                contas de teste existem só até o prazo escolhido e então são apagados. Os e-mails
                das contas de teste vão para quem ligou o teste. Use o Modo teste para experimentar,
                não para guardar trabalho de verdade.
              </li>
              <li>
                <strong className="font-semibold">Agenda assinada:</strong> o link da sua agenda
                funciona como uma senha. Quem o tiver vê seus compromissos; troque o link se ele
                vazar.
              </li>
              <li>
                <strong className="font-semibold">Relatório geral:</strong> quem vê um plano pode
                gerar e salvar em PDF um relatório geral com o que já vê. A geração fica registrada,
                e o arquivo salvo passa a ser responsabilidade de quem o gerou.
              </li>
              <li>
                <strong className="font-semibold">Mantenedor(a) do aplicativo:</strong> acompanha
                números agregados de uso da plataforma, opiniões enviadas e registros técnicos de
                erro para corrigir problemas, sem ler o texto dos relatórios pelo painel
                administrativo.
              </li>
            </ul>
          ),
        },
        {
          id: 'assistentes',
          titulo: '4. Assistentes de IA externos e agendas conectadas',
          conteudo: (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              <li>
                Ligar um assistente de IA seu (Claude, ChatGPT) ao lab-manager é opcional e depende
                de a coordenação do laboratório permitir. O assistente age como você, só muda algo
                depois de mostrar um resumo e receber o seu sim, e vê apenas o que você já vê no
                app, sem e-mail, telefone ou Lattes de outras pessoas, sem valores de bolsa e sem
                mensagens diretas.
              </li>
              <li>
                O que o assistente ler passa a seguir também os termos da empresa da IA. Planos
                gratuitos dessas IAs podem usar conversas para treinar modelos. A escolha do
                assistente e do plano é sua.
              </li>
              <li>
                Respostas de IA podem errar. Confira no lab-manager antes de decidir algo com base
                nelas. Revisões, aprovações e envios continuam sendo feitos por pessoas, no app.
              </li>
              <li>
                Você revoga o acesso em Meu perfil → Assistentes de IA. As consultas ficam
                registradas, sem o texto das perguntas, com limites de 300 consultas e 20 ações por
                dia.
              </li>
              <li>
                Conectar a agenda Google é opcional e tem um consentimento próprio. As reuniões que
                você marcar vão para o seu Google Agenda e convidam os participantes pelo e-mail
                deles; o que estiver lá passa a seguir também os termos do Google. Outlook e Teams
                chegam numa próxima etapa.
              </li>
            </ul>
          ),
        },
        {
          id: 'guarda',
          titulo: '5. Onde os dados ficam e por quanto tempo',
          conteudo: (
            <p>
              Os dados e as imagens ficam armazenados na infraestrutura do Supabase, com acesso
              protegido por autenticação e regras por papel. O prazo de guarda previsto é de até 5
              anos depois do fim da bolsa (valor provisório para confirmar com a coordenação).
            </p>
          ),
        },
        {
          id: 'seguranca',
          titulo: '6. Segurança da conta',
          conteudo: (
            <p>
              Quem coordena ou vice-coordena um laboratório precisa ativar a verificação em duas
              etapas (senha e código de um aplicativo autenticador) para usar a gestão. Para as
              demais pessoas, ela é opcional e recomendada. Guarde os códigos de recuperação: sem o
              celular e sem eles, a entrada depende de atendimento manual da equipe responsável.
            </p>
          ),
        },
        {
          id: 'exclusao',
          titulo: '7. Como pedir exclusão',
          conteudo: (
            <p>
              Você pode solicitar a exclusão da sua conta a qualquer momento pela página{' '}
              <LinkDoDocumento para="/perfil">Meu perfil</LinkDoDocumento>, no botão “Solicitar
              exclusão da conta”. Veja mais detalhes na{' '}
              <LinkDoDocumento para="/privacidade">Política de privacidade</LinkDoDocumento>.
            </p>
          ),
        },
      ]}
    />
  );
}
