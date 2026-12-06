import { useState, type FormEvent } from 'react';
import { Aviso, Button, Checkbox, SelectField, TextField } from '../../../components';
import type { ActivityCategory } from '../../../types/domain';
import { criariaCiclo, ehData, NIVEIS, somarDias } from '../hierarquia';
import {
  CATEGORIA_LABEL,
  type ActivityDraft,
  type DependencyDraft,
  type StepDraft,
} from '../planTypes';

function novoId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Formulário de uma atividade do Gantt (Fase 2A, Bloco B): dados, datas, marco e de quais
 * atividades ela depende. É também a alternativa ao arraste para mover e redimensionar.
 */
export function FormularioAtividade({
  atividades,
  dependencias,
  etapas,
  inicioVigencia,
  fimVigencia,
  editando,
  paiId,
  onCancelar,
  onSalvar,
}: {
  atividades: ActivityDraft[];
  dependencias: DependencyDraft[];
  etapas: StepDraft[];
  inicioVigencia: string;
  fimVigencia: string;
  editando: string | null;
  paiId: string | null;
  onCancelar: () => void;
  onSalvar: (atividades: ActivityDraft[], dependencias: DependencyDraft[], id: string) => void;
}) {
  const existente = editando ? atividades.find((a) => a.id === editando) : undefined;
  const pai = paiId ? atividades.find((a) => a.id === paiId) : undefined;
  const inicioPadrao =
    pai?.start_date ??
    (ehData(inicioVigencia) ? inicioVigencia : new Date().toISOString().slice(0, 10));
  const fimPadrao = (() => {
    const candidato = pai?.end_date ?? somarDias(inicioPadrao, 29);
    return ehData(fimVigencia) && candidato > fimVigencia ? fimVigencia : candidato;
  })();

  const id = existente?.id ?? novoId();
  const [titulo, setTitulo] = useState(existente?.title ?? '');
  const [categoria, setCategoria] = useState<ActivityCategory>(
    existente?.category ?? 'METHODOLOGY',
  );
  const [etapa, setEtapa] = useState(existente?.step_id ?? pai?.step_id ?? '');
  const [inicio, setInicio] = useState(existente?.start_date ?? inicioPadrao);
  const [fim, setFim] = useState(existente?.end_date ?? fimPadrao);
  const [marco, setMarco] = useState(existente?.is_milestone ?? false);
  const [predecessoras, setPredecessoras] = useState<Set<string>>(
    new Set(dependencias.filter((d) => d.successor_id === id).map((d) => d.predecessor_id)),
  );
  const [erros, setErros] = useState<{ titulo?: string; datas?: string }>({});

  // Sem as dependências desta atividade, quais predecessoras não fecham ciclo?
  const outras = dependencias.filter((d) => d.successor_id !== id);
  const candidatas = atividades.filter((a) => a.id !== id && !criariaCiclo(outras, a.id, id));

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fimFinal = marco ? inicio : fim;
    const novos = {
      titulo: titulo.trim() ? undefined : 'Dê um título à atividade.',
      datas:
        !ehData(inicio) || !ehData(fimFinal)
          ? 'Informe o início e o fim.'
          : fimFinal < inicio
            ? 'O fim precisa ser igual ou posterior ao início.'
            : undefined,
    };
    setErros(novos);
    if (novos.titulo || novos.datas) return;

    const irmas = atividades.filter(
      (a) => (a.parent_id ?? null) === (existente ? existente.parent_id : paiId),
    );
    const atividade: ActivityDraft = {
      ...(existente ?? {
        id,
        parent_id: paiId,
        level: pai
          ? (NIVEIS[Math.min(NIVEIS.indexOf(pai.level) + 1, NIVEIS.length - 1)] ?? 'MICRO')
          : 'MACRO',
        position: Math.max(0, ...irmas.map((a) => a.position)) + 1,
        start_month: 1,
        end_month: 1,
        responsible_id: null,
      }),
      title: titulo.trim(),
      category: categoria,
      step_id: etapa || null,
      start_date: inicio,
      end_date: fimFinal,
      is_milestone: marco,
    };
    const lista = existente
      ? atividades.map((a) => (a.id === id ? atividade : a))
      : [...atividades, atividade];
    const deps = [
      ...outras,
      ...[...predecessoras].map((p) => {
        const anterior = dependencias.find((d) => d.predecessor_id === p && d.successor_id === id);
        return (
          anterior ?? { id: novoId(), predecessor_id: p, successor_id: id, kind: 'FS' as const }
        );
      }),
    ];
    onSalvar(lista, deps, id);
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      {pai ? (
        <p className="text-texto-pequeno text-tinta-suave">
          Dentro de{' '}
          <span className="font-medium text-tinta">{pai.title || 'atividade sem título'}</span>
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            id="atividade-titulo"
            label="Título"
            value={titulo}
            error={erros.titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </div>
        <SelectField
          id="atividade-categoria"
          label="Categoria"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as ActivityCategory)}
        >
          {(Object.keys(CATEGORIA_LABEL) as ActivityCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORIA_LABEL[c]}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="atividade-etapa"
          label="Etapa da metodologia"
          value={etapa}
          onChange={(e) => setEtapa(e.target.value)}
        >
          <option value="">Nenhuma</option>
          {etapas.map((s, j) => (
            <option key={s.id} value={s.id}>
              {j + 1}. {s.title || 'Etapa sem título'}
            </option>
          ))}
        </SelectField>
        <TextField
          id="atividade-inicio"
          label={marco ? 'Data do marco' : 'Início'}
          type="date"
          value={inicio}
          error={erros.datas}
          onChange={(e) => setInicio(e.target.value)}
        />
        {marco ? null : (
          <TextField
            id="atividade-fim"
            label="Fim"
            type="date"
            min={inicio}
            value={fim}
            onChange={(e) => setFim(e.target.value)}
          />
        )}
        <div className="sm:col-span-2">
          <Checkbox
            id="atividade-marco"
            label="É um marco (um dia, como uma qualificação ou entrega)"
            checked={marco}
            onChange={(e) => setMarco(e.target.checked)}
          />
        </div>
      </div>

      {candidatas.length > 0 ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="text-texto-pequeno font-semibold text-tinta">Depende de</legend>
          <p className="mb-1 text-texto-meta text-tinta-suave">
            Esta atividade começa depois que as marcadas terminam.
          </p>
          <div className="grid max-h-56 gap-x-4 overflow-y-auto sm:grid-cols-2">
            {candidatas.map((a) => (
              <Checkbox
                key={a.id}
                id={`depende-${a.id}`}
                label={a.title || 'Atividade sem título'}
                checked={predecessoras.has(a.id)}
                onChange={(e) =>
                  setPredecessoras((atual) => {
                    const n = new Set(atual);
                    if (e.target.checked) n.add(a.id);
                    else n.delete(a.id);
                    return n;
                  })
                }
              />
            ))}
          </div>
        </fieldset>
      ) : null}

      {erros.titulo || erros.datas ? <Aviso tom="erro">Confira os campos marcados.</Aviso> : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="secundario" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit">{existente ? 'Salvar atividade' : 'Adicionar atividade'}</Button>
      </div>
    </form>
  );
}
