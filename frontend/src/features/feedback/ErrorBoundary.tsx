import { Component, type ReactNode } from 'react';
import { Alert, Button, Card } from '../../components/ui';
import { logClientError } from './clientErrorLogger';
import { FeedbackDialog } from './FeedbackDialog';

interface ErrorBoundaryProps {
  children: ReactNode;
  logErrorFn?: (message: string, opts?: { page?: string }) => Promise<unknown>;
  sendFeedbackFn?: Parameters<typeof FeedbackDialog>[0]['sendFeedbackFn'];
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
      <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
        <Card>
          <h1 className="text-titulo-secao font-bold text-tinta">Algo deu errado nesta tela.</h1>
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
            O erro já foi anotado para a equipe verificar. Você pode recarregar a página ou nos
            contar o que estava fazendo.
          </p>
          <div className="mt-4">
            <Alert tone="error">{this.state.errorMessage}</Alert>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button type="button" onClick={() => window.location.reload()}>
              Recarregar
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => this.setState({ dialogOpen: true })}
            >
              Contar o que aconteceu
            </Button>
          </div>
        </Card>

        <FeedbackDialog
          open={this.state.dialogOpen}
          onClose={() => this.setState({ dialogOpen: false })}
          page={page}
          initialKind="PROBLEMA"
          initialMessage={`Erro na tela (${page}): ${this.state.errorMessage}`}
          sendFeedbackFn={this.props.sendFeedbackFn}
        />
      </main>
    );
  }
}
