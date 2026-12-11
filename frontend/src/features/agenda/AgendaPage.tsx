import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Confirmacao,
  CountBadge,
  Data,
  Dialog,
  EmptyState,
  ErrorState,
  FilterBar,
  LinkButton,
  Menu,
  Pagina,
  Panel,
  StatusTag,
  Tabs,
  TextAreaField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { classesDeBotao } from '../../components/estilos';
import {
  ArrowSquareOut,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Check,
  CheckSquare,
  Clock,
  DownloadSimple,
  MapPin,
  Megaphone,
  Plus,
  Trash,
  Users,
  VideoCamera,
} from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { hojeNoFuso } from '../../lib/formatos';
import type {
  AgendaEventKind,
  AgendaItemRow,
  AgendaItemType,
  AnnouncementSeverity,
  DemandPriority,
  DemandStatus,
  LabAnnouncementRow,
  LabDemandRow,
} from '../../types/domain';
import {
  useAgendaItems,
  useCancelAgendaEvent,
  useCreatableScopes,
  useDeleteAnnouncement,
  useDeleteDemand,
  useMarkAnnouncementRead,
  useMyAnnouncements,
  useMyDemands,
  useSituacaoDoEnvio,
  useTentarEnviarDeNovo,
  useUpdateDemandStatus,
  type SituacaoDoEnvio,
} from './agendaApi';
import { CriarAvisoDialog, CriarDemandaDialog, CriarEventoDialog } from './CriarItensDialogs';
import {
  ANNOUNCEMENT_SEVERITY_LABEL,
  baixarArquivoIcs,
  DEMAND_PRIORITY_LABEL,
  DEMAND_STATUS_LABEL,
  diasDoCalendario,
  EVENT_KIND_LABEL,
  formatarHorarioNoFuso,
  intervaloDoMes,
  rotuloMesAno,
} from './icsExport';
import { Ajuda } from '../ajuda/Ajuda';

type IdAba = 'agenda' | 'demandas' | 'avisos';
type ModalCriacao = 'demanda' | 'evento' | 'aviso' | null;

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

const ROTULO_TIPO_ITEM: Record<AgendaItemType, string> = {
  EVENT: 'Compromisso',
  DEMAND: 'Demanda',
  ANNOUNCEMENT: 'Aviso',
  REPORT_SLOT: 'Relatório',
  TASK: 'Tarefa',
};

function situacaoDemanda(status: DemandStatus, dueDate: string, hoje: string) {
  if (status === 'DONE') return 'validado' as const;
  if (status === 'CANCELLED') return 'neutro' as const;
  if (dueDate < hoje) return 'atrasado' as const;
  if (status === 'IN_PROGRESS') return 'aguardando' as const;
  return 'vez' as const;
}

function situacaoPrioridade(priority: DemandPriority) {
  if (priority === 'URGENT') return 'atrasado' as const;
  if (priority === 'HIGH') return 'ajuste' as const;
  return 'futuro' as const;
}

function situacaoAviso(severity: AnnouncementSeverity) {
  if (severity === 'URGENT') return 'atrasado' as const;
  if (severity === 'IMPORTANT') return 'ajuste' as const;
  return 'aguardando' as const;
}

function seloDoItemNaAgenda(item: AgendaItemRow, hoje: string) {
  if (item.item_type === 'EVENT') {
    const kind = (item.subtype as AgendaEventKind) || 'MEETING';
    return <StatusTag situacao="aguardando" rotulo={EVENT_KIND_LABEL[kind] ?? 'Compromisso'} />;
  }
  if (item.item_type === 'DEMAND') {
    const status = (item.status as DemandStatus) || 'OPEN';
    return (
      <StatusTag
        situacao={situacaoDemanda(status, item.agenda_date, hoje)}
        rotulo={`Demanda · ${DEMAND_STATUS_LABEL[status] ?? status}`}
      />
    );
  }
  if (item.item_type === 'ANNOUNCEMENT') {
    const sev = (item.subtype as AnnouncementSeverity) || 'INFO';
    return (
      <StatusTag
        situacao={situacaoAviso(sev)}
        rotulo={`Aviso · ${ANNOUNCEMENT_SEVERITY_LABEL[sev] ?? sev}`}
      />
    );
  }
  if (item.item_type === 'TASK') {
    // Fase 2A (IA-1): tarefa com prazo atribuída à pessoa (Bloco C).
    return (
      <StatusTag
        situacao={
          item.agenda_date < hoje
            ? 'atrasado'
            : item.status === 'EM_ANDAMENTO'
              ? 'aguardando'
              : 'vez'
        }
        rotulo={item.agenda_date < hoje ? 'Tarefa atrasada' : 'Tarefa'}
      />
    );
  }
  if (item.status === 'VALIDATED') {
    return <StatusTag relatorio="VALIDATED" />;
  }
  if (item.status === 'SUBMITTED') {
    return <StatusTag relatorio="SUBMITTED" />;
  }
  if (item.status === 'NEEDS_ADJUSTMENT') {
    return <StatusTag relatorio="NEEDS_ADJUSTMENT" />;
  }
  if (item.status === 'SCOPE_ALERT') {
    return <StatusTag relatorio="SCOPE_ALERT" />;
  }
  return <StatusTag prazo={item.agenda_date < hoje ? 'atrasado' : 'aberto'} />;
}

// ---------------------------------------------------------------- Aba Agenda

/** IA-4b: o que aconteceu com a reunião no Google Agenda de quem marcou. */
function SeloDoGoogle({
  situacao,
  onTentarDeNovo,
  tentando,
}: {
  situacao: SituacaoDoEnvio | null | undefined;
  onTentarDeNovo: () => void;
  tentando: boolean;
}) {
  // Mesmo selo nos dois estados: a marca gira enquanto envia e vira o visto quando chega.
  if (situacao === 'SINCRONIZADO' || situacao === 'ENVIANDO') {
    const enviado = situacao === 'SINCRONIZADO';
    return (
      <StatusTag
        situacao={enviado ? 'validado' : 'aguardando'}
        rotulo={enviado ? 'No seu Google Agenda' : 'Enviando ao Google Agenda…'}
        marca={enviado ? 'feito' : 'andamento'}
      />
    );
  }
  if (situacao === 'ERRO') {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <StatusTag situacao="atrasado" rotulo="Não foi possível enviar ao Google" />
        <Button variante="discreto" carregando={tentando} onClick={onTentarDeNovo}>
          Tentar de novo
        </Button>
      </span>
    );
  }
  return null;
}

function AbaAgenda({
  hoje,
  diaInicial,
  onConcluirDemanda,
  onCancelarEvento,
  onMarcarAvisoLido,
}: {
  hoje: string;
  /** Dia aberto pela notificação (/agenda?dia=AAAA-MM-DD). */
  diaInicial: string | null;
  onConcluirDemanda: (demandId: string, titulo: string) => void;
  onCancelarEvento: (eventId: string, titulo: string) => void;
  onMarcarAvisoLido: (announcementId: string) => void;
}) {
  const [anoAtual, mesAtual] = useMemo(() => {
    const [a, m] = hoje.split('-').map(Number);
    return [a || 2026, (m || 1) - 1];
  }, [hoje]);
  const [anoInicial, mesInicial] = useMemo(() => {
    const [a, m] = (diaInicial ?? '').split('-').map(Number);
    return a && m ? [a, m - 1] : [anoAtual, mesAtual];
  }, [diaInicial, anoAtual, mesAtual]);

  const [ano, setAno] = useState(anoInicial);
  const [mes, setMes] = useState(mesInicial);
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(diaInicial);
  const [filtroTipo, setFiltroTipo] = useState<AgendaItemType | ''>('');
  const [filtroLab, setFiltroLab] = useState('');

  const { de, ate } = useMemo(() => intervaloDoMes(ano, mes), [ano, mes]);
  const itens = useAgendaItems(de, ate, filtroLab || null);
  const celulas = useMemo(() => diasDoCalendario(ano, mes), [ano, mes]);

  const listaCompleta = useMemo(() => itens.data ?? [], [itens.data]);
  const idsDasReunioes = useMemo(
    () => listaCompleta.filter((i) => i.item_type === 'EVENT').map((i) => i.item_id),
    [listaCompleta],
  );
  const envio = useSituacaoDoEnvio(idsDasReunioes);
  const tentarDeNovo = useTentarEnviarDeNovo();

  const labsDisponiveis = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const item of listaCompleta) mapa.set(item.lab_id, item.lab_name);
    return [...mapa.entries()]
      .map(([valor, rotulo]) => ({ valor, rotulo }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  }, [listaCompleta]);

  const filtrados = useMemo(
    () =>
      listaCompleta.filter((item) => {
        if (filtroTipo && item.item_type !== filtroTipo) return false;
        return true;
      }),
    [listaCompleta, filtroTipo],
  );

  const contagemPorDia = useMemo(() => {
    const mapa = new Map<string, { total: number; temUrgente: boolean; temEvento: boolean }>();
    for (const item of filtrados) {
      const atual = mapa.get(item.agenda_date) ?? {
        total: 0,
        temUrgente: false,
        temEvento: false,
      };
      atual.total += 1;
      if (item.item_type === 'EVENT') atual.temEvento = true;
      if (
        item.priority === 'URGENT' ||
        (item.item_type === 'DEMAND' && item.status !== 'DONE' && item.agenda_date < hoje) ||
        (item.item_type === 'REPORT_SLOT' && item.status === 'OPEN' && item.agenda_date < hoje)
      ) {
        atual.temUrgente = true;
      }
      mapa.set(item.agenda_date, atual);
    }
    return mapa;
  }, [filtrados, hoje]);

  const itensVisiveis = useMemo(
    () => (diaSelecionado ? filtrados.filter((i) => i.agenda_date === diaSelecionado) : filtrados),
    [filtrados, diaSelecionado],
  );

  const mudarMes = (delta: number) => {
    const d = new Date(Date.UTC(ano, mes + delta, 1));
    setAno(d.getUTCFullYear());
    setMes(d.getUTCMonth());
    setDiaSelecionado(null);
  };

  if (itens.isLoading) return <Carregando forma="painel" rotulo="Carregando a agenda…" />;
  if (itens.error) {
    return (
      <ErrorState
        titulo="Não foi possível carregar a agenda."
        erro={itens.error}
        onRetry={() => void itens.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variante="secundario"
            aria-label="Mês anterior"
            onClick={() => mudarMes(-1)}
            icone={<CaretLeft size={16} />}
          >
            Anterior
          </Button>
          <h2 className="min-w-44 text-center text-titulo-secao font-semibold text-tinta">
            {rotuloMesAno(ano, mes)}
          </h2>
          <Button
            variante="secundario"
            aria-label="Próximo mês"
            onClick={() => mudarMes(1)}
            icone={<CaretRight size={16} />}
          >
            Próximo
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variante="discreto"
            onClick={() => {
              setAno(anoAtual);
              setMes(mesAtual);
              setDiaSelecionado(hoje);
            }}
          >
            Hoje
          </Button>
          {diaSelecionado ? (
            <Button variante="secundario" onClick={() => setDiaSelecionado(null)}>
              Ver mês inteiro
            </Button>
          ) : null}
        </div>
      </div>

      <FilterBar
        filtros={[
          {
            id: 'agenda-filtro-tipo',
            rotulo: 'Tipo',
            todos: 'Todos os itens',
            valor: filtroTipo,
            opcoes: (['EVENT', 'DEMAND', 'ANNOUNCEMENT', 'REPORT_SLOT', 'TASK'] as const).map(
              (t) => ({
                valor: t,
                rotulo: ROTULO_TIPO_ITEM[t],
              }),
            ),
            onChange: (v) => setFiltroTipo(v as AgendaItemType | ''),
          },
          ...(labsDisponiveis.length > 1
            ? [
                {
                  id: 'agenda-filtro-lab',
                  rotulo: 'Laboratório',
                  todos: 'Todos os laboratórios',
                  valor: filtroLab,
                  opcoes: labsDisponiveis,
                  onChange: setFiltroLab,
                },
              ]
            : []),
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <Panel tom="superficie" as="section" aria-label={`Calendário de ${rotuloMesAno(ano, mes)}`}>
          <div className="grid grid-cols-7 gap-1 text-center text-texto-meta font-medium text-tinta-suave">
            {DIAS_SEMANA.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {celulas.map((c) => {
              const info = contagemPorDia.get(c.iso);
              const ehHoje = c.iso === hoje;
              const selecionado = c.iso === diaSelecionado;
              return (
                <button
                  key={c.iso}
                  type="button"
                  disabled={!c.noMes}
                  aria-pressed={selecionado}
                  aria-label={
                    info
                      ? `${c.dia}: ${info.total} ${info.total === 1 ? 'item' : 'itens'} na agenda`
                      : `Dia ${c.dia}`
                  }
                  onClick={() => setDiaSelecionado((atual) => (atual === c.iso ? null : c.iso))}
                  className={`flex min-h-11 flex-col items-center justify-center rounded-controle text-texto-pequeno transition-colors duration-[var(--duracao-rapida)] ${
                    !c.noMes
                      ? 'cursor-default text-tinta-suave/40'
                      : selecionado
                        ? 'bg-pessego-tint font-semibold text-tinta ring-2 ring-petroleo'
                        : ehHoje
                          ? 'bg-petroleo-tint font-semibold text-petroleo-link hover:bg-gelo-2'
                          : 'text-tinta hover:bg-gelo-2'
                  }`}
                >
                  <span className="dado">{c.dia}</span>
                  {info && c.noMes ? (
                    <span className="mt-0.5 flex items-center gap-0.5" aria-hidden="true">
                      <span
                        className={`size-1.5 rounded-pilula ${
                          info.temUrgente
                            ? 'bg-atrasado-solido'
                            : info.temEvento
                              ? 'bg-aguardando-solido'
                              : 'bg-petroleo'
                        }`}
                      />
                      {info.total > 1 ? (
                        <span className="dado text-texto-meta leading-none text-tinta-suave">
                          {info.total}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <p className="mt-3 border-t border-linha pt-3 text-texto-meta text-tinta-suave">
            Clique em um dia para filtrar. Prazos de relatórios, demandas, reuniões e avisos com
            data aparecem aqui automaticamente.
          </p>
        </Panel>

        <section aria-label="Compromissos e prazos" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-texto font-semibold text-tinta">
              {diaSelecionado ? (
                <>
                  Itens em <Data valor={diaSelecionado} />
                </>
              ) : (
                <>Itens de {rotuloMesAno(ano, mes)}</>
              )}{' '}
              <span className="dado font-normal text-tinta-suave">({itensVisiveis.length})</span>
            </h3>
          </div>
          {itensVisiveis.length === 0 ? (
            <EmptyState
              titulo={
                diaSelecionado
                  ? 'Nada agendado para este dia.'
                  : 'Nenhum compromisso, demanda ou prazo neste mês.'
              }
              descricao="Quando a coordenação ou orientação criar demandas, reuniões, apresentações ou avisos com data, eles aparecem aqui."
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {itensVisiveis.map((item) => {
                const situacaoDoEnvio =
                  item.item_type === 'EVENT' ? envio.data?.[item.item_id] : null;
                const horaInicio = formatarHorarioNoFuso(item.starts_at, item.lab_timezone);
                const horaFim = formatarHorarioNoFuso(item.ends_at, item.lab_timezone);
                return (
                  <li key={`${item.item_type}-${item.item_id}`}>
                    <Panel
                      tom={
                        item.item_type === 'ANNOUNCEMENT' && item.status === 'UNREAD'
                          ? 'vez'
                          : 'superficie'
                      }
                      as="article"
                      className="flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {seloDoItemNaAgenda(item, hoje)}
                            <span className="dado text-texto-meta text-tinta-suave">
                              <Data valor={item.agenda_date} />
                              {horaInicio ? ` · ${horaInicio}${horaFim ? `–${horaFim}` : ''}` : ''}
                            </span>
                          </div>
                          <h4 className="mt-2 text-texto-destaque font-semibold wrap-break-word text-tinta">
                            {item.title}
                          </h4>
                          <p className="mt-0.5 text-texto-meta text-tinta-suave">
                            {item.lab_name}
                            {item.project_code ? (
                              <>
                                {' · '}
                                <span className="dado" translate="no">
                                  {item.project_code}
                                </span>
                              </>
                            ) : null}
                            {item.creator_name ? ` · por ${item.creator_name}` : ''}
                          </p>
                        </div>
                        <Button
                          variante="discreto"
                          icone={<DownloadSimple size={16} />}
                          onClick={() => baixarArquivoIcs(item)}
                        >
                          Exportar .ics
                        </Button>
                      </div>

                      {item.description ? (
                        <p className="medida text-texto-pequeno whitespace-pre-line text-tinta">
                          {item.description}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-texto-meta text-tinta-suave">
                        {item.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={14} aria-hidden="true" />
                            {item.location}
                          </span>
                        ) : null}
                        {item.meeting_url ? (
                          <a
                            href={item.meeting_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-petroleo-link underline underline-offset-2"
                          >
                            <VideoCamera size={14} aria-hidden="true" />
                            Abrir link da reunião
                            <ArrowSquareOut size={13} aria-hidden="true" />
                          </a>
                        ) : null}
                        {item.people.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Users size={14} aria-hidden="true" />
                            {item.people.map((p) => p.full_name).join(', ')}
                          </span>
                        ) : null}
                        <SeloDoGoogle
                          situacao={situacaoDoEnvio}
                          tentando={tentarDeNovo.isPending}
                          onTentarDeNovo={() => tentarDeNovo.mutate(item.item_id)}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.item_type === 'REPORT_SLOT' && item.link_to ? (
                          <LinkButton variante="secundario" to={item.link_to}>
                            Abrir prazo do relatório
                          </LinkButton>
                        ) : null}
                        {item.item_type === 'DEMAND' && item.status !== 'DONE' ? (
                          <Button
                            variante="secundario"
                            icone={<Check size={16} />}
                            onClick={() => onConcluirDemanda(item.item_id, item.title)}
                          >
                            Concluir demanda
                          </Button>
                        ) : null}
                        {item.item_type === 'ANNOUNCEMENT' && item.status === 'UNREAD' ? (
                          <Button
                            variante="vez"
                            icone={<Check size={16} />}
                            onClick={() => onMarcarAvisoLido(item.item_id)}
                          >
                            Confirmar ciência
                          </Button>
                        ) : null}
                        {item.item_type === 'EVENT' && item.can_manage ? (
                          <Button
                            variante="perigo"
                            onClick={() => onCancelarEvento(item.item_id, item.title)}
                          >
                            Cancelar compromisso
                          </Button>
                        ) : null}
                      </div>
                    </Panel>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Aba Demandas

function AbaDemandas({
  demandas,
  carregando,
  erro,
  onRecarregar,
  hoje,
  onIniciar,
  onPedirConclusao,
  onReabrir,
  onCancelar,
  onExcluir,
}: {
  demandas: LabDemandRow[];
  carregando: boolean;
  erro: unknown;
  onRecarregar: () => void;
  hoje: string;
  onIniciar: (d: LabDemandRow) => void;
  onPedirConclusao: (d: LabDemandRow) => void;
  onReabrir: (d: LabDemandRow) => void;
  onCancelar: (d: LabDemandRow) => void;
  onExcluir: (d: LabDemandRow) => void;
}) {
  const [busca, setBusca] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<DemandStatus | 'ATIVAS' | ''>('ATIVAS');

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return demandas.filter((d) => {
      if (statusFiltro === 'ATIVAS' && (d.status === 'DONE' || d.status === 'CANCELLED')) {
        return false;
      }
      if (statusFiltro && statusFiltro !== 'ATIVAS' && d.status !== statusFiltro) {
        return false;
      }
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.description ?? '').toLowerCase().includes(q) ||
        (d.project_code ?? '').toLowerCase().includes(q) ||
        d.assignees.some((a) => a.full_name.toLowerCase().includes(q))
      );
    });
  }, [demandas, busca, statusFiltro]);

  if (carregando) return <Carregando forma="lista" linhas={4} rotulo="Carregando demandas…" />;
  if (erro) {
    return (
      <ErrorState
        titulo="Não foi possível carregar as demandas."
        erro={erro}
        onRetry={onRecarregar}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <FilterBar
        busca={{
          id: 'filtro-demanda-busca',
          rotulo: 'Buscar demanda',
          placeholder: 'Título, projeto ou encarregado…',
          valor: busca,
          onChange: setBusca,
        }}
        filtros={[
          {
            id: 'filtro-demanda-status',
            rotulo: 'Situação',
            todos: 'Todas as situações',
            valor: statusFiltro,
            opcoes: [
              { valor: 'ATIVAS', rotulo: 'Em aberto e em andamento' },
              { valor: 'OPEN', rotulo: DEMAND_STATUS_LABEL.OPEN },
              { valor: 'IN_PROGRESS', rotulo: DEMAND_STATUS_LABEL.IN_PROGRESS },
              { valor: 'DONE', rotulo: DEMAND_STATUS_LABEL.DONE },
              { valor: 'CANCELLED', rotulo: DEMAND_STATUS_LABEL.CANCELLED },
            ],
            onChange: (v) => setStatusFiltro(v as DemandStatus | 'ATIVAS' | ''),
          },
        ]}
      />

      {filtradas.length === 0 ? (
        <EmptyState
          titulo="Nenhuma demanda encontrada."
          descricao="Demandas criadas pela coordenação ou orientação aparecem aqui e entram automaticamente na agenda."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {filtradas.map((d) => (
            <li key={d.id} data-picotavel={`demanda-${d.id}`}>
              <Panel tom="superficie" as="article" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusTag
                        situacao={situacaoDemanda(d.status, d.due_date, hoje)}
                        rotulo={DEMAND_STATUS_LABEL[d.status]}
                      />
                      <StatusTag
                        situacao={situacaoPrioridade(d.priority)}
                        rotulo={`Prioridade ${DEMAND_PRIORITY_LABEL[d.priority].toLowerCase()}`}
                      />
                      <span className="dado inline-flex items-center gap-1 text-texto-meta text-tinta-suave">
                        <Clock size={14} aria-hidden="true" />
                        <Data valor={d.due_date} />
                        {d.due_time ? ` às ${d.due_time}` : ''}
                      </span>
                    </div>
                    <h3 className="mt-2 text-texto-destaque font-semibold wrap-break-word text-tinta">
                      {d.title}
                    </h3>
                    <p className="mt-0.5 text-texto-meta text-tinta-suave">
                      {d.lab_name}
                      {d.project_code ? (
                        <>
                          {' · '}
                          <span className="dado" translate="no">
                            {d.project_code}
                          </span>{' '}
                          {d.project_title}
                        </>
                      ) : null}
                      {' · criada por '}
                      {d.creator_name}
                    </p>
                  </div>
                </div>

                {d.description ? (
                  <p className="medida text-texto-pequeno whitespace-pre-line text-tinta">
                    {d.description}
                  </p>
                ) : null}

                <p className="inline-flex flex-wrap items-center gap-1.5 text-texto-meta text-tinta-suave">
                  <Users size={14} aria-hidden="true" />
                  <span className="font-medium text-tinta">Encarregados:</span>{' '}
                  {d.assignees.length > 0
                    ? d.assignees.map((a) => a.full_name).join(', ')
                    : 'Toda a equipe do escopo'}
                </p>

                {d.status === 'DONE' && (d.completion_note || d.completed_by_name) ? (
                  <div className="rounded-controle border border-linha bg-gelo p-3 text-texto-pequeno text-tinta">
                    <p className="text-texto-meta font-medium text-tinta-suave">
                      Concluída{d.completed_by_name ? ` por ${d.completed_by_name}` : ''}
                      {d.completed_at ? (
                        <>
                          {' em '}
                          <Data valor={d.completed_at} fuso={d.lab_timezone} />
                        </>
                      ) : null}
                    </p>
                    {d.completion_note ? (
                      <p className="mt-1 whitespace-pre-line">{d.completion_note}</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  {d.status === 'OPEN' ? (
                    <Button variante="secundario" onClick={() => onIniciar(d)}>
                      Marcar em andamento
                    </Button>
                  ) : null}
                  {d.status === 'OPEN' || d.status === 'IN_PROGRESS' ? (
                    <Button
                      variante="principal"
                      icone={<CheckSquare size={16} />}
                      onClick={() => onPedirConclusao(d)}
                    >
                      Concluir
                    </Button>
                  ) : null}
                  {d.status === 'DONE' || d.status === 'CANCELLED' ? (
                    <Button variante="secundario" onClick={() => onReabrir(d)}>
                      Reabrir
                    </Button>
                  ) : null}
                  {d.can_manage && d.status !== 'CANCELLED' && d.status !== 'DONE' ? (
                    <Button variante="discreto" onClick={() => onCancelar(d)}>
                      Cancelar demanda
                    </Button>
                  ) : null}
                  {d.can_manage ? (
                    <Button
                      variante="perigo"
                      icone={<Trash size={16} />}
                      onClick={() => onExcluir(d)}
                    >
                      Excluir
                    </Button>
                  ) : null}
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Aba Avisos

function AbaAvisos({
  avisos,
  carregando,
  erro,
  onRecarregar,
  onMarcarLido,
  onExcluir,
}: {
  avisos: LabAnnouncementRow[];
  carregando: boolean;
  erro: unknown;
  onRecarregar: () => void;
  onMarcarLido: (id: string) => void;
  onExcluir: (a: LabAnnouncementRow) => void;
}) {
  if (carregando) return <Carregando forma="lista" linhas={3} rotulo="Carregando avisos…" />;
  if (erro) {
    return (
      <ErrorState
        titulo="Não foi possível carregar os avisos."
        erro={erro}
        onRetry={onRecarregar}
      />
    );
  }
  if (avisos.length === 0) {
    return (
      <EmptyState
        titulo="Nenhum aviso recebido ou enviado ainda."
        descricao="Comunicados enviados pela coordenação ou orientação ficam registrados aqui com confirmação de leitura."
      />
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {avisos.map((a) => (
        <li key={a.id} data-picotavel={`aviso-${a.id}`}>
          <Panel
            tom={a.is_read ? 'superficie' : 'vez'}
            as="article"
            className="flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusTag
                    situacao={situacaoAviso(a.severity)}
                    rotulo={ANNOUNCEMENT_SEVERITY_LABEL[a.severity]}
                  />
                  {!a.is_read ? <StatusTag situacao="vez" rotulo="Novo" /> : null}
                  {a.reference_date ? (
                    <span className="dado inline-flex items-center gap-1 text-texto-meta text-tinta-suave">
                      <CalendarBlank size={14} aria-hidden="true" />
                      Na agenda em <Data valor={a.reference_date} />
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2 text-texto-destaque font-semibold wrap-break-word text-tinta">
                  {a.title}
                </h3>
                <p className="mt-0.5 text-texto-meta text-tinta-suave">
                  {a.lab_name}
                  {a.project_code ? (
                    <>
                      {' · '}
                      <span className="dado" translate="no">
                        {a.project_code}
                      </span>
                    </>
                  ) : null}
                  {' · enviado por '}
                  {a.creator_name} em <Data valor={a.created_at} fuso={a.lab_timezone} />
                </p>
              </div>
              <span className="dado text-texto-meta text-tinta-suave">
                {a.read_count} {a.read_count === 1 ? 'ciente' : 'cientes'}
              </span>
            </div>

            <p className="medida text-texto whitespace-pre-line text-tinta">{a.body}</p>

            {a.targets.length > 0 ? (
              <p className="text-texto-meta text-tinta-suave">
                Destinatários: {a.targets.map((t) => t.full_name).join(', ')}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {!a.is_read ? (
                <Button
                  variante="vez"
                  icone={<Check size={16} />}
                  onClick={() => onMarcarLido(a.id)}
                >
                  Confirmar ciência
                </Button>
              ) : null}
              {a.can_manage ? (
                <Button variante="perigo" icone={<Trash size={16} />} onClick={() => onExcluir(a)}>
                  Remover aviso
                </Button>
              ) : null}
            </div>
          </Panel>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- Página principal

export function AgendaPage() {
  const [busca, setBusca] = useSearchParams();
  const abaUrl = busca.get('aba');
  const aba: IdAba = abaUrl === 'demandas' || abaUrl === 'avisos' ? abaUrl : 'agenda';
  const criarUrl = busca.get('criar');
  const labUrl = busca.get('lab');
  const projetoUrl = busca.get('projeto');
  const diaParam = busca.get('dia');
  const diaUrl = diaParam && /^\d{4}-\d{2}-\d{2}$/.test(diaParam) ? diaParam : null;

  const [modal, setModal] = useState<ModalCriacao>(() =>
    criarUrl === 'demanda' || criarUrl === 'evento' || criarUrl === 'aviso' ? criarUrl : null,
  );
  const [concluindo, setConcluindo] = useState<{ id: string; titulo: string } | null>(null);
  const [notaConclusao, setNotaConclusao] = useState('');
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);

  const scopes = useCreatableScopes();
  const demandas = useMyDemands();
  const avisos = useMyAnnouncements();
  const atualizarDemanda = useUpdateDemandStatus();
  const excluirDemanda = useDeleteDemand();
  const marcarAvisoLido = useMarkAnnouncementRead();
  const excluirAviso = useDeleteAnnouncement();
  const cancelarEvento = useCancelAgendaEvent();
  const { mostrar: avisar } = useToast();

  const hoje = hojeNoFuso();
  const podeCriar = (scopes.data?.labs.length ?? 0) > 0;
  const demandasAbertas = (demandas.data ?? []).filter(
    (d) => d.status === 'OPEN' || d.status === 'IN_PROGRESS',
  ).length;
  const avisosNaoLidos = (avisos.data ?? []).filter((a) => !a.is_read).length;

  const mudarAba = (nova: IdAba) => {
    setBusca(nova === 'agenda' ? {} : { aba: nova }, { replace: true });
  };

  const fecharModal = () => {
    setModal(null);
    if (criarUrl) {
      setBusca(aba === 'agenda' ? {} : { aba }, { replace: true });
    }
  };

  const erroAcao =
    atualizarDemanda.error ??
    excluirDemanda.error ??
    marcarAvisoLido.error ??
    excluirAviso.error ??
    cancelarEvento.error;

  const escopoInicial = useMemo(
    () => ({ labId: labUrl, projectId: projetoUrl }),
    [labUrl, projetoUrl],
  );

  return (
    <Pagina
      titulo="Agenda"
      aoLado={<Ajuda chave="agenda" nome="Agenda" sobreFaixa />}
      contexto="Reuniões, apresentações, demandas, avisos e prazos de relatórios em um só lugar"
      acoes={
        podeCriar ? (
          <div className="flex flex-wrap gap-2">
            <Button variante="vez" icone={<Plus size={16} />} onClick={() => setModal('demanda')}>
              Nova demanda
            </Button>
            <Menu
              rotulo="Outras ações da agenda"
              nomeNoConteudo
              classeBotao={classesDeBotao({ variante: 'secundario', sobreFaixa: true })}
              conteudoDoBotao={
                <>
                  <CalendarBlank size={16} aria-hidden="true" />
                  Agendar ou avisar
                </>
              }
              itens={[
                {
                  rotulo: 'Marcar reunião ou apresentação',
                  icone: <CalendarBlank size={18} />,
                  aoEscolher: () => setModal('evento'),
                },
                {
                  rotulo: 'Enviar aviso',
                  icone: <Megaphone size={18} />,
                  aoEscolher: () => setModal('aviso'),
                },
                {
                  rotulo: 'Adicionar demanda',
                  icone: <CheckSquare size={18} />,
                  aoEscolher: () => setModal('demanda'),
                },
              ]}
            />
          </div>
        ) : null
      }
    >
      {erroAcao ? (
        <div className="mb-4">
          <Aviso tom="erro">
            {mensagemParaUsuario(erroAcao, 'Não foi possível concluir a ação. Tente de novo.')}
          </Aviso>
        </div>
      ) : null}

      <Tabs
        rotulo="Seções da agenda"
        idBase="agenda"
        ativa={aba}
        onMudar={(id) => mudarAba(id as IdAba)}
        abas={[
          { id: 'agenda', rotulo: 'Calendário e agenda' },
          {
            id: 'demandas',
            rotulo: 'Demandas',
            extra:
              demandasAbertas > 0 ? (
                <CountBadge
                  valor={demandasAbertas}
                  tom="navegacao"
                  rotulo={`${demandasAbertas} demanda(s) em aberto`}
                />
              ) : null,
          },
          {
            id: 'avisos',
            rotulo: 'Avisos',
            extra:
              avisosNaoLidos > 0 ? (
                <CountBadge
                  valor={avisosNaoLidos}
                  tom="navegacao"
                  rotulo={`${avisosNaoLidos} aviso(s) sem confirmação`}
                />
              ) : null,
          },
        ]}
      >
        {aba === 'agenda' ? (
          <AbaAgenda
            hoje={hoje}
            diaInicial={diaUrl}
            onConcluirDemanda={(id, titulo) => {
              setNotaConclusao('');
              setConcluindo({ id, titulo });
            }}
            onCancelarEvento={(eventId, titulo) =>
              setConfirmacao({
                titulo: 'Cancelar compromisso?',
                texto: `“${titulo}” sairá da agenda de todos os participantes.`,
                rotulo: 'Cancelar compromisso',
                acao: async () => {
                  await cancelarEvento.mutateAsync(eventId);
                  avisar('Compromisso cancelado.');
                },
              })
            }
            onMarcarAvisoLido={(id) =>
              marcarAvisoLido.mutate(id, {
                onSuccess: () => avisar('Ciência registrada.'),
              })
            }
          />
        ) : null}

        {aba === 'demandas' || aba === 'avisos' ? (
          <div className="mb-3 flex justify-end">
            {aba === 'demandas' ? (
              <Ajuda chave="demandas" nome="Demandas" />
            ) : (
              <Ajuda chave="avisos" nome="Avisos" />
            )}
          </div>
        ) : null}
        {aba === 'demandas' ? (
          <AbaDemandas
            demandas={demandas.data ?? []}
            carregando={demandas.isLoading}
            erro={demandas.error}
            onRecarregar={() => void demandas.refetch()}
            hoje={hoje}
            onIniciar={(d) =>
              atualizarDemanda.mutate(
                { demandId: d.id, status: 'IN_PROGRESS' },
                { onSuccess: () => avisar('Demanda marcada em andamento.') },
              )
            }
            onPedirConclusao={(d) => {
              setNotaConclusao('');
              setConcluindo({ id: d.id, titulo: d.title });
            }}
            onReabrir={(d) =>
              atualizarDemanda.mutate(
                { demandId: d.id, status: 'OPEN' },
                { onSuccess: () => avisar('Demanda reaberta.') },
              )
            }
            onCancelar={(d) =>
              setConfirmacao({
                titulo: 'Cancelar demanda?',
                texto: `“${d.title}” sai da lista de pendências e da agenda.`,
                rotulo: 'Cancelar demanda',
                acao: async () => {
                  await atualizarDemanda.mutateAsync({ demandId: d.id, status: 'CANCELLED' });
                  avisar('Demanda cancelada.');
                },
              })
            }
            onExcluir={(d) =>
              setConfirmacao({
                titulo: 'Excluir demanda?',
                texto: `“${d.title}” será removida definitivamente.`,
                rotulo: 'Excluir demanda',
                picotar: `[data-picotavel="demanda-${d.id}"]`,
                acao: async () => {
                  await excluirDemanda.mutateAsync(d.id);
                  avisar('Demanda excluída.');
                },
              })
            }
          />
        ) : null}

        {aba === 'avisos' ? (
          <AbaAvisos
            avisos={avisos.data ?? []}
            carregando={avisos.isLoading}
            erro={avisos.error}
            onRecarregar={() => void avisos.refetch()}
            onMarcarLido={(id) =>
              marcarAvisoLido.mutate(id, {
                onSuccess: () => avisar('Ciência registrada.'),
              })
            }
            onExcluir={(a) =>
              setConfirmacao({
                titulo: 'Remover aviso?',
                texto: `“${a.title}” deixará de aparecer para todos os destinatários.`,
                rotulo: 'Remover aviso',
                picotar: `[data-picotavel="aviso-${a.id}"]`,
                acao: async () => {
                  await excluirAviso.mutateAsync(a.id);
                  avisar('Aviso removido.');
                },
              })
            }
          />
        ) : null}
      </Tabs>

      {scopes.data && modal === 'demanda' ? (
        <CriarDemandaDialog
          aberto
          onFechar={fecharModal}
          scopes={scopes.data}
          inicial={escopoInicial}
        />
      ) : null}

      {scopes.data && modal === 'evento' ? (
        <CriarEventoDialog
          aberto
          onFechar={fecharModal}
          scopes={scopes.data}
          inicial={escopoInicial}
        />
      ) : null}

      {scopes.data && modal === 'aviso' ? (
        <CriarAvisoDialog
          aberto
          onFechar={fecharModal}
          scopes={scopes.data}
          inicial={escopoInicial}
        />
      ) : null}

      <Dialog
        aberto={concluindo !== null}
        onFechar={() => setConcluindo(null)}
        titulo="Concluir demanda"
        descricao={concluindo?.titulo}
      >
        <div className="flex flex-col gap-4">
          <TextAreaField
            id="nota-conclusao-demanda"
            label="Observação ou entrega (opcional)"
            rows={3}
            maxLength={2000}
            placeholder="Ex.: Arquivo atualizado na pasta compartilhada…"
            value={notaConclusao}
            onChange={(e) => setNotaConclusao(e.target.value)}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={() => setConcluindo(null)}>
              Voltar
            </Button>
            <Button
              carregando={atualizarDemanda.isPending}
              onClick={() => {
                if (!concluindo) return;
                atualizarDemanda.mutate(
                  {
                    demandId: concluindo.id,
                    status: 'DONE',
                    completionNote: notaConclusao.trim() || null,
                  },
                  {
                    onSuccess: () => {
                      avisar('Demanda concluída.');
                      setConcluindo(null);
                    },
                  },
                );
              }}
            >
              Confirmar conclusão
            </Button>
          </div>
        </div>
      </Dialog>

      <Confirmacao
        pedido={confirmacao}
        onFechar={() => setConfirmacao(null)}
        carregando={
          atualizarDemanda.isPending ||
          excluirDemanda.isPending ||
          excluirAviso.isPending ||
          cancelarEvento.isPending
        }
      />
    </Pagina>
  );
}
