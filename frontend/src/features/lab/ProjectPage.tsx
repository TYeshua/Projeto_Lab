import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import {
  AcademicLevelBadge,
  Alert,
  Button,
  Card,
  LinkButton,
  Loading,
  PageHeader,
  SelectField,
  TextField,
} from '../../components/ui';
import {
  ACADEMIC_LEVELS,
  ACADEMIC_LEVEL_LABEL,
  AVISO_NIVEL_ORIENTACAO,
  precisaAvisoNivelOrientacao,
} from '../../lib/academicLevel';
import { db, unwrap } from '../../lib/db';
import type {
  AcademicLevel,
  InviteRow,
  MemberRole,
  MemberRow,
  RemoveMemberResult,
} from '../../types/domain';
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
  useSetMemberRole,
} from './labApi';
import { formatarData } from '../../lib/formatos';

const ROLE_LABEL: Record<MemberRole, string> = {
  RESEARCHER: 'Pesquisador(a)',
  REVIEWER: 'Revisor(a)',
};

/** Redireciona a rota antiga /lab/projetos/:id para /lab/:labId/projetos/:id (A2). */
export function LegacyProjectRedirect() {
  const { id = '' } = useParams();
  const projeto = useProject(id);
  if (projeto.isLoading) return <Loading />;
  if (projeto.error || !projeto.data) {
    return (
      <main className="p-6">
        <Alert tone="error">{projeto.error?.message ?? 'Projeto não encontrado.'}</Alert>
      </main>
    );
  }
  return <Navigate to={`/lab/${projeto.data.lab_id}/projetos/${projeto.data.id}`} replace />;
}

export function ProjectPage() {
  const { id = '', labId } = useParams();
  const projeto = useProject(id);
  const [aba, setAba] = useState<'membros' | 'orientacoes' | 'convites'>('membros');

  if (projeto.isLoading) return <Loading />;
  if (projeto.error || !projeto.data) {
    return (
      <main className="p-6">
        <Alert tone="error">{projeto.error?.message ?? 'Projeto não encontrado.'}</Alert>
      </main>
    );
  }

  const effectiveLabId = labId ?? projeto.data.lab_id;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader
        title={projeto.data.code}
        subtitle={`${projeto.data.title} · ${projeto.data.lab?.name ?? ''}`}
        actions={
          <LinkButton variant="secondary" to={`/lab/${effectiveLabId}`}>
            Voltar ao laboratório
          </LinkButton>
        }
      />
      <div role="tablist" aria-label="Seções do projeto" className="mb-4 flex flex-wrap gap-2">
        {(['membros', 'orientacoes', 'convites'] as const).map((key) => (
          <button
            key={key}
            role="tab"
            type="button"
            id={`aba-${key}`}
            aria-selected={aba === key}
            aria-controls={`painel-${key}`}
            onClick={() => setAba(key)}
            className={`min-h-11 rounded-controle px-4 text-texto-pequeno font-semibold ${
              aba === key
                ? 'bg-petroleo text-sobre-petroleo'
                : 'border border-linha-forte bg-gelo-superficie text-tinta'
            }`}
          >
            {{ membros: 'Membros', orientacoes: 'Orientações', convites: 'Convites' }[key]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`}>
        {aba === 'membros' ? <MembersTab projectId={id} /> : null}
        {aba === 'orientacoes' ? <MentorshipsTab projectId={id} /> : null}
        {aba === 'convites' ? <InvitesTab projectId={id} /> : null}
      </div>
    </main>
  );
}

function MembersTab({ projectId }: { projectId: string }) {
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
  const [bloqueioRemocao, setBloqueioRemocao] = useState<{
    member: MemberRow;
    planos: RemoveMemberResult['planos_ativos'];
  } | null>(null);
  const [motivoEncerramento, setMotivoEncerramento] = useState('');
  const [erroEncerramento, setErroEncerramento] = useState<string | null>(null);
  const [encerrando, setEncerrando] = useState(false);

  const lista = membros.data ?? [];
  const pendentes = lista.filter((m) => m.status === 'PENDING');
  const ativos = lista.filter((m) => m.status === 'ACTIVE');
  const removidos = lista.filter((m) => m.status === 'REMOVED');

  const ativosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return ativos.filter((m) => {
      if (filtroPapel && m.role !== filtroPapel) return false;
      if (filtroNivel && m.user?.academic_level !== filtroNivel) return false;
      if (q && !(m.user?.full_name ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ativos, busca, filtroPapel, filtroNivel]);

  if (membros.isLoading) return <Loading />;
  if (membros.error) return <Alert tone="error">{membros.error.message}</Alert>;

  const erroMutacao =
    aprovar.error ??
    recusar.error ??
    aprovarTodos.error ??
    mudarPapel.error ??
    remover.error ??
    reativar.error;

  async function tentarRemover(member: MemberRow) {
    setErroEncerramento(null);
    const res = await remover.mutateAsync(member.id);
    if (!res.ok) {
      setBloqueioRemocao({ member, planos: res.planos_ativos });
      setMotivoEncerramento('');
    }
  }

  async function encerrarPlanosERemover(destino: 'SUSPENDED' | 'CANCELLED') {
    if (!bloqueioRemocao) return;
    const motivo = motivoEncerramento.trim();
    if (!motivo) {
      setErroEncerramento('Informe o motivo para suspender ou cancelar o(s) plano(s).');
      return;
    }
    setEncerrando(true);
    setErroEncerramento(null);
    try {
      for (const p of bloqueioRemocao.planos) {
        if (p.status === 'APPROVED') {
          unwrap(
            await db().rpc('set_plan_status', {
              p_plan: p.id,
              p_status: destino,
              p_reason: motivo,
            }),
          );
        } else if (p.status === 'SUBMITTED') {
          unwrap(
            await db().rpc('request_plan_revision', {
              p_plan: p.id,
              p_comment: motivo,
            }),
          );
        }
      }
      const res = await remover.mutateAsync(bloqueioRemocao.member.id);
      if (res.ok) {
        setBloqueioRemocao(null);
        setMotivoEncerramento('');
      } else {
        setErroEncerramento('Ainda há planos ativos impedindo a remoção.');
      }
    } catch (e) {
      setErroEncerramento(e instanceof Error ? e.message : String(e));
    } finally {
      setEncerrando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {erroMutacao ? <Alert tone="error">{erroMutacao.message}</Alert> : null}

      {bloqueioRemocao ? (
        <Card className="border-ajuste-texto bg-ajuste-tint">
          <h2 className="text-texto font-bold text-ajuste-texto">
            {bloqueioRemocao.member.user?.full_name ?? 'Este membro'} possui plano(s) ativo(s)
          </h2>
          <ul className="mt-2 list-disc pl-5 text-texto-pequeno">
            {bloqueioRemocao.planos.map((p) => (
              <li key={p.id}>
                {p.title || 'Plano sem título'} ({p.status})
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <TextField
              id="motivo-encerrar-remover"
              label="Motivo obrigatório"
              value={motivoEncerramento}
              onChange={(e) => setMotivoEncerramento(e.target.value)}
              placeholder="Ex.: Desligamento da bolsa"
            />
          </div>
          {erroEncerramento ? (
            <div className="mt-3">
              <Alert tone="error">{erroEncerramento}</Alert>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={encerrando}
              onClick={() => void encerrarPlanosERemover('SUSPENDED')}
            >
              Suspender o plano e remover
            </Button>
            <Button
              variant="danger"
              disabled={encerrando}
              onClick={() => void encerrarPlanosERemover('CANCELLED')}
            >
              Cancelar o plano e remover
            </Button>
            <Button variant="ghost" onClick={() => setBloqueioRemocao(null)}>
              Voltar
            </Button>
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-texto-destaque font-bold">Pedidos pendentes ({pendentes.length})</h2>
          {pendentes.length > 0 ? (
            <Button
              variant="secondary"
              disabled={aprovarTodos.isPending}
              onClick={() => aprovarTodos.mutate()}
            >
              {aprovarTodos.isPending ? 'Aprovando…' : 'Aprovar todos os pendentes'}
            </Button>
          ) : null}
        </div>
        {pendentes.length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">Nenhum pedido aguardando.</p>
        ) : null}
        <ul className="mt-3 divide-y divide-linha">
          {pendentes.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <MemberName member={m} />
              <div className="flex gap-2">
                <Button onClick={() => aprovar.mutate(m.id)} disabled={aprovar.isPending}>
                  Aprovar
                </Button>
                <Button
                  variant="danger"
                  onClick={() => recusar.mutate(m.id)}
                  disabled={recusar.isPending}
                >
                  Recusar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="text-texto-destaque font-bold">Membros ativos ({ativos.length})</h2>
        {ativos.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <TextField
              id="filtro-membro-busca"
              label="Buscar por nome"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome do membro"
            />
            <SelectField
              id="filtro-membro-papel"
              label="Filtrar por papel"
              value={filtroPapel}
              onChange={(e) => setFiltroPapel(e.target.value as MemberRole | '')}
            >
              <option value="">Todos os papéis</option>
              <option value="RESEARCHER">{ROLE_LABEL.RESEARCHER}</option>
              <option value="REVIEWER">{ROLE_LABEL.REVIEWER}</option>
            </SelectField>
            <SelectField
              id="filtro-membro-nivel"
              label="Filtrar por nível"
              value={filtroNivel}
              onChange={(e) => setFiltroNivel(e.target.value as AcademicLevel | '')}
            >
              <option value="">Todos os níveis</option>
              {ACADEMIC_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {ACADEMIC_LEVEL_LABEL[lvl]}
                </option>
              ))}
            </SelectField>
          </div>
        ) : null}
        {ativos.length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">Ninguém ativo ainda.</p>
        ) : ativosFiltrados.length === 0 ? (
          <p className="mt-4 text-texto-pequeno text-tinta-suave">
            Nenhum membro corresponde aos filtros.
          </p>
        ) : null}
        <ul className="mt-3 divide-y divide-linha">
          {ativosFiltrados.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <MemberName member={m} />
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-44">
                  <SelectField
                    id={`papel-${m.id}`}
                    label="Papel"
                    value={m.role}
                    onChange={(e) =>
                      mudarPapel.mutate({
                        membershipId: m.id,
                        role: e.target.value as MemberRole,
                      })
                    }
                  >
                    <option value="RESEARCHER">{ROLE_LABEL.RESEARCHER}</option>
                    <option value="REVIEWER">{ROLE_LABEL.REVIEWER}</option>
                  </SelectField>
                </div>
                <Button
                  variant="danger"
                  onClick={() => void tentarRemover(m)}
                  disabled={remover.isPending}
                >
                  Remover
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {removidos.length > 0 ? (
        <Card>
          <h2 className="text-texto-destaque font-bold">Membros removidos ({removidos.length})</h2>
          <ul className="mt-3 divide-y divide-linha">
            {removidos.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <MemberName member={m} />
                <Button
                  variant="secondary"
                  disabled={reativar.isPending}
                  onClick={() => reativar.mutate(m.id)}
                >
                  Reativar
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function MemberName({ member }: { member: MemberRow }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{member.user?.full_name ?? 'Usuário'}</p>
        <AcademicLevelBadge level={member.user?.academic_level} />
      </div>
      <p className="text-texto-pequeno text-tinta-suave">{ROLE_LABEL[member.role]}</p>
    </div>
  );
}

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

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="text-texto-destaque font-bold">Gerar convite</h2>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            criar.mutate(
              { role, days: dias, maxUses: usos, autoApprove },
              {
                onSuccess: (inv) => {
                  setUltimo(inv);
                  setQrAberto(inv.code);
                },
              },
            );
          }}
        >
          <div className="grid gap-4 sm:grid-cols-4 sm:items-end">
            <SelectField
              id="convite-papel"
              label="Papel"
              value={role}
              onChange={(e) => {
                const novo = e.target.value as MemberRole;
                setRole(novo);
                // Revisor sempre passa pela aprovação e vale no máximo 10 usos (auditoria 1C, D1).
                if (novo === 'REVIEWER') {
                  setAutoApprove(false);
                  setUsos((u) => Math.min(u, 10));
                }
              }}
            >
              <option value="RESEARCHER">{ROLE_LABEL.RESEARCHER}</option>
              <option value="REVIEWER">{ROLE_LABEL.REVIEWER}</option>
            </SelectField>
            <TextField
              id="convite-dias"
              label="Validade (dias)"
              type="number"
              min={1}
              max={90}
              value={dias}
              onChange={(e) => setDias(Number(e.target.value))}
            />
            <TextField
              id="convite-usos"
              label="Usos"
              type="number"
              min={1}
              max={role === 'REVIEWER' ? 10 : 500}
              value={usos}
              onChange={(e) => setUsos(Number(e.target.value))}
            />
            <Button type="submit" disabled={criar.isPending}>
              {criar.isPending ? 'Gerando…' : 'Gerar link'}
            </Button>
          </div>
          <label className="flex min-h-11 items-start gap-2 text-texto-pequeno">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-petroleo"
              checked={autoApprove}
              disabled={role === 'REVIEWER'}
              onChange={(e) => setAutoApprove(e.target.checked)}
            />
            <span>
              <strong className="font-semibold">Aprovação automática</strong> —{' '}
              {role === 'REVIEWER'
                ? 'Não disponível para revisores: cada revisor vê todos os planos do projeto e precisa da sua aprovação.'
                : 'Quem usar este link entra direto, sem esperar sua aprovação.'}
            </span>
          </label>
        </form>
        {criar.error ? (
          <div className="mt-4">
            <Alert tone="error">{criar.error.message}</Alert>
          </div>
        ) : null}
        {ultimo ? <InviteLinkBox code={ultimo.code} showQr /> : null}
      </Card>
      <Card>
        <h2 className="text-texto-destaque font-bold">Convites gerados</h2>
        {revogar.error ? (
          <div className="mt-3">
            <Alert tone="error">{revogar.error.message}</Alert>
          </div>
        ) : null}
        {convites.isLoading ? <Loading /> : null}
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-texto-pequeno">
            <thead className="text-tinta-suave">
              <tr>
                <th className="py-2 pr-4 font-semibold">Código</th>
                <th className="py-2 pr-4 font-semibold">Papel</th>
                <th className="py-2 pr-4 font-semibold">Entrada</th>
                <th className="py-2 pr-4 font-semibold">Usos</th>
                <th className="py-2 pr-4 font-semibold">Válido até</th>
                <th className="py-2 pr-4 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {(convites.data ?? []).map((c) => {
                const expirado = new Date(c.expires_at) <= new Date() || c.uses >= c.max_uses;
                return (
                  <tr key={c.id} className="border-t border-linha">
                    <td className="py-2 pr-4 font-mono">{c.code}</td>
                    <td className="py-2 pr-4">{ROLE_LABEL[c.role]}</td>
                    <td className="py-2 pr-4">{c.auto_approve ? 'Automática' : 'Com aprovação'}</td>
                    <td className="py-2 pr-4">
                      {c.uses} de {c.max_uses}
                    </td>
                    <td className="py-2 pr-4">
                      {formatarData(c.expires_at)}
                      {expirado ? (
                        <span className="ml-2 font-semibold text-atrasado-texto">(encerrado)</span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex flex-wrap gap-2">
                        {!expirado ? (
                          <>
                            <Button
                              variant="ghost"
                              onClick={() => setQrAberto((cur) => (cur === c.code ? null : c.code))}
                            >
                              QR code
                            </Button>
                            <Button
                              variant="danger"
                              disabled={revogar.isPending}
                              onClick={() => revogar.mutate(c.id)}
                            >
                              Revogar
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {qrAberto && qrAberto !== ultimo?.code ? <InviteLinkBox code={qrAberto} showQr /> : null}
      </Card>
    </div>
  );
}

function InviteLinkBox({ code, showQr = false }: { code: string; showQr?: boolean }) {
  const link = inviteLink(code);
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="mt-5 rounded-controle border border-linha bg-petroleo-tint p-4">
      <p className="text-texto-pequeno font-semibold">
        Envie este link para quem vai entrar no projeto:
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-selo bg-gelo-superficie px-3 py-2 text-texto-pequeno">
          {link}
        </code>
        <Button
          variant="secondary"
          onClick={() => {
            void navigator.clipboard.writeText(link).then(() => setCopiado(true));
          }}
        >
          {copiado ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
      <p className="mt-2 text-texto-meta text-tinta-suave" aria-live="polite">
        Código: <span className="font-mono">{code}</span>
      </p>
      {showQr ? <InviteQrCode url={link} code={code} /> : null}
    </div>
  );
}

function MentorshipsTab({ projectId }: { projectId: string }) {
  const membros = useProjectMembers(projectId);
  const orientacoes = useMentorships(projectId);
  const adicionar = useAddMentorship(projectId);
  const remover = useRemoveMentorship(projectId);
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

  if (membros.isLoading || orientacoes.isLoading) return <Loading />;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="text-texto-destaque font-bold">Designar orientação</h2>
        <p className="mt-1 text-texto-pequeno text-tinta-suave">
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
            <Button type="submit" disabled={!orientando || !orientador || adicionar.isPending}>
              {precisaAviso && confirmouAviso ? 'Confirmar designação' : 'Designar'}
            </Button>
          </div>
          {precisaAviso ? <Alert tone="warning">{AVISO_NIVEL_ORIENTACAO}</Alert> : null}
        </form>
        {adicionar.error ? (
          <div className="mt-4">
            <Alert tone="error">{adicionar.error.message}</Alert>
          </div>
        ) : null}
      </Card>
      <Card>
        <h2 className="text-texto-destaque font-bold">
          Orientações ativas ({(orientacoes.data ?? []).length})
        </h2>
        {(orientacoes.data ?? []).length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
            Nenhuma orientação designada neste projeto.
          </p>
        ) : null}
        <ul className="mt-3 divide-y divide-linha">
          {(orientacoes.data ?? []).map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex flex-wrap items-center gap-1.5 text-texto-pequeno">
                <strong>{o.mentor?.full_name ?? 'Usuário'}</strong>
                <AcademicLevelBadge level={o.mentor?.academic_level} />
                <span>orienta</span>
                <strong>{o.mentee?.full_name ?? 'Usuário'}</strong>
                <AcademicLevelBadge level={o.mentee?.academic_level} />
              </div>
              <Button
                variant="danger"
                onClick={() => remover.mutate(o.id)}
                disabled={remover.isPending}
              >
                Encerrar orientação
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
