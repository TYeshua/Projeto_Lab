import { useMemo } from 'react';
import { BarraProgresso, EmptyState } from '../../components';
import { Warning } from '../../components/icones';
import { formatarData, formatarNumero } from '../../lib/formatos';
import {
  atrasada,
  resumir,
  ROTULO_PRIORIDADE,
  ROTULO_SITUACAO,
  SITUACOES,
  type Coluna,
  type Tarefa,
} from '../../lib/tarefas';
import type { ActivityDraft } from '../plans/planTypes';
import { GanttCronograma } from '../plans/gantt/GanttCronograma';
import { avancoAgregado } from '../plans/hierarquia';

/** Lista: uma linha por tarefa, pelo prazo (sem prazo no fim). Clicar abre o painel. */
export function ListaDeTarefas({
  tarefas,
  colunas,
  hoje,
  fuso,
  onAbrir,
}: {
  tarefas: Tarefa[];
  colunas: Coluna[];
  hoje: string;
  fuso?: string;
  onAbrir: (id: string) => void;
}) {
  const nomeColuna = new Map(colunas.map((c) => [c.id, c.name]));
  const ordenadas = [...tarefas].sort(
    (a, b) =>
      Number(a.status === 'CONCLUIDA') - Number(b.status === 'CONCLUIDA') ||
      (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
      a.title.localeCompare(b.title, 'pt-BR'),
  );
  if (ordenadas.length === 0) {
    return <EmptyState titulo="Nenhuma tarefa com estes filtros." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-texto-pequeno">
        <caption className="sr-only">Tarefas, ordenadas pelo prazo</caption>
        <thead>
          <tr className="border-b border-linha-forte text-left text-texto-meta text-tinta-suave">
            <th scope="col" className="py-2 pr-3 font-medium">
              Tarefa
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Situação
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Prioridade
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Responsáveis
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              Prazo
            </th>
            <th scope="col" className="py-2 font-medium">
              Coluna
            </th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((t) => {
            const atrasou = atrasada(t, hoje);
            return (
              <tr key={t.id} className="border-b border-linha align-top">
                <td className="py-2 pr-3">
                  <button
                    type="button"
                    onClick={() => onAbrir(t.id)}
                    className="min-h-7 text-left font-medium text-tinta hover:underline"
                  >
                    <span
                      className="riscado-animado"
                      data-feito={t.status === 'CONCLUIDA' ? '' : undefined}
                    >
                      {t.title}
                    </span>
                  </button>
                </td>
                <td className="py-2 pr-3 text-tinta">{ROTULO_SITUACAO[t.status]}</td>
                <td className="py-2 pr-3 text-tinta">{ROTULO_PRIORIDADE[t.priority]}</td>
                <td className="py-2 pr-3 text-tinta">
                  {t.responsaveis.map((p) => p.full_name).join(', ') || '—'}
                </td>
                <td
                  className={`py-2 pr-3 ${atrasou ? 'font-medium text-atrasado-texto' : 'text-tinta'}`}
                >
                  {atrasou ? (
                    <span className="inline-flex items-center gap-1">
                      <Warning size={14} aria-hidden="true" />
                      Atrasada ·{' '}
                    </span>
                  ) : null}
                  <span className="dado">
                    {t.due_date ? formatarData(t.due_date, { timeZone: fuso }) : '—'}
                  </span>
                </td>
                <td className="py-2 text-tinta-suave">{nomeColuna.get(t.bucket_id) ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Resumo: contagem por situação e por responsável, com a carga de cada pessoa comparada à
 * mais carregada. Sem horas: o objetivo é distribuir o trabalho, não vigiar.
 */
export function ResumoDasTarefas({ tarefas, hoje }: { tarefas: Tarefa[]; hoje: string }) {
  const r = useMemo(() => resumir(tarefas, hoje), [tarefas, hoje]);
  if (r.total === 0) return <EmptyState titulo="Nenhuma tarefa com estes filtros." />;
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {SITUACOES.map((s) => (
          <div key={s} className="rounded-painel border border-linha bg-gelo-superficie p-3">
            <dt className="text-texto-meta text-tinta-suave">{ROTULO_SITUACAO[s]}</dt>
            <dd className="dado text-titulo-secao text-tinta">
              {formatarNumero(r.porSituacao[s])}
            </dd>
          </div>
        ))}
        <div className="rounded-painel border border-linha bg-gelo-superficie p-3">
          <dt className="text-texto-meta text-tinta-suave">Atrasadas</dt>
          <dd
            className={`dado text-titulo-secao ${r.atrasadas > 0 ? 'text-atrasado-texto' : 'text-tinta'}`}
          >
            {formatarNumero(r.atrasadas)}
          </dd>
        </div>
      </dl>
      <section aria-labelledby="resumo-pessoas">
        <h3 id="resumo-pessoas" className="mb-2 text-texto font-semibold text-tinta">
          Por responsável
        </h3>
        <p className="mb-3 text-texto-meta text-tinta-suave">
          A barra compara as tarefas abertas de cada pessoa com as da mais carregada. Uma tarefa com
          dois responsáveis conta para os dois.
        </p>
        <ul className="flex flex-col gap-3">
          {r.pessoas.map((p) => (
            <li
              key={p.id}
              className="grid grid-cols-1 gap-1 md:grid-cols-[12rem_1fr_auto] md:items-center md:gap-4"
            >
              <span className="truncate text-texto-pequeno font-medium text-tinta">{p.nome}</span>
              <BarraProgresso
                valor={(p.abertas / r.maiorCarga) * 100}
                label={`Carga de ${p.nome}: ${p.abertas} abertas`}
              />
              <span className="text-texto-meta text-tinta-suave">
                <span className="dado text-tinta">{p.abertas}</span> abertas
                {p.atrasadas > 0 ? (
                  <>
                    {' '}
                    · <span className="dado font-medium text-atrasado-texto">
                      {p.atrasadas}
                    </span>{' '}
                    <span className="text-atrasado-texto">atrasadas</span>
                  </>
                ) : null}{' '}
                · <span className="dado">{p.concluidas}</span> concluídas
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/**
 * Cronograma: o Gantt do Bloco B, só leitura. Cada coluna do quadro vira uma linha-mãe e as
 * tarefas com data viram barras (concluída = barra cheia).
 */
export function CronogramaDasTarefas({
  tarefas,
  colunas,
  hoje,
  vigencia,
}: {
  tarefas: Tarefa[];
  colunas: Coluna[];
  hoje: string;
  vigencia: { inicio: string; fim: string } | null;
}) {
  const datadas = tarefas.filter((t) => t.start_date || t.due_date);
  const semData = tarefas.length - datadas.length;
  const modelo = useMemo(() => {
    const inicioDe = (t: Tarefa) => t.start_date ?? t.due_date!;
    const fimDe = (t: Tarefa) => t.due_date ?? t.start_date!;
    const inicios = datadas.map(inicioDe).sort();
    const fins = datadas.map(fimDe).sort();
    const primeiro = inicios[0];
    const ultimo = fins.at(-1);
    if (!primeiro || !ultimo) return null;
    const inicio = vigencia && vigencia.inicio < primeiro ? vigencia.inicio : primeiro;
    const fim = vigencia && vigencia.fim > ultimo ? vigencia.fim : ultimo;
    const mes = (iso: string) =>
      (Number(iso.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 +
      Number(iso.slice(5, 7)) -
      Number(inicio.slice(5, 7)) +
      1;
    const atividades: ActivityDraft[] = [];
    const avanco = new Map<string, number>();
    colunas.forEach((c, i) => {
      const filhas = datadas.filter((t) => t.bucket_id === c.id);
      if (filhas.length === 0) return;
      const ini = filhas.map(inicioDe).sort()[0] ?? inicio;
      const fi = filhas.map(fimDe).sort().at(-1) ?? fim;
      atividades.push({
        id: `coluna-${c.id}`,
        step_id: null,
        title: c.name,
        category: 'METHODOLOGY',
        start_month: mes(ini),
        end_month: mes(fi),
        position: i,
        parent_id: null,
        level: 'MACRO',
        start_date: ini,
        end_date: fi,
        is_milestone: false,
        responsible_id: null,
      });
      filhas.forEach((t, j) => {
        atividades.push({
          id: t.id,
          step_id: null,
          title: t.title,
          category: 'METHODOLOGY',
          start_month: mes(inicioDe(t)),
          end_month: mes(fimDe(t)),
          position: j,
          parent_id: `coluna-${c.id}`,
          level: 'ETAPA',
          start_date: inicioDe(t),
          end_date: fimDe(t),
          is_milestone: false,
          responsible_id: null,
        });
        avanco.set(t.id, t.status === 'CONCLUIDA' ? 100 : 0);
      });
    });
    return { atividades, avanco: avancoAgregado(atividades, avanco), inicio, fim };
  }, [datadas, colunas, vigencia]);

  if (!modelo) {
    return (
      <EmptyState
        titulo="Nenhuma tarefa com datas."
        descricao="Dê início ou prazo às tarefas para vê-las no cronograma."
      />
    );
  }
  return (
    <>
      <p className="mb-3 text-texto-meta text-tinta-suave">
        Barra cheia = tarefa concluída. Para mudar datas, abra a tarefa.
        {semData > 0
          ? ` ${semData} ${semData === 1 ? 'tarefa sem datas fica' : 'tarefas sem datas ficam'} de fora.`
          : ''}
      </p>
      <GanttCronograma
        atividades={modelo.atividades}
        dependencias={[]}
        inicioVigencia={modelo.inicio}
        fimVigencia={modelo.fim}
        hoje={hoje}
        avanco={modelo.avanco}
      />
    </>
  );
}
