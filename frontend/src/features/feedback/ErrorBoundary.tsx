import { Component, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { PodeVerDetalhesTecnicos } from '../../components/contextos';
import { Pagina } from '../../components/Pagina';
import { logClientError } from './clientErrorLogger';
import { FeedbackDialog } from './FeedbackDialog';

interface ErrorBoundaryProps {
  children: ReactNode;
  logErrorFn?: (message: string, opts?: { page?: string }) => Promise<unknown>;
  sendFeedbackFn?: Parameters<typeof FeedbackDialog>[0]['sendFeedbackFn'];
  /** Quando muda (ex.: a rota), a tela de erro some e o conteúdo volta a ser renderizado. */
  chaveDeReinicio?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  dialogOpen: boolean;
}

/**
 * B3: captura falhas inesperadas de renderização, registra o erro sanitizado
 * e oferece botões "Recarregar" e "Contar o que aconteceu".
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    dialogOpen: false,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado na tela.',
    };
  }

  private handleLocalPreviewError = (event: Event) => {
    const detail = (event as CustomEvent<{ message?: string }>).detail;
    this.setState({
      hasError: true,
      errorMessage: detail?.message || 'Erro simulado para verificação de acessibilidade.',
    });
  };

  componentDidMount() {
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ) {
      window.addEventListener('lab-manager:preview-error', this.handleLocalPreviewError);
    }
  }

  componentWillUnmount() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('lab-manager:preview-error', this.handleLocalPreviewError);
    }
  }

  componentDidUpdate(anterior: ErrorBoundaryProps) {
    if (this.state.hasError && anterior.chaveDeReinicio !== this.props.chaveDeReinicio) {
      this.setState({ hasError: false, errorMessage: '', dialogOpen: false });
    }
  }

  static contextType = PodeVerDetalhesTecnicos;
  declare context: boolean;

  componentDidCatch(error: Error) {
    const logger = this.props.logErrorFn ?? logClientError;
    const page = typeof window !== 'undefined' ? window.location.pathname : '/';
    void logger(error?.message || 'Erro de renderização.', { page });
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const page = typeof window !== 'undefined' ? window.location.pathname : '/';

    return (
      <Pagina titulo="Algo deu errado nesta tela." largura="estreita">
        <p className="medida text-texto text-tinta">
          O erro já foi anotado para a equipe verificar. Tente de novo; se continuar, recarregue a
          página ou conte o que você estava fazendo.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '', dialogOpen: false })}
          >
            Tentar de novo
          </Button>
          <Button type="button" variante="secundario" onClick={() => window.location.reload()}>
            Recarregar
          </Button>
          <Button
            type="button"
            variante="discreto"
            onClick={() => this.setState({ dialogOpen: true })}
          >
            Contar o que aconteceu
          </Button>
        </div>
        {this.context ? (
          <details className="mt-6 text-texto-meta text-tinta-suave">
            <summary className="cursor-pointer py-1 font-medium">Detalhes técnicos</summary>
            <pre className="dado mt-1 rounded-selo bg-gelo-2 p-2 whitespace-pre-wrap text-tinta">
              {this.state.errorMessage}
            </pre>
          </details>
        ) : null}

        <FeedbackDialog
          open={this.state.dialogOpen}
          onClose={() => this.setState({ dialogOpen: false })}
          page={page}
          initialKind="PROBLEMA"
          // Sem o texto técnico do erro (ele já foi registrado em client_errors).
          initialMessage={`Algo deu errado na tela ${page}. O que eu estava fazendo: `}
          sendFeedbackFn={this.props.sendFeedbackFn}
        />
      </Pagina>
    );
  }
}
