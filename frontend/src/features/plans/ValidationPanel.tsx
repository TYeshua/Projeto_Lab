import { ProgressBar } from '../../components/ui';
import { TABS, type ValidationItem } from './planTypes';
import type { ValidationState } from './useEngineValidation';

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
      className="rounded-2xl border border-line bg-white p-5"
    >
      <h2 id="titulo-verificacao" className="text-base font-bold">
        Verificação do plano
      </h2>
      <div aria-live="polite" className="mt-3">
        {estado.kind === 'carregando' ? (
          <p className="text-sm text-muted">
            Verificando… (o motor de cálculo está carregando, pode continuar editando)
          </p>
        ) : null}
        {estado.kind === 'erro' ? (
          <p className="text-sm text-late-ink">
            Não foi possível verificar agora: {estado.message}
          </p>
        ) : null}
        {estado.kind === 'pronto' ? (
          <>
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Completude</span>
              <span>{estado.result.completude.toLocaleString('pt-BR')}%</span>
            </div>
            <div className="mt-2">
              <ProgressBar value={estado.result.completude} label="Completude do plano" />
            </div>
            {estado.result.erros.length === 0 ? (
              <p className="mt-4 text-sm font-semibold text-accent-dark">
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
      <h3 className={`text-sm font-bold ${tom === 'erro' ? 'text-late-ink' : 'text-warn-ink'}`}>
        <span aria-hidden="true">{tom === 'erro' ? '× ' : '! '}</span>
        {titulo}
      </h3>
      {agruparPorAba(itens).map((grupo) => (
        <div key={grupo.n} className="mt-2">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">
            Aba {grupo.n} · {grupo.titulo}
          </p>
          <ul className="mt-1 flex flex-col gap-1">
            {grupo.itens.map((item, i) => (
              <li key={`${item.campo}-${i}`}>
                <button
                  type="button"
                  onClick={() => onIr(item)}
                  className="text-left text-sm text-ink underline decoration-slate-300 underline-offset-2 hover:decoration-accent"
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
