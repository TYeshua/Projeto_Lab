import { useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Checkbox,
  Confirmacao,
  CountBadge,
  Data,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  FilterBar,
  LevelTag,
  LinkButton,
  Menu,
  Pagina,
  Panel,
  SelectField,
  StatusTag,
  Tabs,
  TextAreaField,
  TextField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { classesDeBotao } from '../../components/estilos';
import {
  CalendarBlank,
  CheckCircle,
  CheckSquare,
  Copy,
  DotsThree,
  FileText,
  Megaphone,
  QrCode,
} from '../../components/icones';
import {
  ACADEMIC_LEVELS,
  ACADEMIC_LEVEL_LABEL,
  AVISO_NIVEL_ORIENTACAO,
  precisaAvisoNivelOrientacao,
} from '../../lib/academicLevel';
import { EnviarConvitePorEmail } from '../invites/EnviarConvitePorEmail';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import { MOTIVOS, ROTULO_MOTIVO_SAIDA, rotuloDoMotivo, type LeftReason } from '../../lib/egressos';
import { formatarData } from '../../lib/formatos';
import type {
  AcademicLevel,
  InviteRow,
  MemberRole,
  MemberRow,
  ProfilePrivate,
  RemoveMemberResult,
  UmbrellaProject,
} from '../../types/domain';
import { AvatarDaPessoa } from '../profile/AvatarDaPessoa';
import { useMatriculasDosMembros } from '../profile/profileApi';
import { hojeIsoLocal } from '../reports/reportUtils';
import { CriarPlanoDialog } from '../plans/CriarPlanoDialog';
import { InviteQrCode } from './InviteQrCode';
import {
  inviteLink,
  useAddMentorship,
  useApproveMembership,
  useApprovePendingMembers,
  useCreateInvite,
  useMentorships,
  useProject,
  useProjectInvites,
  useProjectMembers,
  useReactivateMember,
  useRejectMembership,
  useRemoveMember,
  useRemoveMentorship,
  useRevokeInvite,
  useSaveProject,
  useSetMemberRole,
  type SaidaDoMembro,
} from './labApi';
import { Ajuda } from '../ajuda/Ajuda';

const ROLE_LABEL: Record<MemberRole, string> = {
  RESEARCHER: 'Pesquisador(a)',
  COLLABORATOR: 'Colaborador(a)',
  REVIEWER: 'Supervisor(a)',
};

type IdDaAba = 'membros' | 'orientacoes' | 'convites';

/** Redireciona a rota antiga /lab/projetos/:id para /lab/:labId/projetos/:id (A2). */
export function LegacyProjectRedirect() {
  const { id = '' } = useParams();
  const projeto = useProject(id);
  if (projeto.isLoading) return <Carregando forma="pagina" rotulo="Abrindo o projeto…" />;
  if (projeto.error || !projeto.data) {
    return (
      <Pagina titulo="Projeto">
        <ErrorState
          titulo="Não foi possível abrir este projeto."
          erro={projeto.error}
          onRetry={() => void projeto.refetch()}
        />
      </Pagina>
    );
  }
  return <Navigate to={`/lab/${projeto.data.lab_id}/projetos/${projeto.data.id}`} replace />;
}

export function ProjectPage() {
  const { id = '', labId } = useParams();
  const projeto = useProject(id);
  const membros = useProjectMembers(id);
  // A aba fica na URL (?aba=convites) para poder ser compartilhada e voltar com o histórico.
  const [busca, setBusca] = useSearchParams();
  const abaDaUrl = busca.get('aba');
  const aba: IdDaAba = abaDaUrl === 'orientacoes' || abaDaUrl === 'convites' ? abaDaUrl : 'membros';
  const setAba = (nova: IdDaAba) =>
    setBusca(nova === 'membros' ? {} : { aba: nova }, { replace: true });
  const [confirmarAtivo, setConfirmarAtivo] = useState(false);
  const [criarPlano, setCriarPlano] = useState(false);

  if (projeto.isLoading) return <Carregando forma="pagina" rotulo="Carregando o projeto…" />;
  if (projeto.error || !projeto.data) {
    return (
      <Pagina
        titulo="Projeto"
        trilha={[{ rotulo: 'Laboratórios', para: '/lab' }, { rotulo: 'Projeto' }]}
      >
        <ErrorState
          titulo="Não foi possível abrir este projeto."
          erro={projeto.error}
          onRetry={() => void projeto.refetch()}
          acao={
            <LinkButton variante="discreto" to="/lab">
              Voltar aos laboratórios
            </LinkButton>
          }
        />
      </Pagina>
    );
  }

  const p = projeto.data;
  const effectiveLabId = labId ?? p.lab_id;
  const pendentes = (membros.data ?? []).filter((m) => m.status === 'PENDING').length;

  return (
    <Pagina
      titulo={p.code}
      tituloDaAba={`Projeto ${p.code}`}
      trilha={[
        { rotulo: 'Laboratórios', para: '/lab' },
        { rotulo: p.lab?.name ?? 'Laboratório', para: `/lab/${effectiveLabId}` },
        { rotulo: p.code },
      ]}
      aoLado={
        p.active ? null : <StatusTag situacao="neutro" rotulo="Desativado" icone="Prohibit" />
      }
      contexto={
        <>
          {p.title}
          {p.lab?.name ? ` · ${p.lab.name}` : ''}
        </>
      }
      acoes={
        <>
          <LinkButton
            variante="secundario"
            sobreFaixa
            to={`/lab/${effectiveLabId}/projetos/${id}/tarefas`}
            icone={<CheckCircle size={18} />}
          >
            Tarefas
          </LinkButton>
          <LinkButton
            variante="secundario"
            sobreFaixa
            to={`/lab/${effectiveLabId}/projetos/${id}/relatorio-geral`}
            icone={<FileText size={18} />}
          >
            Relatório geral
          </LinkButton>
          <Menu
            rotulo="Mais ações do projeto"
            nomeNoConteudo
            classeBotao={classesDeBotao({ variante: 'secundario', sobreFaixa: true })}
            conteudoDoBotao={
              <>
                <DotsThree size={18} aria-hidden="true" />
                Mais ações
                <span className="sr-only"> do projeto</span>
              </>
            }
            itens={[
              {
                rotulo: 'Criar plano para alguém',
                aoEscolher: () => setCriarPlano(true),
                icone: <FileText size={18} />,
              },
              {
                rotulo: 'Adicionar demanda',
                para: `/agenda?criar=demanda&lab=${effectiveLabId}&projeto=${p.id}`,
                icone: <CheckSquare size={18} />,
              },
              {
                rotulo: 'Marcar reunião ou apresentação',
                para: `/agenda?criar=evento&lab=${effectiveLabId}&projeto=${p.id}`,
                icone: <CalendarBlank size={18} />,
              },
              {
                rotulo: 'Enviar aviso ao projeto',
                para: `/agenda?criar=aviso&lab=${effectiveLabId}&projeto=${p.id}`,
                icone: <Megaphone size={18} />,
              },
              { tipo: 'separador' },
              {
                rotulo: p.active ? 'Desativar projeto' : 'Ativar projeto',
                perigo: p.active,
                aoEscolher: () => setConfirmarAtivo(true),
              },
            ]}
          />
        </>
      }
    >
      <Tabs
        rotulo="Seções do projeto"
        idBase="projeto"
        ativa={aba}
        onMudar={(a) => setAba(a as IdDaAba)}
        abas={[
          {
            id: 'membros',
            rotulo: 'Membros',
            extra:
              pendentes > 0 ? (
                <CountBadge
                  valor={pendentes}
                  tom="navegacao"
                  rotulo={pendentes === 1 ? 'pedido de entrada' : 'pedidos de entrada'}
                />
              ) : null,
          },
          { id: 'orientacoes', rotulo: 'Orientações' },
          { id: 'convites', rotulo: 'Convites' },
        ]}
      >
        {aba === 'membros' ? (
          <MembersTab projectId={id} fuso={projeto.data?.lab?.timezone} />
        ) : null}
        {aba === 'orientacoes' ? <MentorshipsTab projectId={id} /> : null}
        {aba === 'convites' ? <InvitesTab projectId={id} /> : null}
      </Tabs>

      <CriarPlanoDialog projectId={id} aberto={criarPlano} onFechar={() => setCriarPlano(false)} />
      <Dialog
        aberto={confirmarAtivo}
        onFechar={() => setConfirmarAtivo(false)}
        titulo={p.active ? 'Desativar este projeto?' : 'Ativar este projeto?'}
      >
        <AtivacaoDoProjeto project={p} onPronto={() => setConfirmarAtivo(false)} />
      </Dialog>
    </Pagina>
  );
}

function AtivacaoDoProjeto({
  project,
  onPronto,
}: {
  project: UmbrellaProject;
  onPronto: () => void;
}) {
  const save = useSaveProject();
  const desativar = project.active;
  return (
    <div className="flex flex-col gap-4">
      <p className="medida text-texto text-tinta">
        {desativar
          ? 'O projeto sai da lista de projetos ativos do laboratório. Membros, planos e relatórios continuam guardados, e você pode ativá-lo de novo quando quiser.'
          : 'O projeto volta para a lista de projetos ativos do laboratório.'}
      </p>
      {save.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(
            save.error,
            'Não foi possível mudar a situação do projeto. Tente de novo.',
          )}
        </Aviso>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variante="secundario" onClick={onPronto}>
          Cancelar
        </Button>
        <Button
          variante={desativar ? 'perigo' : 'principal'}
          carregando={save.isPending}
          onClick={() =>
            save.mutate(
              {
                id: project.id,
                labId: project.lab_id,
                code: project.code,
                title: project.title,
                active: !project.active,
              },
              { onSuccess: onPronto },
            )
          }
        >
          {desativar ? 'Desativar projeto' : 'Ativar projeto'}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- membros

function MembersTab({ projectId, fuso }: { projectId: string; fuso?: string }) {
  const membros = useProjectMembers(projectId);
  const aprovar = useApproveMembership(projectId);
  const recusar = useRejectMembership(projectId);
  const aprovarTodos = useApprovePendingMembers(projectId);
  const mudarPapel = useSetMemberRole(projectId);
  const remover = useRemoveMember(projectId);
  const reativar = useReactivateMember(projectId);

  const [busca, setBusca] = useState('');
  const [filtroPapel, setFiltroPapel] = useState<MemberRole | ''>('');
  const [filtroNivel, setFiltroNivel] = useState<AcademicLevel | ''>('');
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const [bloqueioRemocao, setBloqueioRemocao] = useState<{
    member: MemberRow;
    planos: RemoveMemberResult['planos_ativos'];
    saida: SaidaDoMembro;
  } | null>(null);
  // Fase 2A (Bloco F): a saída pede data, motivo e observação.
  const [saindo, setSaindo] = useState<MemberRow | null>(null);

  const lista = useMemo(() => membros.data ?? [], [membros.data]);
  const pendentes = lista.filter((m) => m.status === 'PENDING');
  const ativos = useMemo(() => lista.filter((m) => m.status === 'ACTIVE'), [lista]);
  const removidos = lista.filter((m) => m.status === 'REMOVED');

  // Fase 2A (A1): matrícula só chega para a coordenação e a vice (RLS em profile_private).
  const matriculas = useMatriculasDosMembros(
    lista.map((m) => m.user_id),
    true,
  );

  const ativosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return ativos.filter((m) => {
      if (filtroPapel && m.role !== filtroPapel) return false;
      if (filtroNivel && m.user?.academic_level !== filtroNivel) return false;
      if (q && !(m.user?.full_name ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ativos, busca, filtroPapel, filtroNivel]);

  if (membros.isLoading) return <Carregando rotulo="Carregando membros…" linhas={4} />;
  if (membros.error) {
    return (
      <ErrorState
        titulo="Não foi possível carregar os membros."
        erro={membros.error}
        onRetry={() => void membros.refetch()}
      />
    );
  }

  const erroMutacao =
    aprovar.error ??
    recusar.error ??
    aprovarTodos.error ??
    mudarPapel.error ??
    remover.error ??
    reativar.error;

  const nomeDe = (m: MemberRow) => m.user?.full_name ?? 'este membro';
  const pedirRemocao = (m: MemberRow) => {
    remover.reset();
    setSaindo(m);
  };
  const registrarSaida = async (m: MemberRow, saida: SaidaDoMembro) => {
    const res = await remover.mutateAsync({ membershipId: m.id, ...saida });
    setSaindo(null);
    if (!res.ok) setBloqueioRemocao({ member: m, planos: res.planos_ativos, saida });
  };
  const pedirRecusa = (m: MemberRow) =>
    setConfirmacao({
      titulo: 'Recusar o pedido?',
      texto: `${nomeDe(m)} não entra no projeto. Para entrar depois, precisa de um novo pedido.`,
      rotulo: 'Recusar pedido',
      acao: () => recusar.mutateAsync(m.id),
    });

  return (
    <div className="flex flex-col gap-8">
      {erroMutacao ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(erroMutacao, 'Não foi possível concluir a ação. Tente de novo.')}
        </Aviso>
      ) : null}

      {pendentes.length > 0 ? (
        <Panel tom="superficie" aria-labelledby="pedidos-pendentes">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pedidos-pendentes" className="text-titulo-secao font-semibold text-tinta">
              Pedidos pendentes ({pendentes.length})
            </h2>
            {pendentes.length > 1 ? (
              <Button
                variante="secundario"
                carregando={aprovarTodos.isPending}
                onClick={() => aprovarTodos.mutate()}
              >
                Aprovar todos os pendentes
              </Button>
            ) : null}
          </div>
          <ul className="mt-3 divide-y divide-linha">
            {pendentes.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <NomeDoMembro member={m} />
                <div className="flex gap-2">
                  <Button onClick={() => aprovar.mutate(m.id)} disabled={aprovar.isPending}>
                    Aprovar
                  </Button>
                  <Button variante="secundario" onClick={() => pedirRecusa(m)}>
                    Recusar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <section aria-labelledby="membros-ativos">
        <h2 id="membros-ativos" className="mb-4 text-titulo-secao font-semibold text-tinta">
          Membros ativos ({ativos.length})
        </h2>
        {ativos.length === 0 ? (
          <EmptyState
            titulo="Ninguém ativo ainda."
            descricao={
              pendentes.length > 0
                ? 'Aprove os pedidos acima para que entrem no projeto.'
                : 'Gere um link na aba Convites e envie para a equipe.'
            }
          />
        ) : (
          <>
            <FilterBar
              busca={{
                id: 'filtro-membro-busca',
                rotulo: 'Buscar por nome',
                placeholder: 'Nome do membro',
                valor: busca,
                onChange: setBusca,
              }}
              filtros={[
                {
                  id: 'filtro-membro-papel',
                  rotulo: 'Papel',
                  todos: 'Todos os papéis',
                  valor: filtroPapel,
                  opcoes: (['RESEARCHER', 'COLLABORATOR', 'REVIEWER'] as const).map((r) => ({
                    valor: r,
                    rotulo: ROLE_LABEL[r],
                  })),
                  onChange: (v) => setFiltroPapel(v as MemberRole | ''),
                },
                {
                  id: 'filtro-membro-nivel',
                  rotulo: 'Nível',
                  todos: 'Todos os níveis',
                  valor: filtroNivel,
                  opcoes: ACADEMIC_LEVELS.map((l) => ({
                    valor: l,
                    rotulo: ACADEMIC_LEVEL_LABEL[l],
                  })),
                  onChange: (v) => setFiltroNivel(v as AcademicLevel | ''),
                },
              ]}
            />
            <div className="mt-4">
              <DataTable
                legenda="Membros ativos do projeto"
                linhas={ativosFiltrados}
                chave={(m) => m.id}
                vazio={
                  <p className="py-6 text-texto-pequeno text-tinta-suave">
                    Nenhum membro corresponde aos filtros.
                  </p>
                }
                colunas={[
                  {
                    chave: 'nome',
                    titulo: 'Nome',
                    principal: true,
                    render: (m) => (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <AvatarDaPessoa
                          userId={m.user_id}
                          fotoEm={m.user?.avatar_updated_at}
                          nome={m.user?.full_name ?? 'Usuário'}
                          tamanho="pequeno"
                        />
                        <Link
                          to={`/pessoas/${m.user_id}`}
                          className="text-tinta underline-offset-2 hover:text-petroleo-link hover:underline"
                        >
                          {m.user?.full_name ?? 'Usuário'}
                        </Link>
                        <LevelTag level={m.user?.academic_level} />
                      </span>
                    ),
                  },
                  { chave: 'papel', titulo: 'Papel', render: (m) => ROLE_LABEL[m.role] },
                  {
                    chave: 'matricula',
                    titulo: 'Matrícula',
                    prioridade: 3,
                    render: (m) => <Matricula dados={matriculas.data?.get(m.user_id)} />,
                  },
                  {
                    chave: 'acoes',
                    titulo: 'Ações',
                    render: (m) => (
                      <Menu
                        rotulo={`Ações para ${m.user?.full_name ?? 'este membro'}`}
                        classeBotao={classesDeBotao({ variante: 'discreto', className: 'px-3' })}
                        conteudoDoBotao={<DotsThree size={20} aria-hidden="true" />}
                        itens={[
                          { tipo: 'grupo', rotulo: 'Papel no projeto' },
                          ...(['RESEARCHER', 'COLLABORATOR', 'REVIEWER'] as const).map((r) => ({
                            tipo: 'radio' as const,
                            rotulo: ROLE_LABEL[r],
                            marcado: m.role === r,
                            aoEscolher: () => {
                              if (m.role !== r) mudarPapel.mutate({ membershipId: m.id, role: r });
                            },
                          })),
                          { tipo: 'separador' },
                          {
                            rotulo: 'Remover do projeto',
                            perigo: true,
                            aoEscolher: () => pedirRemocao(m),
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </>
        )}
      </section>

      {removidos.length > 0 ? (
        <section aria-labelledby="membros-removidos" className="border-t border-linha pt-6">
          <h2 id="membros-removidos" className="mb-3 text-texto font-semibold text-tinta">
            Membros removidos ({removidos.length})
          </h2>
          <ul className="divide-y divide-linha">
            {removidos.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <NomeDoMembro member={m} />
                  {m.left_at ? (
                    <p className="text-texto-meta text-tinta-suave">
                      Saiu em <Data valor={m.left_at} fuso={fuso} /> ·{' '}
                      {rotuloDoMotivo(m.left_reason)}
                    </p>
                  ) : null}
                </div>
                <Button
                  variante="secundario"
                  disabled={reativar.isPending}
                  onClick={() => reativar.mutate(m.id)}
                >
                  Reativar
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Dialog
        aberto={saindo !== null}
        onFechar={() => setSaindo(null)}
        titulo="Registrar a saída do projeto"
        descricao={
          saindo
            ? `${nomeDe(saindo)} deixa de ver os planos e relatórios deste projeto e passa para o banco de egressos. Você pode reativar depois.`
            : undefined
        }
      >
        {saindo ? (
          <FormularioDeSaida
            key={saindo.id}
            hoje={hojeIsoLocal(new Date(), fuso)}
            carregando={remover.isPending}
            erro={
              remover.error
                ? mensagemParaUsuario(remover.error, 'Não foi possível registrar a saída.')
                : null
            }
            onCancelar={() => setSaindo(null)}
            onConfirmar={(saida) => void registrarSaida(saindo, saida).catch(() => undefined)}
          />
        ) : null}
      </Dialog>

      <Confirmacao
        pedido={confirmacao}
        onFechar={() => setConfirmacao(null)}
        carregando={remover.isPending || recusar.isPending}
        erro={
          remover.error || recusar.error
            ? mensagemParaUsuario(
                remover.error ?? recusar.error,
                'Não foi possível concluir. Tente de novo.',
              )
            : null
        }
      />

      <Dialog
        aberto={bloqueioRemocao !== null}
        onFechar={() => setBloqueioRemocao(null)}
        titulo={`${bloqueioRemocao?.member.user?.full_name ?? 'Este membro'} tem plano ativo`}
        descricao="Para remover, suspenda ou cancele o(s) plano(s) abaixo. O motivo fica registrado no histórico."
      >
        {bloqueioRemocao ? (
          <EncerrarPlanosERemover
            key={bloqueioRemocao.member.id}
            bloqueio={bloqueioRemocao}
            remover={(id) => remover.mutateAsync({ membershipId: id, ...bloqueioRemocao.saida })}
            onPronto={() => setBloqueioRemocao(null)}
          />
        ) : null}
      </Dialog>
    </div>
  );
}

/** Data (hoje por padrão), motivo e observação da saída (Fase 2A, Bloco F). */
function FormularioDeSaida({
  hoje,
  carregando,
  erro,
  onCancelar,
  onConfirmar,
}: {
  hoje: string;
  carregando: boolean;
  erro: string | null;
  onCancelar: () => void;
  onConfirmar: (saida: SaidaDoMembro) => void;
}) {
  const [data, setData] = useState(hoje);
  const [motivo, setMotivo] = useState<LeftReason | ''>('');
  const [notas, setNotas] = useState('');
  const [erros, setErros] = useState<{ data?: string; motivo?: string }>({});
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const novos = {
          data: !data
            ? 'Informe a data da saída.'
            : data > hoje
              ? 'A data de saída não pode ser no futuro.'
              : undefined,
          motivo: motivo ? undefined : 'Escolha o motivo da saída.',
        };
        setErros(novos);
        if (novos.data || novos.motivo || !motivo) return;
        onConfirmar({ leftAt: data, reason: motivo, notes: notas });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="saida-data"
          label="Data da saída"
          type="date"
          max={hoje}
          value={data}
          error={erros.data}
          onChange={(e) => setData(e.target.value)}
        />
        <SelectField
          id="saida-motivo"
          label="Motivo"
          value={motivo}
          error={erros.motivo}
          onChange={(e) => setMotivo(e.target.value as LeftReason | '')}
        >
          <option value="">Escolha o motivo</option>
          {MOTIVOS.map((m) => (
            <option key={m} value={m}>
              {ROTULO_MOTIVO_SAIDA[m]}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        id="saida-notas"
        label="Observação (opcional)"
        hint="Fica na ficha do egresso. Até 500 caracteres."
        maxLength={500}
        rows={3}
        value={notas}
        onChange={(e) => setNotas(e.target.value)}
      />
      {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="secundario" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" variante="perigo" carregando={carregando}>
          Registrar saída
        </Button>
      </div>
    </form>
  );
}

function EncerrarPlanosERemover({
  bloqueio,
  remover,
  onPronto,
}: {
  bloqueio: { member: MemberRow; planos: RemoveMemberResult['planos_ativos'] };
  remover: (membershipId: string) => Promise<RemoveMemberResult>;
  onPronto: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [emCurso, setEmCurso] = useState<'SUSPENDED' | 'CANCELLED' | null>(null);

  async function encerrar(destino: 'SUSPENDED' | 'CANCELLED') {
    const texto = motivo.trim();
    if (!texto) {
      setErro('Informe o motivo para suspender ou cancelar o(s) plano(s).');
      document.getElementById('motivo-encerrar-remover')?.focus();
      return;
    }
    setEmCurso(destino);
    setErro(null);
    try {
      for (const p of bloqueio.planos) {
        if (p.status === 'APPROVED') {
          unwrap(
            await db().rpc('set_plan_status', { p_plan: p.id, p_status: destino, p_reason: texto }),
          );
        } else if (p.status === 'SUBMITTED') {
          unwrap(await db().rpc('request_plan_revision', { p_plan: p.id, p_comment: texto }));
        }
      }
      const res = await remover(bloqueio.member.id);
      if (res.ok) onPronto();
      else setErro('Ainda há planos ativos impedindo a remoção.');
    } catch (e) {
      setErro(mensagemParaUsuario(e, 'Não foi possível encerrar o plano. Tente de novo.'));
    } finally {
      setEmCurso(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1 text-texto-pequeno">
        {bloqueio.planos.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-tinta">{p.title || 'Plano sem título'}</span>
            <StatusTag plano={p.status} />
          </li>
        ))}
      </ul>
      <TextAreaField
        id="motivo-encerrar-remover"
        label="Motivo obrigatório"
        placeholder="Ex.: Desligamento da bolsa…"
        rows={3}
        maxLength={2000}
        value={motivo}
        error={erro ?? undefined}
        onChange={(e) => setMotivo(e.target.value)}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="discreto" onClick={onPronto}>
          Voltar
        </Button>
        <Button
          variante="secundario"
          disabled={emCurso !== null}
          carregando={emCurso === 'SUSPENDED'}
          onClick={() => void encerrar('SUSPENDED')}
        >
          Suspender o plano e remover
        </Button>
        <Button
          variante="perigo"
          disabled={emCurso !== null}
          carregando={emCurso === 'CANCELLED'}
          onClick={() => void encerrar('CANCELLED')}
        >
          Cancelar o plano e remover
        </Button>
      </div>
    </div>
  );
}

/** Matrícula e órgão (Fase 2A, A1), só para a coordenação. */
function Matricula({ dados }: { dados: ProfilePrivate | undefined }) {
  if (!dados?.matricula && !dados?.matricula_orgao) {
    return <span className="text-tinta-suave">—</span>;
  }
  return (
    <span>
      {dados.matricula ? (
        <span className="dado" translate="no">
          {dados.matricula}
        </span>
      ) : null}
      {dados.matricula && dados.matricula_orgao ? ' · ' : null}
      {dados.matricula_orgao ?? null}
    </span>
  );
}

function NomeDoMembro({ member }: { member: MemberRow }) {
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-2 font-medium text-tinta">
        {member.user?.full_name ?? 'Usuário'}
        <LevelTag level={member.user?.academic_level} />
      </p>
      <p className="text-texto-meta text-tinta-suave">{ROLE_LABEL[member.role]}</p>
    </div>
  );
}

// ---------------------------------------------------------------- convites

function InvitesTab({ projectId }: { projectId: string }) {
  const convites = useProjectInvites(projectId);
  const criar = useCreateInvite(projectId);
  const revogar = useRevokeInvite(projectId);
  const [role, setRole] = useState<MemberRole>('RESEARCHER');
  const [dias, setDias] = useState(14);
  const [usos, setUsos] = useState(20);
  const [autoApprove, setAutoApprove] = useState(false);
  const [ultimo, setUltimo] = useState<InviteRow | null>(null);
  const [qrAberto, setQrAberto] = useState<string | null>(null);
  const [revogando, setRevogando] = useState<InviteRow | null>(null);
  const [porEmail, setPorEmail] = useState<string | null>(null);
  const lista = convites.data ?? [];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="gerar-convite">
        <div className="flex items-center gap-2">
          <h2 id="gerar-convite" className="text-titulo-secao font-semibold text-tinta">
            Gerar convite
          </h2>
          <Ajuda chave="convites" nome="Convites" />
        </div>
        <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
          Quem abre o link cria a conta e entra no projeto com o papel escolhido.
        </p>
        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            criar.mutate(
              { role, days: dias, maxUses: usos, autoApprove },
              { onSuccess: (inv) => setUltimo(inv) },
            );
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField
              id="convite-papel"
              label="Papel"
              value={role}
              onChange={(e) => {
                const novo = e.target.value as MemberRole;
                setRole(novo);
                // Supervisor (REVIEWER) sempre passa pela aprovação e vale no máximo 10 usos (auditoria 1C, D1).
                if (novo === 'REVIEWER') {
                  setAutoApprove(false);
                  setUsos((u) => Math.min(u, 10));
                }
              }}
            >
              <option value="RESEARCHER">{ROLE_LABEL.RESEARCHER}</option>
              <option value="COLLABORATOR">{ROLE_LABEL.COLLABORATOR}</option>
              <option value="REVIEWER">{ROLE_LABEL.REVIEWER}</option>
            </SelectField>
            <TextField
              id="convite-dias"
              autoComplete="off"
              label="Validade (dias)"
              type="number"
              inputMode="numeric"
              min={1}
              max={90}
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
            />
            <TextField
              id="convite-usos"
              autoComplete="off"
              label="Usos"
              type="number"
              inputMode="numeric"
              min={1}
              max={role === 'REVIEWER' ? 10 : 500}
              value={usos}
              onChange={(e) => setUsos(Number(e.target.value))}
            />
          </div>
          <Checkbox
            id="convite-auto"
            label="Aprovação automática"
            hint={
              role === 'REVIEWER'
                ? 'Não disponível para supervisores: cada supervisor vê todos os planos do projeto e precisa da sua aprovação.'
                : 'Quem usar este link entra direto, sem esperar sua aprovação.'
            }
            checked={autoApprove}
            disabled={role === 'REVIEWER'}
            onChange={(e) => setAutoApprove(e.target.checked)}
          />
          {criar.error ? (
            <Aviso tom="erro">
              {mensagemParaUsuario(criar.error, 'Não foi possível gerar o convite. Tente de novo.')}
            </Aviso>
          ) : null}
          <div>
            <Button type="submit" icone={<QrCode size={16} />} carregando={criar.isPending}>
              Gerar link
            </Button>
          </div>
        </form>
        {ultimo ? (
          <Panel tom="superficie" className="mt-6" aria-label="Convite gerado">
            <ConviteGerado code={ultimo.code} onEnviarPorEmail={() => setPorEmail(ultimo.code)} />
          </Panel>
        ) : null}
      </section>

      <section aria-labelledby="convites-gerados" className="border-t border-linha pt-6">
        <h2 id="convites-gerados" className="mb-4 text-titulo-secao font-semibold text-tinta">
          Convites gerados
        </h2>
        {revogar.error ? (
          <div className="mb-3">
            <Aviso tom="erro">
              {mensagemParaUsuario(
                revogar.error,
                'Não foi possível revogar o convite. Tente de novo.',
              )}
            </Aviso>
          </div>
        ) : null}
        {convites.isLoading ? (
          <Carregando rotulo="Carregando convites…" linhas={3} />
        ) : convites.error ? (
          <ErrorState
            titulo="Não foi possível carregar os convites."
            erro={convites.error}
            onRetry={() => void convites.refetch()}
          />
        ) : (
          <DataTable
            legenda="Convites gerados para o projeto"
            linhas={lista}
            chave={(c) => c.id}
            vazio={
              <p className="text-texto-pequeno text-tinta-suave">Nenhum convite gerado ainda.</p>
            }
            colunas={[
              {
                chave: 'codigo',
                titulo: 'Código',
                principal: true,
                render: (c) => (
                  <span className="dado" translate="no">
                    {c.code}
                  </span>
                ),
              },
              { chave: 'papel', titulo: 'Papel', render: (c) => ROLE_LABEL[c.role] },
              {
                chave: 'entrada',
                prioridade: 3,
                titulo: 'Entrada',
                render: (c) => (c.auto_approve ? 'Automática' : 'Com aprovação'),
              },
              {
                chave: 'usos',
                titulo: 'Usos',
                numerico: true,
                render: (c) => `${c.uses} de ${c.max_uses}`,
              },
              {
                chave: 'validade',
                titulo: 'Válido até',
                render: (c) =>
                  encerrado(c) ? (
                    <StatusTag situacao="neutro" rotulo="Encerrado" icone="Prohibit" />
                  ) : (
                    formatarData(c.expires_at)
                  ),
              },
              {
                chave: 'acoes',
                titulo: 'Ações',
                render: (c) =>
                  encerrado(c) ? null : (
                    <div className="flex flex-wrap gap-1">
                      <Button variante="discreto" onClick={() => setPorEmail(c.code)}>
                        Enviar por e-mail
                      </Button>
                      <Button
                        variante="discreto"
                        icone={<QrCode size={16} />}
                        onClick={() => setQrAberto(c.code)}
                      >
                        QR code
                      </Button>
                      <Button
                        variante="discreto"
                        className="text-atrasado-texto"
                        onClick={() => setRevogando(c)}
                      >
                        Revogar
                      </Button>
                    </div>
                  ),
              },
            ]}
          />
        )}
      </section>

      <Dialog
        aberto={qrAberto !== null}
        onFechar={() => setQrAberto(null)}
        titulo="Convite do projeto"
      >
        {qrAberto ? (
          <ConviteGerado
            code={qrAberto}
            onEnviarPorEmail={() => {
              setPorEmail(qrAberto);
              setQrAberto(null);
            }}
          />
        ) : null}
      </Dialog>

      {porEmail ? (
        <EnviarConvitePorEmail code={porEmail} aberto onFechar={() => setPorEmail(null)} />
      ) : null}

      <Confirmacao
        pedido={
          revogando
            ? {
                titulo: 'Revogar este convite?',
                texto: (
                  <>
                    O link do convite{' '}
                    <span className="dado" translate="no">
                      {revogando.code}
                    </span>{' '}
                    para de funcionar. Quem já entrou continua no projeto.
                  </>
                ),
                rotulo: 'Revogar convite',
                acao: () => revogar.mutateAsync(revogando.id),
              }
            : null
        }
        onFechar={() => setRevogando(null)}
        carregando={revogar.isPending}
        erro={
          revogar.error
            ? mensagemParaUsuario(
                revogar.error,
                'Não foi possível revogar o convite. Tente de novo.',
              )
            : null
        }
      />
    </div>
  );
}

function encerrado(c: InviteRow): boolean {
  return new Date(c.expires_at) <= new Date() || c.uses >= c.max_uses;
}

function ConviteGerado({ code, onEnviarPorEmail }: { code: string; onEnviarPorEmail: () => void }) {
  const link = inviteLink(code);
  const toast = useToast();
  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-start">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-texto font-semibold text-tinta">
          Envie este link para quem vai entrar no projeto
        </p>
        <p className="rounded-controle border border-linha bg-gelo px-3 py-2 text-texto-pequeno break-all">
          <code className="dado" translate="no">
            {link}
          </code>
        </p>
        <p className="text-texto-meta text-tinta-suave">
          Código:{' '}
          <span className="dado font-mono text-texto-pequeno text-tinta" translate="no">
            {code}
          </span>
        </p>
        <div>
          <Button
            variante="secundario"
            icone={<Copy size={16} />}
            onClick={() => {
              void navigator.clipboard
                .writeText(link)
                .then(() => toast.mostrar('Link copiado.'))
                .catch(() => toast.mostrar('Não foi possível copiar. Selecione o link e copie.'));
            }}
          >
            Copiar link
          </Button>{' '}
          <Button variante="principal" onClick={onEnviarPorEmail}>
            Enviar por e-mail
          </Button>
        </div>
      </div>
      <InviteQrCode url={link} code={code} />
    </div>
  );
}

// ---------------------------------------------------------------- orientações

function MentorshipsTab({ projectId }: { projectId: string }) {
  const membros = useProjectMembers(projectId);
  const orientacoes = useMentorships(projectId);
  const adicionar = useAddMentorship(projectId);
  const remover = useRemoveMentorship(projectId);
  const [encerrando, setEncerrando] = useState<{ id: string; texto: string } | null>(null);
  const ativos = (membros.data ?? []).filter((m) => m.status === 'ACTIVE');
  const pesquisadores = ativos.filter((m) => m.role === 'RESEARCHER');
  const [orientando, setOrientando] = useState('');
  const [orientador, setOrientador] = useState('');
  const [confirmouAviso, setConfirmouAviso] = useState(false);

  const membroOrientando = ativos.find((m) => m.user_id === orientando);
  const membroOrientador = ativos.find((m) => m.user_id === orientador);
  const precisaAviso = precisaAvisoNivelOrientacao(
    membroOrientador?.user?.academic_level,
    membroOrientando?.user?.academic_level,
  );

  if (membros.isLoading || orientacoes.isLoading) {
    return <Carregando rotulo="Carregando orientações…" linhas={3} />;
  }
  const erroCarga = membros.error ?? orientacoes.error;
  if (erroCarga) {
    return (
      <ErrorState
        titulo="Não foi possível carregar as orientações."
        erro={erroCarga}
        onRetry={() => {
          void membros.refetch();
          void orientacoes.refetch();
        }}
      />
    );
  }
  const lista = orientacoes.data ?? [];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="designar-orientacao">
        <h2 id="designar-orientacao" className="text-titulo-secao font-semibold text-tinta">
          Designar orientação
        </h2>
        <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
          Quem orienta passa a acompanhar os planos e relatórios do(a) orientando(a) com os mesmos
          poderes de revisão da coordenação: comentar, pedir ajustes, homologar e validar
          relatórios. Exemplo: um pós-doc orientando um bolsista de IC.
        </p>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (precisaAviso && !confirmouAviso) {
              setConfirmouAviso(true);
              return;
            }
            adicionar.mutate(
              { mentorId: orientador, menteeId: orientando },
              {
                onSuccess: () => {
                  setOrientando('');
                  setOrientador('');
                  setConfirmouAviso(false);
                },
              },
            );
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <SelectField
              id="orientando"
              label="Orientando(a)"
              value={orientando}
              onChange={(e) => {
                setOrientando(e.target.value);
                setConfirmouAviso(false);
              }}
            >
              <option value="">Escolha</option>
              {pesquisadores.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.user?.full_name ?? 'Usuário'}
                  {m.user?.academic_level
                    ? ` (${ACADEMIC_LEVEL_LABEL[m.user.academic_level]})`
                    : ''}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="orientador"
              label="Orientador(a)"
              value={orientador}
              onChange={(e) => {
                setOrientador(e.target.value);
                setConfirmouAviso(false);
              }}
            >
              <option value="">Escolha</option>
              {ativos
                .filter((m) => m.user_id !== orientando)
                .map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.user?.full_name ?? 'Usuário'} ({ROLE_LABEL[m.role]}
                    {m.user?.academic_level
                      ? ` · ${ACADEMIC_LEVEL_LABEL[m.user.academic_level]}`
                      : ''}
                    )
                  </option>
                ))}
            </SelectField>
            <Button
              type="submit"
              disabled={!orientando || !orientador}
              carregando={adicionar.isPending}
            >
              {precisaAviso && confirmouAviso ? 'Confirmar designação' : 'Designar'}
            </Button>
          </div>
          {precisaAviso ? <Aviso tom="atencao">{AVISO_NIVEL_ORIENTACAO}</Aviso> : null}
          {adicionar.error ? (
            <Aviso tom="erro">
              {mensagemParaUsuario(
                adicionar.error,
                'Não foi possível designar a orientação. Tente de novo.',
              )}
            </Aviso>
          ) : null}
        </form>
      </section>

      <section aria-labelledby="orientacoes-ativas" className="border-t border-linha pt-6">
        <h2 id="orientacoes-ativas" className="mb-3 text-titulo-secao font-semibold text-tinta">
          Orientações ativas ({lista.length})
        </h2>
        {remover.error ? (
          <div className="mb-3">
            <Aviso tom="erro">
              {mensagemParaUsuario(
                remover.error,
                'Não foi possível encerrar a orientação. Tente de novo.',
              )}
            </Aviso>
          </div>
        ) : null}
        {lista.length === 0 ? (
          <p className="text-texto-pequeno text-tinta-suave">
            Nenhuma orientação designada neste projeto.
          </p>
        ) : (
          <ul className="divide-y divide-linha">
            {lista.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="flex flex-wrap items-center gap-1.5 text-texto-pequeno text-tinta">
                  <span className="font-medium">{o.mentor?.full_name ?? 'Usuário'}</span>
                  <LevelTag level={o.mentor?.academic_level} />
                  <span className="text-tinta-suave">orienta</span>
                  <span className="font-medium">{o.mentee?.full_name ?? 'Usuário'}</span>
                  <LevelTag level={o.mentee?.academic_level} />
                </p>
                <Button
                  variante="discreto"
                  className="text-atrasado-texto"
                  onClick={() =>
                    setEncerrando({
                      id: o.id,
                      texto: `${o.mentor?.full_name ?? 'Quem orienta'} deixa de acompanhar os planos e relatórios de ${o.mentee?.full_name ?? 'quem é orientado'}.`,
                    })
                  }
                >
                  Encerrar orientação
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Confirmacao
        pedido={
          encerrando
            ? {
                titulo: 'Encerrar a orientação?',
                texto: encerrando.texto,
                rotulo: 'Encerrar orientação',
                acao: () => remover.mutateAsync(encerrando.id),
              }
            : null
        }
        onFechar={() => setEncerrando(null)}
        carregando={remover.isPending}
        erro={
          remover.error
            ? mensagemParaUsuario(
                remover.error,
                'Não foi possível encerrar a orientação. Tente de novo.',
              )
            : null
        }
      />
    </div>
  );
}
