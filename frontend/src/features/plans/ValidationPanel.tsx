import { ProgressBar } from '../../components/ui';
import { TABS, type ValidationItem } from './planTypes';
import type { ValidationState } from './useEngineValidation';
import { formatarPercentual } from '../../lib/formatos';

interface Props {
  estado: ValidationState;
  onIr: (item: ValidationItem) => void;
}

function agruparPorAba(itens: ValidationItem[]) {
  return TABS.map((t) => ({ ...t, itens: itens.filter((i) => i.aba === t.n) })).filter(
    (g) => g.itens.length > 0,
  );
}

export function ValidationPanel({ estado, onIr }: Props) {
  return (
    <aside
      aria-labelledby="titulo-verificacao"
      className="rounded-painel border border-linha bg-gelo-superficie p-5"
    >
      <h2 id="titulo-verificacao" className="text-texto font-bold">
        Verificação do plano
      </h2>
      <div aria-live="polite" className="mt-3">
        {estado.kind === 'carregando' ? (
          <p className="text-texto-pequeno text-tinta-suave">
            Verificando… (o motor de cálculo está carregando, pode continuar editando)
          </p>
        ) : null}
        {estado.kind === 'erro' ? (
          <p className="text-texto-pequeno text-atrasado-texto">
            Não foi possível verificar agora: {estado.message}
          </p>
        ) : null}
        {estado.kind === 'pronto' ? (
          <>
            <div className="flex items-center justify-between text-texto-pequeno">
              <span className="font-semibold">Completude</span>
              <span>{formatarPercentual(estado.result.completude)}</span>
            </div>
            <div className="mt-2">
              <ProgressBar value={estado.result.completude} label="Completude do plano" />
            </div>
            {estado.result.erros.length === 0 ? (
              <p className="mt-4 text-texto-pequeno font-semibold text-petroleo-link">
                ✓ Nada impede o envio para homologação.
              </p>
            ) : (
              <Lista
                titulo={`Para enviar, falta resolver (${estado.result.erros.length})`}
                tom="erro"
                itens={estado.result.erros}
                onIr={onIr}
              />
            )}
            {estado.result.avisos.length > 0 ? (
              <Lista
                titulo={`Sugestões (${estado.result.avisos.length})`}
                tom="aviso"
                itens={estado.result.avisos}
                onIr={onIr}
              />
            ) : null}
          </>
        ) : null}
      </div>
    </aside>
  );
}

function Lista({
  titulo,
  tom,
  itens,
  onIr,
}: {
  titulo: string;
  tom: 'erro' | 'aviso';
  itens: ValidationItem[];
  onIr: (item: ValidationItem) => void;
}) {
  return (
    <div className="mt-5">
      <h3
        className={`text-texto-pequeno font-bold ${tom === 'erro' ? 'text-atrasado-texto' : 'text-ajuste-texto'}`}
      >
        <span aria-hidden="true">{tom === 'erro' ? '× ' : '! '}</span>
        {titulo}
      </h3>
      {agruparPorAba(itens).map((grupo) => (
        <div key={grupo.n} className="mt-2">
          <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
            Aba {grupo.n} · {grupo.titulo}
          </p>
          <ul className="mt-1 flex flex-col gap-1">
            {grupo.itens.map((item, i) => (
              <li key={`${item.campo}-${i}`}>
                <button
                  type="button"
                  onClick={() => onIr(item)}
                  className="text-left text-texto-pequeno text-tinta underline decoration-linha-forte underline-offset-2 hover:decoration-petroleo-link"
                >
                  {item.mensagem}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
