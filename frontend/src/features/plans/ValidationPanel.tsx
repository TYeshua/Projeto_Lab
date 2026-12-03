import { BarraProgresso, IconeStatus } from '../../components';
import { formatarPercentual } from '../../lib/formatos';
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

/** Verificação do plano pelo motor: completude, o que impede o envio e sugestões. */
export function ValidationPanel({ estado, onIr }: Props) {
  return (
    <section aria-labelledby="titulo-verificacao" className="flex flex-col gap-3">
      <h2 id="titulo-verificacao" className="text-texto font-semibold text-tinta">
        Verificação do plano
      </h2>
      <div aria-live="polite">
        {estado.kind === 'carregando' ? (
          <p className="text-texto-pequeno text-tinta-suave">
            Verificando… Você pode continuar editando enquanto a verificação carrega.
          </p>
        ) : null}
        {estado.kind === 'erro' ? (
          <p className="text-texto-pequeno text-tinta-suave">
            A verificação automática não está disponível agora. O plano continua sendo salvo, e o
            envio confere tudo de novo.
          </p>
        ) : null}
        {estado.kind === 'pronto' ? (
          <>
            <div className="flex items-center justify-between text-texto-pequeno">
              <span className="font-medium">Completude</span>
              <span className="dado">{formatarPercentual(estado.result.completude)}</span>
            </div>
            <div className="mt-2">
              <BarraProgresso valor={estado.result.completude} label="Completude do plano" />
            </div>
            {estado.result.erros.length === 0 ? (
              <p className="mt-4 flex items-center gap-1.5 text-texto-pequeno font-medium text-petroleo-link">
                <IconeStatus nome="CheckCircle" size={16} />
                Nada impede o envio para homologação.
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
    </section>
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
        className={`flex items-center gap-1.5 text-texto-pequeno font-semibold ${
          tom === 'erro' ? 'text-atrasado-texto' : 'text-ajuste-texto'
        }`}
      >
        <IconeStatus nome={tom === 'erro' ? 'XCircle' : 'PencilSimpleLine'} size={16} />
        {titulo}
      </h3>
      {agruparPorAba(itens).map((grupo) => (
        <div key={grupo.n} className="mt-3">
          <p className="text-texto-meta font-medium text-tinta-suave">
            {grupo.n}. {grupo.titulo}
          </p>
          <ul className="mt-1 flex flex-col">
            {grupo.itens.map((item, i) => (
              <li key={`${item.campo}-${i}`}>
                <button
                  type="button"
                  onClick={() => onIr(item)}
                  className="min-h-11 py-1 text-left text-texto-pequeno text-tinta underline decoration-linha-forte underline-offset-2 hover:decoration-petroleo-link"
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
