import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Loading,
  PageHeader,
  SelectField,
  TextField,
} from '../../components/ui';
import type { InviteRow, MemberRole, MemberRow } from '../../types/domain';
import {
  inviteLink,
  useCreateInvite,
  useProject,
  useProjectInvites,
  useProjectMembers,
  useUpdateMember,
} from './labApi';

const ROLE_LABEL: Record<MemberRole, string> = {
  RESEARCHER: 'Pesquisador(a)',
  REVIEWER: 'Revisor(a)',
};

export function ProjectPage() {
  const { id = '' } = useParams();
  const projeto = useProject(id);
  const [aba, setAba] = useState<'membros' | 'convites'>('membros');

  if (projeto.isLoading) return <Loading />;
  if (projeto.error || !projeto.data) {
    return (
      <main className="p-6">
        <Alert tone="error">{projeto.error?.message ?? 'Projeto não encontrado.'}</Alert>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader
        title={projeto.data.code}
        subtitle={`${projeto.data.title} · ${projeto.data.lab?.name ?? ''}`}
      />
      <div role="tablist" aria-label="Seções do projeto" className="mb-4 flex gap-2">
        {(['membros', 'convites'] as const).map((key) => (
          <button
            key={key}
            role="tab"
            type="button"
            id={`aba-${key}`}
            aria-selected={aba === key}
            aria-controls={`painel-${key}`}
            onClick={() => setAba(key)}
            className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${
              aba === key ? 'bg-ink text-white' : 'border border-slate-300 bg-white text-ink'
            }`}
          >
            {key === 'membros' ? 'Membros' : 'Convites'}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`}>
        {aba === 'membros' ? <MembersTab projectId={id} /> : <InvitesTab projectId={id} />}
      </div>
    </main>
  );
}

function MembersTab({ projectId }: { projectId: string }) {
  const membros = useProjectMembers(projectId);
  const update = useUpdateMember(projectId);

  if (membros.isLoading) return <Loading />;
  if (membros.error) return <Alert tone="error">{membros.error.message}</Alert>;
  const lista = membros.data ?? [];
  const pendentes = lista.filter((m) => m.status === 'PENDING');
  const ativos = lista.filter((m) => m.status === 'ACTIVE');

  return (
    <div className="flex flex-col gap-6">
      {update.error ? <Alert tone="error">{update.error.message}</Alert> : null}
      <Card>
        <h2 className="text-lg font-bold">Pedidos pendentes ({pendentes.length})</h2>
        {pendentes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nenhum pedido aguardando.</p>
        ) : null}
        <ul className="mt-3 divide-y divide-line">
          {pendentes.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <MemberName member={m} />
              <div className="flex gap-2">
                <Button
                  onClick={() => update.mutate({ id: m.id, status: 'ACTIVE' })}
                  disabled={update.isPending}
                >
                  Aprovar
                </Button>
                <Button
                  variant="danger"
                  onClick={() => update.mutate({ id: m.id, status: 'REMOVED' })}
                  disabled={update.isPending}
                >
                  Recusar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="text-lg font-bold">Membros ativos ({ativos.length})</h2>
        {ativos.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Ninguém ativo ainda.</p>
        ) : null}
        <ul className="mt-3 divide-y divide-line">
          {ativos.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <MemberName member={m} />
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-44">
                  <SelectField
                    id={`papel-${m.id}`}
                    label="Papel"
                    value={m.role}
                    onChange={(e) =>
                      update.mutate({ id: m.id, role: e.target.value as MemberRole })
                    }
                  >
                    <option value="RESEARCHER">{ROLE_LABEL.RESEARCHER}</option>
                    <option value="REVIEWER">{ROLE_LABEL.REVIEWER}</option>
                  </SelectField>
                </div>
                <Button
                  variant="danger"
                  onClick={() => update.mutate({ id: m.id, status: 'REMOVED' })}
                  disabled={update.isPending}
                >
                  Remover
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function MemberName({ member }: { member: MemberRow }) {
  return (
    <div>
      <p className="font-semibold">{member.user?.full_name ?? 'Usuário'}</p>
      <p className="text-sm text-muted">{ROLE_LABEL[member.role]}</p>
    </div>
  );
}

function InvitesTab({ projectId }: { projectId: string }) {
  const convites = useProjectInvites(projectId);
  const criar = useCreateInvite(projectId);
  const [role, setRole] = useState<MemberRole>('RESEARCHER');
  const [dias, setDias] = useState(14);
  const [usos, setUsos] = useState(10);
  const [ultimo, setUltimo] = useState<InviteRow | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="text-lg font-bold">Gerar convite</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-4 sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            criar.mutate(
              { role, days: dias, maxUses: usos },
              { onSuccess: (inv) => setUltimo(inv) },
            );
          }}
        >
          <SelectField
            id="convite-papel"
            label="Papel"
            value={role}
            onChange={(e) => setRole(e.target.value as MemberRole)}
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
            max={100}
            value={usos}
            onChange={(e) => setUsos(Number(e.target.value))}
          />
          <Button type="submit" disabled={criar.isPending}>
            {criar.isPending ? 'Gerando…' : 'Gerar link'}
          </Button>
        </form>
        {criar.error ? (
          <div className="mt-4">
            <Alert tone="error">{criar.error.message}</Alert>
          </div>
        ) : null}
        {ultimo ? <InviteLinkBox code={ultimo.code} /> : null}
      </Card>
      <Card>
        <h2 className="text-lg font-bold">Convites gerados</h2>
        {convites.isLoading ? <Loading /> : null}
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-4 font-semibold">Código</th>
                <th className="py-2 pr-4 font-semibold">Papel</th>
                <th className="py-2 pr-4 font-semibold">Usos</th>
                <th className="py-2 pr-4 font-semibold">Válido até</th>
              </tr>
            </thead>
            <tbody>
              {(convites.data ?? []).map((c) => {
                const expirado = new Date(c.expires_at) <= new Date() || c.uses >= c.max_uses;
                return (
                  <tr key={c.id} className="border-t border-line">
                    <td className="py-2 pr-4 font-mono">{c.code}</td>
                    <td className="py-2 pr-4">{ROLE_LABEL[c.role]}</td>
                    <td className="py-2 pr-4">
                      {c.uses} de {c.max_uses}
                    </td>
                    <td className="py-2 pr-4">
                      {new Date(c.expires_at).toLocaleDateString('pt-BR')}
                      {expirado ? (
                        <span className="ml-2 font-semibold text-late-ink">(encerrado)</span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function InviteLinkBox({ code }: { code: string }) {
  const link = inviteLink(code);
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="mt-5 rounded-lg border border-accent-soft bg-accent-soft/40 p-4">
      <p className="text-sm font-semibold">Envie este link para quem vai entrar no projeto:</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded bg-white px-3 py-2 text-sm">{link}</code>
        <Button
          variant="secondary"
          onClick={() => {
            void navigator.clipboard.writeText(link).then(() => setCopiado(true));
          }}
        >
          {copiado ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted" aria-live="polite">
        Código: <span className="font-mono">{code}</span>
      </p>
    </div>
  );
}
