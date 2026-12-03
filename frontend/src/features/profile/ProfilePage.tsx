import { useState } from 'react';
import {
  AcademicLevelBadge,
  Alert,
  Button,
  Card,
  Loading,
  PageHeader,
  SelectField,
  TextField,
} from '../../components/ui';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL, isValidLattesUrl } from '../../lib/academicLevel';
import { db } from '../../lib/db';
import type { AcademicLevel, MemberRole, MembershipStatus } from '../../types/domain';
import { traduzirErroAuth } from '../auth/authErrors';
import { useSendFeedback } from '../feedback/feedbackApi';
import { useMyMemberships } from '../lab/labApi';
import { useLeaveProject, useMyProfile, useUpdateMyProfile } from './profileApi';

const ROLE_LABEL: Record<MemberRole, string> = {
  RESEARCHER: 'Pesquisador(a)',
  REVIEWER: 'Revisor(a)',
};

const STATUS_LABEL: Record<MembershipStatus, string> = {
  ACTIVE: 'Ativo',
  PENDING: 'Aguardando aprovação',
  REMOVED: 'Removido',
};

export function ProfilePage() {
  const perfil = useMyProfile();
  const vinculos = useMyMemberships();

  const [perfilSalvo, setPerfilSalvo] = useState(false);

  if (perfil.isLoading || vinculos.isLoading) return <Loading />;
  if (perfil.error || !perfil.data) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <Alert tone="error">{perfil.error?.message ?? 'Perfil não encontrado.'}</Alert>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Meu perfil"
        subtitle="Seus dados pessoais, senha e vínculos com laboratórios e projetos."
      />

      <div className="flex flex-col gap-6">
        <ProfileDataCard
          key={perfil.data.id}
          initialName={perfil.data.full_name}
          initialLevel={perfil.data.academic_level ?? 'IC'}
          initialLattes={perfil.data.lattes_url ?? ''}
          salvo={perfilSalvo}
          onSalvoChange={setPerfilSalvo}
        />
        <PasswordChangeCard />
        <MyMembershipsCard />
        <AccountDeletionCard />
      </div>
    </main>
  );
}

function ProfileDataCard({
  initialName,
  initialLevel,
  initialLattes,
  salvo,
  onSalvoChange,
}: {
  initialName: string;
  initialLevel: AcademicLevel;
  initialLattes: string;
  salvo: boolean;
  onSalvoChange: (v: boolean) => void;
}) {
  const atualizar = useUpdateMyProfile();
  const [nome, setNome] = useState(initialName);
  const [nivel, setNivel] = useState<AcademicLevel>(initialLevel);
  const [lattes, setLattes] = useState(initialLattes);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-texto-destaque font-bold">Dados pessoais</h2>
        <AcademicLevelBadge level={nivel} />
      </div>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setErroLocal(null);
          onSalvoChange(false);
          if (nome.trim().length < 2) {
            setErroLocal('Informe seu nome completo (pelo menos 2 caracteres).');
            return;
          }
          if (!isValidLattesUrl(lattes)) {
            setErroLocal(
              'O link do Lattes deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/.',
            );
            return;
          }
          atualizar.mutate(
            { full_name: nome, academic_level: nivel, lattes_url: lattes },
            { onSuccess: () => onSalvoChange(true) },
          );
        }}
      >
        <TextField
          id="perfil-nome"
          label="Nome completo"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          required
        />
        <SelectField
          id="perfil-nivel"
          label="Seu nível atual"
          value={nivel}
          onChange={(e) => setNivel(e.target.value as AcademicLevel)}
        >
          {ACADEMIC_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {ACADEMIC_LEVEL_LABEL[lvl]}
            </option>
          ))}
        </SelectField>
        <TextField
          id="perfil-lattes"
          label="Link do Lattes (opcional)"
          type="url"
          placeholder="https://lattes.cnpq.br/..."
          hint="Deve começar com http://lattes.cnpq.br/ ou https://lattes.cnpq.br/."
          value={lattes}
          onChange={(e) => setLattes(e.target.value)}
        />
        {erroLocal ? <Alert tone="error">{erroLocal}</Alert> : null}
        {atualizar.error ? <Alert tone="error">{atualizar.error.message}</Alert> : null}
        {salvo ? <Alert tone="success">Perfil atualizado com sucesso.</Alert> : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={atualizar.isPending}>
            {atualizar.isPending ? 'Salvando…' : 'Salvar perfil'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function PasswordChangeCard() {
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState(false);

  return (
    <Card>
      <h2 className="text-texto-destaque font-bold">Trocar senha</h2>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErro(null);
          setSucesso(false);
          if (novaSenha.length < 8) {
            setErro('A nova senha precisa ter pelo menos 8 caracteres.');
            return;
          }
          if (novaSenha !== confirmacao) {
            setErro('As senhas não são iguais.');
            return;
          }
          setSalvando(true);
          try {
            const { error } = await db().auth.updateUser({ password: novaSenha });
            if (error) {
              setErro(traduzirErroAuth(error.message));
              return;
            }
            setNovaSenha('');
            setConfirmacao('');
            setSucesso(true);
          } catch (err) {
            setErro(err instanceof Error ? traduzirErroAuth(err.message) : String(err));
          } finally {
            setSalvando(false);
          }
        }}
      >
        <TextField
          id="perfil-nova-senha"
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          hint="Pelo menos 8 caracteres."
          value={novaSenha}
          onChange={(e) => setNovaSenha(e.target.value)}
        />
        <TextField
          id="perfil-confirmar-senha"
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
        />
        {erro ? <Alert tone="error">{erro}</Alert> : null}
        {sucesso ? <Alert tone="success">Senha alterada com sucesso.</Alert> : null}
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" disabled={salvando}>
            {salvando ? 'Alterando…' : 'Alterar senha'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function MyMembershipsCard() {
  const vinculos = useMyMemberships();
  const sair = useLeaveProject();
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const lista = vinculos.data ?? [];

  return (
    <Card>
      <h2 className="text-texto-destaque font-bold">Meus vínculos ({lista.length})</h2>
      {sair.error ? (
        <div className="mt-3">
          <Alert tone="error">{sair.error.message}</Alert>
        </div>
      ) : null}
      {lista.length === 0 ? (
        <p className="mt-2 text-texto-pequeno text-tinta-suave">
          Você não tem vínculos como pesquisador(a) ou revisor(a) em projetos no momento.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-linha">
          {lista.map((v) => (
            <li
              key={v.membership_id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {v.lab_name} · {v.project_code} — {v.project_title}
                </p>
                <p className="text-texto-pequeno text-tinta-suave">
                  {ROLE_LABEL[v.role]} · {STATUS_LABEL[v.status]}
                  {v.mentor_names && v.mentor_names.length > 0
                    ? ` · Orientação: ${v.mentor_names.join(', ')}`
                    : ''}
                </p>
              </div>
              {confirmandoId === v.project_id ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="danger"
                    disabled={sair.isPending}
                    onClick={() => {
                      sair.mutate(v.project_id, {
                        onSettled: () => setConfirmandoId(null),
                      });
                    }}
                  >
                    Confirmar saída
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirmandoId(null)}>
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" onClick={() => setConfirmandoId(v.project_id)}>
                  Sair do projeto
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AccountDeletionCard() {
  const enviarPedido = useSendFeedback();
  const [confirmando, setConfirmando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  return (
    <Card>
      <h2 className="text-texto-destaque font-bold">Pedir exclusão da conta</h2>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">
        Durante o piloto, a exclusão da conta é atendida manualmente pela equipe responsável,
        respeitando as regras de retenção dos relatórios do laboratório.
      </p>
      {enviarPedido.error ? (
        <div className="mt-4">
          <Alert tone="error">{enviarPedido.error.message}</Alert>
        </div>
      ) : null}
      {enviado ? (
        <div className="mt-4">
          <Alert tone="success">
            Pedido registrado. A equipe responsável recebeu sua solicitação e entrará em contato
            pelo e-mail cadastrado para confirmar o encerramento da conta.
          </Alert>
        </div>
      ) : confirmando ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="danger"
            disabled={enviarPedido.isPending}
            onClick={() => {
              enviarPedido.mutate(
                {
                  kind: 'EXCLUSAO',
                  page: '/perfil',
                  message:
                    'Solicitação de exclusão da conta registrada pelo usuário em Meu perfil.',
                },
                {
                  onSuccess: () => {
                    setEnviado(true);
                    setConfirmando(false);
                  },
                },
              );
            }}
          >
            {enviarPedido.isPending ? 'Registrando…' : 'Confirmar pedido de exclusão'}
          </Button>
          <Button variant="secondary" onClick={() => setConfirmando(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <div className="mt-4">
          <Button variant="danger" onClick={() => setConfirmando(true)}>
            Solicitar exclusão da conta
          </Button>
        </div>
      )}
    </Card>
  );
}
