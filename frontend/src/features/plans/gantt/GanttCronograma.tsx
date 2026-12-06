import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BarraProgresso, Button, Dialog, IconButton } from '../../../components';
import { useClasseDeTela } from '../../../components/useClasseDeTela';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretDown,
  CaretRight,
  PencilSimpleLine,
  Plus,
  Trash,
} from '../../../components/icones';
import { formatarData } from '../../../lib/formatos';
import {
  ajustarPais,
  arvore,
  desindentar,
  diasEntre,
  ehData,
  excluirComFilhas,
  indentar,
  moverEntreIrmas,
  niveisPelaProfundidade,
  normalizarCronograma,
  podeDesindentar,
  podeIndentar,
  ROTULO_NIVEL,
  somarDias,
  type NoDaArvore,
} from '../hierarquia';
import type { ActivityDraft, DependencyDraft, ScheduleLevel, StepDraft } from '../planTypes';
import { FormularioAtividade } from './FormularioAtividade';

type Zoom = 'mes' | 'semana';

const LARGURA_DIA: Record<Zoom, number> = { mes: 4, semana: 18 };
const ALTURA_LINHA = 44;
const ALTURA_CABECALHO = 48;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Espessura da barra por nível: quanto mais alto o nível, mais grossa. */
const ALTURA_BARRA: Record<ScheduleLevel, number> = {
  MACRO: 22,
  ETAPA: 18,
  SUBETAPA: 14,
  MICRO: 10,
};

export interface GanttProps {
  atividades: ActivityDraft[];
  dependencias: DependencyDraft[];
  inicioVigencia: string;
  fimVigencia: string;
  hoje: string;
  /** Avanço por atividade (folhas: validado; pais: média ponderada). */
  avanco?: Map<string, number>;
  etapas?: StepDraft[];
  /** Sem onChange, o Gantt é só leitura. */
  onChange?: (atividades: ActivityDraft[], dependencias: DependencyDraft[]) => void;
}

interface Arraste {
  id: string;
  modo: 'mover' | 'inicio' | 'fim';
  x0: number;
  delta: number;
}

/**
 * Cronograma em Gantt (Fase 2A, Bloco B). Na tela larga, linha do tempo com zoom por mês ou
 * semana; no celular, lista hierárquica recolhível. Arrastar e redimensionar têm alternativa
 * pelo teclado (setas e Shift+setas na barra em foco) e pelo formulário.
 */
export function GanttCronograma({
  atividades,
  dependencias,
  inicioVigencia,
  fimVigencia,
  hoje,
  avanco,
  etapas = [],
  onChange,
}: GanttProps) {
  const classe = useClasseDeTela();
  const compacto = classe === 'compacta';
  const editavel = Boolean(onChange);
  const [zoom, setZoom] = useState<Zoom>('mes');
  const [recolhidas, setRecolhidas] = useState<Set<string>>(new Set());
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<
    { tipo: 'editar'; id: string } | { tipo: 'nova'; paiId: string | null } | null
  >(null);
  const [arraste, setArraste] = useState<Arraste | null>(null);
  const [aviso, setAviso] = useState('');

  const nos = useMemo(() => arvore(atividades, recolhidas), [atividades, recolhidas]);
  const linhaDoTempo = useRef<HTMLDivElement>(null);
  // A barra selecionada entra na área visível (a linha do tempo rola na horizontal).
  useEffect(() => {
    if (!selecionada) return;
    linhaDoTempo.current
      ?.querySelector<HTMLElement>(`[data-barra="${selecionada}"]`)
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [selecionada, zoom]);
  const atual = atividades.find((a) => a.id === selecionada) ?? null;

  const aplicar = (
    novas: ActivityDraft[],
    novasDeps: DependencyDraft[] = dependencias,
    id?: string,
  ) => {
    let lista = niveisPelaProfundidade(normalizarCronograma(novas, inicioVigencia, fimVigencia));
    if (id) lista = normalizarCronograma(ajustarPais(lista, id), inicioVigencia, fimVigencia);
    onChange?.(lista, novasDeps);
  };

  const deslocar = (id: string, modo: Arraste['modo'], dias: number) => {
    const alvo = atividades.find((a) => a.id === id);
    if (!alvo || !ehData(alvo.start_date) || !ehData(alvo.end_date) || dias === 0) return;
    let { start_date: inicio, end_date: fim } = alvo;
    if (modo === 'mover' || alvo.is_milestone) {
      inicio = somarDias(inicio, dias);
      fim = somarDias(fim, dias);
    } else if (modo === 'inicio') {
      inicio = somarDias(inicio, dias);
      if (inicio > fim) inicio = fim;
    } else {
      fim = somarDias(fim, dias);
      if (fim < inicio) fim = inicio;
    }
    aplicar(
      atividades.map((a) => (a.id === id ? { ...a, start_date: inicio, end_date: fim } : a)),
      dependencias,
      id,
    );
    setAviso(`${alvo.title || 'Atividade'}: ${formatarData(inicio)} a ${formatarData(fim)}.`);
  };

  const barra = (
    <BarraDeFerramentas
      editavel={editavel}
      zoom={zoom}
      onZoom={compacto ? undefined : setZoom}
      atual={atual}
      podeIndentar={atual ? podeIndentar(atividades, atual.id) : false}
      podeDesindentar={atual ? podeDesindentar(atividades, atual.id) : false}
      onNova={() => setFormulario({ tipo: 'nova', paiId: null })}
      onNovaDentro={() => atual && setFormulario({ tipo: 'nova', paiId: atual.id })}
      onEditar={() => atual && setFormulario({ tipo: 'editar', id: atual.id })}
      onIndentar={() => atual && aplicar(indentar(atividades, atual.id), dependencias, atual.id)}
      onDesindentar={() => atual && aplicar(desindentar(atividades, atual.id))}
      onSubir={() => atual && aplicar(moverEntreIrmas(atividades, atual.id, -1))}
      onDescer={() => atual && aplicar(moverEntreIrmas(atividades, atual.id, 1))}
      onExcluir={() => {
        if (!atual) return;
        const r = excluirComFilhas(atividades, dependencias, atual.id);
        setSelecionada(null);
        aplicar(r.atividades, r.dependencias);
      }}
    />
  );

  const dialogo = editavel ? (
    <Dialog
      aberto={formulario !== null}
      onFechar={() => setFormulario(null)}
      titulo={formulario?.tipo === 'nova' ? 'Nova atividade' : 'Editar atividade'}
      largura="larga"
    >
      {formulario ? (
        <FormularioAtividade
          key={formulario.tipo === 'editar' ? formulario.id : `nova-${formulario.paiId ?? ''}`}
          atividades={atividades}
          dependencias={dependencias}
          etapas={etapas}
          inicioVigencia={inicioVigencia}
          fimVigencia={fimVigencia}
          editando={formulario.tipo === 'editar' ? formulario.id : null}
          paiId={formulario.tipo === 'nova' ? formulario.paiId : null}
          onCancelar={() => setFormulario(null)}
          onSalvar={(lista, deps, id) => {
            setFormulario(null);
            setSelecionada(id);
            aplicar(lista, deps, id);
          }}
        />
      ) : null}
    </Dialog>
  ) : null;

  const alternarRecolhida = (id: string) =>
    setRecolhidas((r) => {
      const n = new Set(r);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (compacto) {
    return (
      <div className="flex flex-col gap-3">
        {barra}
        <ListaHierarquica
          nos={nos}
          avanco={avanco}
          recolhidas={recolhidas}
          selecionada={selecionada}
          editavel={editavel}
          onAlternar={alternarRecolhida}
          onSelecionar={setSelecionada}
        />
        {dialogo}
      </div>
    );
  }

  const datas = atividades.flatMap((a) =>
    ehData(a.start_date) && ehData(a.end_date) ? [a.start_date, a.end_date] : [],
  );
  const limites = [
    ...datas,
    ...(ehData(inicioVigencia) ? [inicioVigencia] : []),
    ...(ehData(fimVigencia) ? [fimVigencia] : []),
  ].sort();
  if (limites.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {barra}
        <p className="text-texto-pequeno text-tinta-suave">
          Informe a vigência na aba 1 para ver o cronograma na linha do tempo.
        </p>
        {dialogo}
      </div>
    );
  }
  const inicio = `${limites[0]!.slice(0, 7)}-01`;
  const ultimo = limites.at(-1)!;
  const fimMes = new Date(Date.UTC(Number(ultimo.slice(0, 4)), Number(ultimo.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);
  const dia = LARGURA_DIA[zoom];
  const largura = (diasEntre(inicio, fimMes) + 1) * dia;
  const x = (iso: string) => diasEntre(inicio, iso) * dia;
  const altura = nos.length * ALTURA_LINHA;
  const linhaDe = new Map(nos.map((n, i) => [n.atividade.id, i]));
  const passo = zoom === 'semana' ? 1 : 7;

  const meses: { x: number; w: number; rotulo: string }[] = [];
  for (let m = inicio; m <= fimMes;) {
    const ano = Number(m.slice(0, 4));
    const mes = Number(m.slice(5, 7));
    const proximo = new Date(Date.UTC(ano, mes, 1)).toISOString().slice(0, 10);
    meses.push({
      x: x(m),
      w: diasEntre(m, proximo) * dia,
      rotulo: `${MESES[mes - 1]}/${String(ano).slice(2)}`,
    });
    m = proximo;
  }
  const semanas: { x: number; rotulo: string }[] = [];
  if (zoom === 'semana') {
    const d0 = new Date(`${inicio}T00:00:00Z`);
    const ateSegunda = (8 - d0.getUTCDay()) % 7;
    for (let s = somarDias(inicio, ateSegunda); s <= fimMes; s = somarDias(s, 7)) {
      semanas.push({ x: x(s), rotulo: `${s.slice(8, 10)}/${s.slice(5, 7)}` });
    }
  }

  const datasEmArraste = (a: ActivityDraft): { inicio: string; fim: string } | null => {
    if (!ehData(a.start_date) || !ehData(a.end_date)) return null;
    if (!arraste || arraste.id !== a.id || arraste.delta === 0) {
      return { inicio: a.start_date, fim: a.end_date };
    }
    const d = arraste.delta;
    if (arraste.modo === 'mover' || a.is_milestone) {
      return { inicio: somarDias(a.start_date, d), fim: somarDias(a.end_date, d) };
    }
    if (arraste.modo === 'inicio') {
      const novo = somarDias(a.start_date, d);
      return { inicio: novo > a.end_date ? a.end_date : novo, fim: a.end_date };
    }
    const novo = somarDias(a.end_date, d);
    return { inicio: a.start_date, fim: novo < a.start_date ? a.start_date : novo };
  };

  const aoApertar = (e: PointerEvent<HTMLButtonElement>, a: ActivityDraft) => {
    setSelecionada(a.id);
    if (!editavel || e.button !== 0) return;
    const caixa = e.currentTarget.getBoundingClientRect();
    const deslocamento = e.clientX - caixa.left;
    const modo: Arraste['modo'] =
      a.is_milestone || caixa.width < 24
        ? 'mover'
        : deslocamento < 8
          ? 'inicio'
          : deslocamento > caixa.width - 8
            ? 'fim'
            : 'mover';
    e.currentTarget.setPointerCapture(e.pointerId);
    setArraste({ id: a.id, modo, x0: e.clientX, delta: 0 });
  };

  const aoTeclar = (e: KeyboardEvent<HTMLButtonElement>, a: ActivityDraft) => {
    if (e.key === 'Enter' && editavel) {
      e.preventDefault();
      setFormulario({ tipo: 'editar', id: a.id });
      return;
    }
    if (!editavel || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const sinal = e.key === 'ArrowLeft' ? -1 : 1;
    deslocar(a.id, e.shiftKey ? 'fim' : 'mover', sinal * passo);
  };

  const setas = dependencias.flatMap((d) => {
    const ia = linhaDe.get(d.predecessor_id);
    const ib = linhaDe.get(d.successor_id);
    const a = atividades.find((t) => t.id === d.predecessor_id);
    const b = atividades.find((t) => t.id === d.successor_id);
    if (ia === undefined || ib === undefined || !a || !b) return [];
    const da = datasEmArraste(a);
    const db = datasEmArraste(b);
    if (!da || !db) return [];
    const x1 = x(da.fim) + dia;
    const y1 = ia * ALTURA_LINHA + ALTURA_LINHA / 2;
    const x2 = x(db.inicio);
    const y2 = ib * ALTURA_LINHA + ALTURA_LINHA / 2;
    const meio = ib > ia ? y2 - ALTURA_LINHA / 2 : y2 + ALTURA_LINHA / 2;
    const caminho =
      x2 >= x1 + 12
        ? `M ${x1} ${y1} H ${x1 + 6} V ${y2} H ${x2 - 2}`
        : `M ${x1} ${y1} H ${x1 + 6} V ${meio} H ${x2 - 10} V ${y2} H ${x2 - 2}`;
    return [<path key={d.id} d={caminho} />];
  });

  return (
    <div className="flex flex-col gap-3">
      {barra}
      <p className="text-texto-meta text-tinta-suave">
        {editavel
          ? `Arraste a barra para mover; as bordas mudam início e fim. No teclado, com a barra em foco: setas movem ${passo === 1 ? '1 dia' : '1 semana'}, Shift+setas mudam o fim e Enter abre o formulário.`
          : 'Barras mais grossas são os níveis mais altos. O preenchimento é o avanço validado.'}
      </p>
      <div className="flex overflow-hidden rounded-controle border border-linha">
        <div className="w-56 shrink-0 border-r border-linha bg-gelo-superficie lg:w-72">
          <div
            className="flex items-end border-b border-linha px-3 pb-2 text-texto-meta font-semibold text-tinta-suave"
            style={{ height: ALTURA_CABECALHO }}
          >
            Atividade
          </div>
          <ul aria-label="Atividades do cronograma">
            {nos.map((n) => (
              <li
                key={n.atividade.id}
                className={`flex items-center gap-1 border-b border-linha pr-2 text-texto-pequeno ${
                  selecionada === n.atividade.id ? 'bg-petroleo-tint' : ''
                }`}
                style={{ height: ALTURA_LINHA, paddingLeft: 4 + n.profundidade * 14 }}
              >
                {n.temFilhas ? (
                  <button
                    type="button"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-controle text-tinta-suave hover:bg-gelo-2"
                    aria-expanded={!recolhidas.has(n.atividade.id)}
                    aria-label={`${recolhidas.has(n.atividade.id) ? 'Mostrar' : 'Esconder'} as atividades de ${n.atividade.title || 'atividade sem título'}`}
                    onClick={() => alternarRecolhida(n.atividade.id)}
                  >
                    {recolhidas.has(n.atividade.id) ? (
                      <CaretRight size={14} aria-hidden="true" />
                    ) : (
                      <CaretDown size={14} aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  <span className="inline-block w-8 shrink-0" aria-hidden="true" />
                )}
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left font-medium text-tinta"
                  title={n.atividade.title}
                  onClick={() => setSelecionada(n.atividade.id)}
                >
                  {n.atividade.title || 'Atividade sem título'}
                </button>
                <span className="shrink-0 text-texto-meta text-tinta-suave">
                  {ROTULO_NIVEL[n.atividade.level]}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div ref={linhaDoTempo} className="min-w-0 flex-1 overflow-x-auto" tabIndex={-1}>
          <div style={{ width: largura }} className="relative">
            <div
              className="relative border-b border-linha bg-gelo-superficie"
              style={{ height: ALTURA_CABECALHO }}
              aria-hidden="true"
            >
              {meses.map((m) => (
                <div
                  key={m.rotulo + m.x}
                  className="absolute top-0 border-l border-linha px-1 pt-1 text-texto-meta text-tinta-suave"
                  style={{
                    left: m.x,
                    width: m.w,
                    height: zoom === 'semana' ? 24 : ALTURA_CABECALHO,
                  }}
                >
                  <span className="dado">{m.rotulo}</span>
                </div>
              ))}
              {semanas.map((s) => (
                <div
                  key={s.rotulo + s.x}
                  className="dado absolute top-6 border-l border-linha/60 px-1 text-texto-meta text-tinta-suave"
                  style={{ left: s.x }}
                >
                  {s.rotulo}
                </div>
              ))}
            </div>
            <div className="relative" style={{ height: altura }}>
              {meses.map((m) => (
                <div
                  key={`grade-${m.x}`}
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 border-l border-linha/60"
                  style={{ left: m.x }}
                />
              ))}
              {nos.map((n, i) => (
                <div
                  key={`linha-${n.atividade.id}`}
                  aria-hidden="true"
                  className={`absolute right-0 left-0 border-b border-linha ${
                    selecionada === n.atividade.id ? 'bg-petroleo-tint/60' : ''
                  }`}
                  style={{ top: i * ALTURA_LINHA, height: ALTURA_LINHA }}
                />
              ))}
              {ehData(hoje) && hoje >= inicio && hoje <= fimMes ? (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 border-l-2 border-dashed border-atrasado-solido"
                  style={{ left: x(hoje) }}
                >
                  <span className="absolute -top-0.5 left-1 rounded-selo bg-gelo-superficie px-1 text-texto-meta font-medium text-atrasado-texto">
                    hoje
                  </span>
                </div>
              ) : null}
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 text-tinta-suave"
                width={largura}
                height={altura}
              >
                <defs>
                  <marker
                    id="gantt-seta"
                    viewBox="0 0 8 8"
                    refX="7"
                    refY="4"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto"
                  >
                    <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
                  </marker>
                </defs>
                <g fill="none" stroke="currentColor" strokeWidth="1.5" markerEnd="url(#gantt-seta)">
                  {setas}
                </g>
              </svg>
              {nos.map((n, i) => {
                const a = n.atividade;
                const d = datasEmArraste(a);
                if (!d) return null;
                const pct = avanco?.get(a.id) ?? 0;
                const rotulo = `${a.title || 'Atividade sem título'}, ${ROTULO_NIVEL[a.level]}: ${
                  a.is_milestone
                    ? `marco em ${formatarData(d.inicio)}`
                    : `${formatarData(d.inicio)} a ${formatarData(d.fim)}`
                }, avanço ${pct}%`;
                if (a.is_milestone) {
                  return (
                    <button
                      key={a.id}
                      data-barra={a.id}
                      type="button"
                      aria-label={rotulo}
                      title={rotulo}
                      className={`absolute size-4 rotate-45 border-2 border-petroleo-escuro bg-pessego focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco ${
                        selecionada === a.id ? 'ring-2 ring-foco' : ''
                      } ${editavel ? 'cursor-grab touch-none' : ''}`}
                      style={{
                        left: x(d.inicio) + dia / 2 - 8,
                        top: i * ALTURA_LINHA + ALTURA_LINHA / 2 - 8,
                      }}
                      onPointerDown={(e) => aoApertar(e, a)}
                      onPointerMove={(e) =>
                        arraste?.id === a.id &&
                        setArraste({
                          ...arraste,
                          delta: Math.round((e.clientX - arraste.x0) / dia),
                        })
                      }
                      onPointerUp={() => {
                        if (arraste?.id === a.id) deslocar(a.id, arraste.modo, arraste.delta);
                        setArraste(null);
                      }}
                      onKeyDown={(e) => aoTeclar(e, a)}
                    />
                  );
                }
                const h = ALTURA_BARRA[a.level];
                return (
                  <button
                    key={a.id}
                    data-barra={a.id}
                    type="button"
                    aria-label={rotulo}
                    title={rotulo}
                    className={`group absolute overflow-hidden rounded-selo border border-petroleo bg-petroleo-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco ${
                      selecionada === a.id ? 'ring-2 ring-foco' : ''
                    } ${editavel ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
                    style={{
                      left: x(d.inicio),
                      width: Math.max(dia, (diasEntre(d.inicio, d.fim) + 1) * dia),
                      top: i * ALTURA_LINHA + (ALTURA_LINHA - h) / 2,
                      height: h,
                    }}
                    onPointerDown={(e) => aoApertar(e, a)}
                    onPointerMove={(e) =>
                      arraste?.id === a.id &&
                      setArraste({ ...arraste, delta: Math.round((e.clientX - arraste.x0) / dia) })
                    }
                    onPointerUp={() => {
                      if (arraste?.id === a.id) deslocar(a.id, arraste.modo, arraste.delta);
                      setArraste(null);
                    }}
                    onPointerCancel={() => setArraste(null)}
                    onKeyDown={(e) => aoTeclar(e, a)}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 bg-petroleo"
                      style={{ width: `${pct}%` }}
                    />
                    {editavel ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize bg-petroleo-escuro/0 group-hover:bg-petroleo-escuro/40"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-petroleo-escuro/0 group-hover:bg-petroleo-escuro/40"
                        />
                      </>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {aviso}
      </p>
      {dialogo}
    </div>
  );
}

function BarraDeFerramentas({
  editavel,
  zoom,
  onZoom,
  atual,
  podeIndentar: indentavel,
  podeDesindentar: desindentavel,
  onNova,
  onNovaDentro,
  onEditar,
  onIndentar,
  onDesindentar,
  onSubir,
  onDescer,
  onExcluir,
}: {
  editavel: boolean;
  zoom: Zoom;
  onZoom?: (z: Zoom) => void;
  atual: ActivityDraft | null;
  podeIndentar: boolean;
  podeDesindentar: boolean;
  onNova: () => void;
  onNovaDentro: () => void;
  onEditar: () => void;
  onIndentar: () => void;
  onDesindentar: () => void;
  onSubir: () => void;
  onDescer: () => void;
  onExcluir: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const nome = atual?.title || 'atividade sem título';
  if (!editavel && !onZoom) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Cronograma">
      {onZoom ? (
        <div
          className="mr-2 inline-flex rounded-controle border border-linha"
          role="group"
          aria-label="Escala"
        >
          {(['mes', 'semana'] as const).map((z) => (
            <button
              key={z}
              type="button"
              aria-pressed={zoom === z}
              className={`min-h-11 px-3 text-texto-pequeno font-medium ${
                zoom === z ? 'bg-petroleo text-sobre-acao' : 'text-tinta hover:bg-gelo-2'
              }`}
              onClick={() => onZoom(z)}
            >
              {z === 'mes' ? 'Mês' : 'Semana'}
            </button>
          ))}
        </div>
      ) : null}
      {editavel ? (
        <>
          <Button variante="secundario" icone={<Plus size={16} />} onClick={onNova}>
            Adicionar atividade
          </Button>
          {atual ? (
            <>
              <Button variante="discreto" icone={<PencilSimpleLine size={16} />} onClick={onEditar}>
                Editar
              </Button>
              <Button
                variante="discreto"
                icone={<Plus size={16} />}
                onClick={onNovaDentro}
                disabled={atual.level === 'MICRO'}
              >
                Adicionar dentro
              </Button>
              <IconButton
                rotulo={`Colocar "${nome}" dentro da atividade de cima`}
                icone={<ArrowRight size={18} />}
                onClick={onIndentar}
                disabled={!indentavel}
              />
              <IconButton
                rotulo={`Tirar "${nome}" de dentro da atividade`}
                icone={<ArrowLeft size={18} />}
                onClick={onDesindentar}
                disabled={!desindentavel}
              />
              <IconButton
                rotulo={`Subir "${nome}"`}
                icone={<ArrowUp size={18} />}
                onClick={onSubir}
              />
              <IconButton
                rotulo={`Descer "${nome}"`}
                icone={<ArrowDown size={18} />}
                onClick={onDescer}
              />
              <IconButton
                rotulo={`Excluir "${nome}"`}
                icone={<Trash size={18} />}
                onClick={() => setConfirmando(true)}
              />
              <Dialog
                aberto={confirmando}
                onFechar={() => setConfirmando(false)}
                titulo="Excluir atividade?"
                descricao={`"${nome}" e as atividades dentro dela saem do cronograma, com as dependências ligadas a elas.`}
              >
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variante="secundario" onClick={() => setConfirmando(false)}>
                    Cancelar
                  </Button>
                  <Button
                    variante="perigo"
                    onClick={() => {
                      setConfirmando(false);
                      onExcluir();
                    }}
                  >
                    Excluir
                  </Button>
                </div>
              </Dialog>
            </>
          ) : (
            <span className="text-texto-meta text-tinta-suave">
              Selecione uma atividade para editar, mover ou excluir.
            </span>
          )}
        </>
      ) : null}
    </div>
  );
}

function ListaHierarquica({
  nos,
  avanco,
  recolhidas,
  selecionada,
  editavel,
  onAlternar,
  onSelecionar,
}: {
  nos: NoDaArvore[];
  avanco?: Map<string, number>;
  recolhidas: Set<string>;
  selecionada: string | null;
  editavel: boolean;
  onAlternar: (id: string) => void;
  onSelecionar: (id: string) => void;
}) {
  if (nos.length === 0) {
    return <p className="text-texto-pequeno text-tinta-suave">Nenhuma atividade no cronograma.</p>;
  }
  return (
    <ul className="flex flex-col border-y border-linha" aria-label="Atividades do cronograma">
      {nos.map((n) => {
        const a = n.atividade;
        const pct = avanco?.get(a.id) ?? 0;
        return (
          <li
            key={a.id}
            className={`flex items-start gap-1 border-b border-linha py-2 pr-1 last:border-b-0 ${
              selecionada === a.id ? 'bg-petroleo-tint' : ''
            }`}
            style={{ paddingLeft: n.profundidade * 14 }}
          >
            {n.temFilhas ? (
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center text-tinta-suave"
                aria-expanded={!recolhidas.has(a.id)}
                aria-label={`${recolhidas.has(a.id) ? 'Mostrar' : 'Esconder'} as atividades de ${a.title || 'atividade sem título'}`}
                onClick={() => onAlternar(a.id)}
              >
                {recolhidas.has(a.id) ? (
                  <CaretRight size={16} aria-hidden="true" />
                ) : (
                  <CaretDown size={16} aria-hidden="true" />
                )}
              </button>
            ) : (
              <span className="inline-block w-11 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              {editavel ? (
                <button
                  type="button"
                  aria-pressed={selecionada === a.id}
                  className="min-h-11 w-full text-left font-medium text-tinta"
                  onClick={() => onSelecionar(a.id)}
                >
                  {a.title || 'Atividade sem título'}
                </button>
              ) : (
                <p className="font-medium text-tinta">{a.title || 'Atividade sem título'}</p>
              )}
              <p className="text-texto-meta text-tinta-suave">
                {ROTULO_NIVEL[a.level]}
                {a.is_milestone ? ' · marco' : ''} ·{' '}
                {ehData(a.start_date) && ehData(a.end_date) ? (
                  <span className="dado">
                    {a.is_milestone
                      ? formatarData(a.start_date)
                      : `${formatarData(a.start_date)} a ${formatarData(a.end_date)}`}
                  </span>
                ) : (
                  `mês ${a.start_month} a ${a.end_month}`
                )}
              </p>
              <div className="mt-1 max-w-xs">
                <BarraProgresso
                  valor={pct}
                  label={`Avanço de ${a.title || 'atividade'}`}
                  mostrarValor
                />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
