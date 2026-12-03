import { DocumentoLegal, LinkDoDocumento } from './DocumentoLegal';

/** B4: Política de privacidade pública (versão 2026-12) em linguagem simples. */
export function PrivacyPage() {
  return (
    <DocumentoLegal
      titulo="Política de privacidade"
      secoes={[
        {
          id: 'dados-coletados',
          titulo: '1. Dados pessoais e acadêmicos coletados',
          conteudo: (
            <p>
              Guardamos apenas o necessário para acompanhar as atividades do laboratório: nome
              completo, e-mail, nível acadêmico, link do Lattes (opcional), planos de trabalho,
              relatórios periódicos e imagens de evidência enviadas por você.
            </p>
          ),
        },
        {
          id: 'acesso',
          titulo: '2. Acesso por papel no laboratório',
          conteudo: (
            <p>
              Cada laboratório é isolado dos demais. Pesquisadores veem apenas seus próprios
              registros; orientadores veem apenas seus orientandos; revisores veem apenas os
              projetos em que foram adicionados; coordenação e vice-coordenação veem apenas o
              próprio laboratório.
            </p>
          ),
        },
        {
          id: 'armazenamento',
          titulo: '3. Armazenamento e diagnóstico de problemas',
          conteudo: (
            <p>
              O banco de dados e o armazenamento de imagens ficam hospedados no Supabase. Para
              corrigir falhas rapidamente durante o piloto, o mantenedor do aplicativo lê as
              mensagens enviadas em “Dar opinião” e os registros automáticos de erro técnico (que
              registram apenas a tela e a mensagem do erro, sem texto de formulários ou senhas).
            </p>
          ),
        },
        {
          id: 'tempo-de-guarda',
          titulo: '4. Tempo de guarda',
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
          titulo: '5. Exclusão da conta e dos dados',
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
