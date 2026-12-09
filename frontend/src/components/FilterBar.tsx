import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Sheet } from './Dialog';
import { CLASSES_CONTROLE } from './estilos';
import { FunnelSimple, MagnifyingGlass, X } from './icones';
import { SelectField } from './SelectField';

export interface Filtro {
  id: string;
  rotulo: string;
  valor: string;
  /** Rótulo da opção "todos" (valor vazio). */
  todos: string;
  opcoes: { valor: string; rotulo: string }[];
  onChange: (valor: string) => void;
}

export interface FiltroLigaDesliga {
  id: string;
  rotulo: string;
  ligado: boolean;
  onChange: (ligado: boolean) => void;
}

/**
 * Busca e filtros. Os filtros ativos aparecem como fichas ("Nível: Mestrado ×") com
 * "Limpar filtros". No celular, os filtros abrem numa folha que sobe da parte de baixo.
 */
export function FilterBar({
  busca,
  filtros = [],
  alternancias = [],
  extra,
}: {
  busca?: {
    id: string;
    rotulo: string;
    placeholder?: string;
    valor: string;
    onChange: (v: string) => void;
  };
  filtros?: Filtro[];
  alternancias?: FiltroLigaDesliga[];
  extra?: ReactNode;
}) {
  const [folha, setFolha] = useState(false);
  const ativos = [
    ...filtros
      .filter((f) => f.valor)
      .map((f) => ({
        id: f.id,
        texto: `${f.rotulo}: ${f.opcoes.find((o) => o.valor === f.valor)?.rotulo ?? f.valor}`,
        limpar: () => f.onChange(''),
      })),
    ...alternancias
      .filter((a) => a.ligado)
      .map((a) => ({ id: a.id, texto: a.rotulo, limpar: () => a.onChange(false) })),
  ];
  const limparTudo = () => ativos.forEach((a) => a.limpar());

  const controles = (sufixo: string) => (
    <>
      {filtros.map((f) => (
        <SelectField
          key={f.id}
          id={`${f.id}${sufixo}`}
          label={f.rotulo}
          value={f.valor}
          onChange={(e) => f.onChange(e.target.value)}
        >
          <option value="">{f.todos}</option>
          {f.opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </SelectField>
      ))}
      {alternancias.map((a) => (
        <label
          key={a.id}
          htmlFor={`${a.id}${sufixo}`}
          className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end text-texto-pequeno text-tinta"
        >
          <input
            id={`${a.id}${sufixo}`}
            type="checkbox"
            checked={a.ligado}
            onChange={(e) => a.onChange(e.target.checked)}
            className="size-5 accent-petroleo"
          />
          {a.rotulo}
        </label>
      ))}
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {busca ? (
          <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5">
            <label htmlFor={busca.id} className="text-texto-pequeno font-medium text-tinta">
              {busca.rotulo}
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-suave"
              />
              <input
                id={busca.id}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
                placeholder={busca.placeholder}
                value={busca.valor}
                onChange={(e) => busca.onChange(e.target.value)}
                className={`${CLASSES_CONTROLE} pl-9`}
              />
            </div>
          </div>
        ) : null}
        {filtros.length + alternancias.length > 0 ? (
          <>
            {/* Largura fixa nas listas: sem ela, a lista crescia quando as opções chegavam, um filtro
                descia de linha e a página inteira pulava (medido pelos robôs na fila de revisão). */}
            <div className="hidden flex-wrap items-end gap-3 md:flex baixa:hidden [&>div]:w-56">
              {controles('')}
            </div>
            <Button
              variante="secundario"
              className="md:hidden baixa:inline-flex"
              icone={<FunnelSimple size={16} />}
              onClick={() => setFolha(true)}
              aria-haspopup="dialog"
            >
              Filtros{ativos.length ? ` (${ativos.length})` : ''}
            </Button>
          </>
        ) : null}
        {extra}
      </div>

      {ativos.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtros ativos" role="group">
          {ativos.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={a.limpar}
              aria-label={`Remover filtro ${a.texto}`}
              className="inline-flex min-h-8 items-center toque:min-h-11 gap-1.5 rounded-pilula border border-linha-forte bg-gelo-superficie px-3 text-texto-meta text-tinta hover:bg-gelo-2"
            >
              {a.texto}
              <X size={12} aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={limparTudo}
            className="min-h-8 px-2 toque:min-h-11 text-texto-meta font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Limpar filtros
          </button>
        </div>
      ) : null}

      <Sheet
        aberto={folha}
        onFechar={() => setFolha(false)}
        titulo="Filtros"
        rodape={
          <>
            {ativos.length ? (
              <Button variante="discreto" onClick={limparTudo}>
                Limpar filtros
              </Button>
            ) : null}
            <Button onClick={() => setFolha(false)}>Ver resultados</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">{controles('-folha')}</div>
      </Sheet>
    </div>
  );
}
