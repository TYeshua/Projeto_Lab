import { Link } from 'react-router-dom';
import { Alert, Card, PageHeader } from '../../components/ui';
import { CURRENT_TERMS_VERSION } from './termsConfig';

/** B4: Política de privacidade pública (versão 2026-12) em linguagem simples. */
export function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Política de privacidade"
        subtitle={`Versão ${CURRENT_TERMS_VERSION} · lab-manager`}
      />

      <div className="mb-6">
        <Alert tone="info">Modelo inicial, a ser revisado pela coordenação do laboratório.</Alert>
      </div>

      <Card>
        <div className="flex flex-col gap-5 text-texto-pequeno leading-relaxed text-tinta">
          <section>
            <h2 className="text-texto font-bold">1. Dados pessoais e acadêmicos coletados</h2>
            <p className="mt-1 text-tinta-suave">
              Guardamos apenas o necessário para acompanhar as atividades do laboratório: nome
              completo, e-mail, nível acadêmico, link do Lattes (opcional), planos de trabalho,
              relatórios periódicos e imagens de evidência enviadas por você.
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">2. Acesso por papel no laboratório</h2>
            <p className="mt-1 text-tinta-suave">
              Cada laboratório é isolado dos demais. Pesquisadores veem apenas seus próprios
              registros; orientadores veem apenas seus orientandos; revisores veem apenas os
              projetos em que foram adicionados; coordenação e vice-coordenação veem apenas o
              próprio laboratório.
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">3. Armazenamento e diagnóstico de problemas</h2>
            <p className="mt-1 text-tinta-suave">
              O banco de dados e o armazenamento de imagens ficam hospedados no Supabase. Para
              corrigir falhas rapidamente durante o piloto, o mantenedor do aplicativo lê as
              mensagens enviadas em &ldquo;Dar opinião&rdquo; e os registros automáticos de erro
              técnico (que registram apenas a tela e a mensagem do erro, sem texto de formulários ou
              senhas).
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">4. Tempo de guarda</h2>
            <p className="mt-1 text-tinta-suave">
              Os planos, relatórios e evidências podem ser mantidos por até 5 anos depois do fim da
              bolsa — <strong>valor provisório para confirmar com a coordenação</strong> do
              laboratório. Registros técnicos de erro são apagados automaticamente após 90 dias.
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">5. Exclusão da conta e dos dados</h2>
            <p className="mt-1 text-tinta-suave">
              Para pedir a exclusão da sua conta, acesse{' '}
              <Link to="/perfil" className="font-semibold text-petroleo-link underline">
                Meu perfil
              </Link>{' '}
              e clique em &ldquo;Solicitar exclusão da conta&rdquo;. O pedido chega ao mantenedor do
              aplicativo, que confirma o encerramento junto à coordenação do laboratório. Leia
              também os{' '}
              <Link to="/termos" className="font-semibold text-petroleo-link underline">
                Termos de uso
              </Link>
              .
            </p>
          </section>
        </div>
      </Card>
    </main>
  );
}
