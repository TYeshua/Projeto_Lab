// Caminhos diretos: esta página está no pacote de /entrar (ver FeedbackDialog).
import { LinkButton } from '../../components/Button';
import { Pagina } from '../../components/Pagina';
import { ArrowLeft } from '../../components/icones';

/** 404 própria (antes a rota * redirecionava sem avisar). */
export function NaoEncontradaPage() {
  return (
    <Pagina titulo="Página não encontrada" largura="estreita">
      <p className="medida text-texto text-tinta">Esta página não existe ou mudou de endereço.</p>
      <div className="mt-6">
        <LinkButton to="/" icone={<ArrowLeft size={16} />}>
          Voltar para o início
        </LinkButton>
      </div>
    </Pagina>
  );
}
