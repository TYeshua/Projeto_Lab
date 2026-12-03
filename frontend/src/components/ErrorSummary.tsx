import { useEffect, useRef } from 'react';
import { WarningCircle } from './icones';

export interface ErroDeCampo {
  /** Id do campo com o problema. */
  campoId: string;
  mensagem: string;
}

/**
 * Resumo de erros no topo do formulário (padrão GOV.UK): recebe o foco depois de enviar
 * com erro, lista os problemas e cada item leva ao campo.
 */
export function ErrorSummary({
  erros,
  titulo = 'Corrija antes de enviar',
  tentativa = 0,
}: {
  erros: ErroDeCampo[];
  titulo?: string;
  /** Muda a cada envio com erro, para devolver o foco ao resumo. */
  tentativa?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (erros.length > 0) ref.current?.focus();
    // O foco volta ao resumo a cada nova tentativa de envio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa, erros.length > 0]);

  if (erros.length === 0) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="resumo-erros-titulo"
      className="rounded-painel border-2 border-atrasado-texto bg-gelo-superficie p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
    >
      <h2
        id="resumo-erros-titulo"
        className="flex items-center gap-2 text-texto font-semibold text-atrasado-texto"
      >
        <WarningCircle size={20} aria-hidden="true" />
        {titulo}
      </h2>
      <ul className="mt-2 flex flex-col gap-1 pl-7">
        {erros.map((e) => (
          <li key={e.campoId}>
            <a
              href={`#${e.campoId}`}
              className="text-texto-pequeno font-medium text-atrasado-texto underline underline-offset-2"
              onClick={(ev) => {
                const campo = document.getElementById(e.campoId);
                if (campo) {
                  ev.preventDefault();
                  campo.scrollIntoView?.({ block: 'center' });
                  campo.focus();
                }
              }}
            >
              {e.mensagem}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
