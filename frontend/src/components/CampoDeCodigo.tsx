import { useEffect, useRef, useState, type Ref } from 'react';
import { describedBy } from './estilos';
import { Field } from './Field';

const DRENAR_PASSO_MS = 25;

/**
 * Código de uso único (o de 6 números do aplicativo autenticador) em casas separadas, como
 * aparece no aplicativo: 3 + 3. Por baixo é um campo de texto só (cola, preenchimento
 * automático do SMS/teclado, leitor de tela e FormData continuam como antes); as casas são
 * o desenho. Cada número pousa na sua casa; quando o código é recusado, os números escorrem
 * do último ao primeiro e o campo fica pronto para a nova tentativa.
 */
export function CampoDeCodigo({
  id,
  name,
  label,
  hint,
  error,
  comprimento = 6,
  autoFocus,
  recusas = 0,
  onCompleto,
  ref,
}: {
  id: string;
  name: string;
  label: string;
  hint?: string;
  error?: string;
  comprimento?: number;
  autoFocus?: boolean;
  /** Aumenta a cada código recusado pelo servidor: os números escorrem e o campo esvazia. */
  recusas?: number;
  /** Chamado quando a última casa é preenchida (a tela pode enviar sozinha). */
  onCompleto?: (codigo: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const [valor, setValor] = useState('');
  const [focado, setFocado] = useState(false);
  const [drenando, setDrenando] = useState(false);
  const campo = useRef<HTMLInputElement | null>(null);
  const ultimasRecusas = useRef(recusas);

  useEffect(() => {
    if (recusas === ultimasRecusas.current) return;
    ultimasRecusas.current = recusas;
    setDrenando(true);
    const t = window.setTimeout(
      () => {
        setDrenando(false);
        setValor('');
        campo.current?.focus();
      },
      comprimento * DRENAR_PASSO_MS + 300,
    );
    return () => window.clearTimeout(t);
  }, [recusas, comprimento]);

  const ativa = Math.min(valor.length, comprimento - 1);
  const comErro = Boolean(error) || drenando;
  const meio = Math.ceil(comprimento / 2);

  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className="relative inline-flex w-fit">
        <input
          ref={(el) => {
            campo.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="send"
          pattern="[0-9]*"
          spellCheck={false}
          autoFocus={autoFocus}
          value={valor}
          maxLength={comprimento + 1}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          readOnly={drenando}
          onFocus={(e) => {
            setFocado(true);
            const fim = e.currentTarget.value.length;
            e.currentTarget.setSelectionRange?.(fim, fim);
          }}
          onBlur={() => setFocado(false)}
          onChange={(e) => {
            // Aceita "123 456" colado ou ditado: fica só com os números.
            const numeros = e.target.value.replace(/\D/g, '').slice(0, comprimento);
            const completou = numeros.length === comprimento && valor.length < comprimento;
            setValor(numeros);
            if (completou && onCompleto) window.setTimeout(() => onCompleto(numeros), 0);
          }}
          className="absolute inset-0 z-10 w-full cursor-text text-texto caret-transparent opacity-0"
        />
        <div aria-hidden="true" className="flex gap-1.5 sm:gap-2">
          {Array.from({ length: comprimento }, (_, i) => {
            const numero = valor[i] ?? '';
            const atual = focado && i === ativa && !drenando;
            return (
              <span
                key={i}
                data-preenchida={numero ? '' : undefined}
                className={`relative grid h-12 w-10 place-items-center overflow-hidden rounded-controle border bg-gelo-superficie transition-colors duration-[var(--duracao-media)] sm:h-13 sm:w-11 ${
                  i === meio ? 'ml-2 sm:ml-3' : ''
                } ${
                  comErro
                    ? 'border-atrasado-texto'
                    : numero || atual
                      ? 'border-petroleo'
                      : 'border-linha-forte'
                } ${atual ? 'outline-2 outline-offset-2 outline-foco' : ''}`}
              >
                {numero ? (
                  <>
                    {/* O fundo enche a casa e o número sobe para o lugar. */}
                    <span
                      key={`fundo-${numero}`}
                      className={`absolute inset-0 animate-[encher-casa_240ms_var(--ease-saida)] ${
                        comErro ? 'bg-atrasado-tint' : 'bg-petroleo-tint'
                      }`}
                    />
                    <span
                      key={`numero-${numero}`}
                      style={
                        drenando
                          ? { transitionDelay: `${(valor.length - 1 - i) * DRENAR_PASSO_MS}ms` }
                          : undefined
                      }
                      className={`dado relative animate-[pousar-digito_280ms_var(--ease-saida)] text-titulo-secao font-medium transition-[opacity,translate] duration-300 ease-saida ${
                        comErro ? 'text-atrasado-texto' : 'text-tinta'
                      } ${drenando ? 'translate-y-3 opacity-0' : ''}`}
                    >
                      {numero}
                    </span>
                  </>
                ) : atual ? (
                  <span className="h-1/2 w-0.5 animate-[piscar-cursor_1s_steps(1)_infinite] bg-tinta" />
                ) : null}
              </span>
            );
          })}
        </div>
      </div>
    </Field>
  );
}
