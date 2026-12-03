import { useContext, type ReactNode } from 'react';
import { ErroDoApp, mensagemParaUsuario } from '../lib/db';
import { Button } from './Button';
import { PodeVerDetalhesTecnicos } from './contextos';
import { ArrowClockwise, WarningCircle } from './icones';

export const ORIENTACAO_PADRAO = 'Verifique a conexão e tente de novo.';

function detalheTecnico(erro: unknown): string {
  if (erro instanceof ErroDoApp) return erro.detalhe;
  if (erro instanceof Error) return `${erro.name}: ${erro.message}`;
  return String(erro);
}

/**
 * Erro ao carregar ou ao agir: diz o que aconteceu e o que fazer, com "Tentar de novo".
 * Mensagens técnicas ("TypeError: Failed to fetch") nunca aparecem para quem não é
 * administrador; as mensagens em português que vêm do banco aparecem para todos.
 */
export function ErrorState({
  titulo,
  erro,
  onRetry,
  orientacao = ORIENTACAO_PADRAO,
  acao,
  compacto = false,
}: {
  /** O que aconteceu: "Não foi possível carregar a fila." */
  titulo: string;
  erro?: unknown;
  onRetry?: () => void;
  /** O que fazer, quando o erro não traz uma mensagem própria para o usuário. */
  orientacao?: string;
  acao?: ReactNode;
  compacto?: boolean;
}) {
  const podeVerDetalhes = useContext(PodeVerDetalhesTecnicos);
  const texto = mensagemParaUsuario(erro, orientacao);
  return (
    <div
      role="alert"
      className={`rounded-painel border border-atrasado-texto/40 bg-atrasado-tint text-tinta ${compacto ? 'px-3.5 py-3' : 'px-5 py-5'}`}
    >
      <div className="flex items-start gap-3">
        <WarningCircle
          size={20}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-atrasado-texto"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-atrasado-texto">{titulo}</p>
          <p className="mt-0.5 text-texto-pequeno text-tinta">{texto}</p>
          {onRetry || acao ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {onRetry ? (
                <Button
                  variante="secundario"
                  icone={<ArrowClockwise size={16} />}
                  onClick={onRetry}
                >
                  Tentar de novo
                </Button>
              ) : null}
              {acao}
            </div>
          ) : null}
          {podeVerDetalhes && erro !== undefined && erro !== null ? (
            <details className="mt-3 text-texto-meta text-tinta-suave">
              <summary className="cursor-pointer py-1 font-medium">Detalhes técnicos</summary>
              <pre className="dado mt-1 overflow-x-auto rounded-selo bg-gelo-superficie p-2 whitespace-pre-wrap text-tinta">
                {detalheTecnico(erro)}
              </pre>
            </details>
          ) : null}
        </div>
      </div>
    </div>
  );
}
