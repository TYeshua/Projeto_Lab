import { Link } from 'react-router-dom';
import { Alert, Card, PageHeader } from '../../components/ui';
import { CURRENT_TERMS_VERSION } from './termsConfig';

/** B4: Termos de uso públicos (versão 2026-12) em linguagem simples. */
export function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Termos de uso"
        subtitle={`Versão ${CURRENT_TERMS_VERSION} · lab-manager`}
      />

      <div className="mb-6">
        <Alert tone="info">Modelo inicial, a ser revisado pela coordenação do laboratório.</Alert>
      </div>

      <Card>
        <div className="flex flex-col gap-5 text-texto-pequeno leading-relaxed text-tinta">
          <section>
            <h2 className="text-texto font-bold">1. Para que serve o aplicativo</h2>
            <p className="mt-1 text-tinta-suave">
              O lab-manager apoia o acompanhamento de planos de trabalho e relatórios periódicos de
              bolsistas, orientadores, revisores e coordenações de laboratório durante o piloto.
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">2. Quais dados são guardados</h2>
            <p className="mt-1 text-tinta-suave">
              Ao usar o sistema, ficam registrados seu nome, e-mail, nível acadêmico, link do Lattes
              (se informado), seus planos de trabalho, os relatórios periódicos enviados e as
              imagens ou links anexados como evidência.
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">3. Quem vê cada dado</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-tinta-suave">
              <li>
                <strong>Você (pesquisador/a):</strong> vê seus próprios planos, relatórios,
                evidências e revisões.
              </li>
              <li>
                <strong>Orientador(a) designado(a):</strong> vê planos, relatórios e evidências
                somente dos orientandos vinculados a ele(a).
              </li>
              <li>
                <strong>Revisor(a) do projeto:</strong> vê planos e relatórios do projeto em que
                atua.
              </li>
              <li>
                <strong>Coordenação e vice-coordenação do laboratório:</strong> veem membros,
                planos, relatórios e métricas agregadas do próprio laboratório, nunca de outros
                laboratórios.
              </li>
              <li>
                <strong>Mantenedor(a) do aplicativo:</strong> acompanha números agregados de uso da
                plataforma, opiniões enviadas e registros técnicos de erro para corrigir problemas,
                sem ler o texto dos relatórios pelo painel administrativo.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-texto font-bold">4. Onde os dados ficam e por quanto tempo</h2>
            <p className="mt-1 text-tinta-suave">
              Os dados e as imagens ficam armazenados na infraestrutura do Supabase, com acesso
              protegido por autenticação e regras por papel. O prazo de guarda previsto é de até 5
              anos depois do fim da bolsa (valor provisório para confirmar com a coordenação).
            </p>
          </section>

          <section>
            <h2 className="text-texto font-bold">5. Como pedir exclusão</h2>
            <p className="mt-1 text-tinta-suave">
              Você pode solicitar a exclusão da sua conta a qualquer momento pela página{' '}
              <Link to="/perfil" className="font-semibold text-petroleo-link underline">
                Meu perfil
              </Link>
              , no botão &ldquo;Solicitar exclusão da conta&rdquo;. Veja mais detalhes na{' '}
              <Link to="/privacidade" className="font-semibold text-petroleo-link underline">
                Política de privacidade
              </Link>
              .
            </p>
          </section>
        </div>
      </Card>
    </main>
  );
}
