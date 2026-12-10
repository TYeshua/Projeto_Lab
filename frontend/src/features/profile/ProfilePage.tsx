import { useState, type ReactNode } from 'react';
import {
  Aviso,
  Button,
  Carregando,
  Checkbox,
  Dialog,
  ErrorState,
  LevelTag,
  Pagina,
  RadioGroup,
  Section,
  SelectField,
  StatusTag,
  TextField,
} from '../../components';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { ERRO_MATRICULA, ERRO_ORGAO, matriculaValida, orgaoValido } from '../../lib/curriculos';
import { db, mensagemParaUsuario } from '../../lib/db';
import { ROTULO_TEMA, useTema, type PreferenciaTema } from '../../lib/tema';
import type { AcademicLevel, MemberRole, MyMembership } from '../../types/domain';
import { traduzirErroAuth } from '../auth/authErrors';
import { useSendFeedback } from '../feedback/feedbackApi';
import { useMyMemberships } from '../lab/labApi';
import { CurriculosSection } from './CurriculosSection';
import { FotoDoPerfil } from './FotoDoPerfil';
import {
  useLeaveProject,
  useMyPrivateData,
  useMyProfile,
  useSaveMyPrivateData,
  useUpdateMyProfile,
} from './profileApi';
import { SegurancaSection } from './SegurancaSection';
import { EmailSection } from '../notificacoes/EmailSection';
import { AssistentesSection } from '../assistente/AssistentesSection';
import { ConexoesSection } from '../conexoes/ConexoesSection';

const ROLE_LABEL: Record<MemberRole, string> = {
  RESEARCHER: 'Pesquisador(a)',
  COLLABORATOR: 'Colaborador(a)',
  REVIEWER: 'Revisor(a)',
};

export function ProfilePage() {
  const perfil = useMyProfile();
  const privado = useMyPrivateData();

  if (perfil.isLoading || privado.isLoading) {
    return <Carregando forma="pagina" rotulo="Carregando seu perfil…" />;
  }
  if (perfil.error || !perfil.data) {
    return (
      <Pagina titulo="Meu perfil" largura="estreita">
        <ErrorState
          titulo="Não foi possível carregar seu perfil."
          erro={perfil.error}
          onRetry={() => void perfil.refetch()}
        />
      </Pagina>
    );
  }

  return (
    <Pagina titulo="Meu perfil" largura="estreita" contexto="Seus dados, currículos e segurança.">
      <DadosPessoais
        key={perfil.data.id}
        foto={
          <FotoDoPerfil
            userId={perfil.data.id}
            nome={perfil.data.full_name}
            fotoEm={perfil.data.avatar_updated_at}
          />
        }
        initialName={perfil.data.full_name}
        initialLevel={perfil.data.academic_level ?? 'IC'}
        initialMatricula={privado.data?.matricula ?? ''}
        initialOrgao={privado.data?.matricula_orgao ?? ''}
        initialConsentimento={privado.data?.alumni_contact_consent ?? false}
      />
      <CurriculosSection userId={perfil.data.id} />
      <Senha />
      <SegurancaSection />
      <EmailSection />
      <ConexoesSection />
      <AssistentesSection />
      <Aparencia />
      <MeusVinculos />
      <Conta />
    </Pagina>
  );
}

function DadosPessoais({
  foto,
  initialName,
  initialLevel,
  initialMatricula,
  initialOrgao,
  initialConsentimento,
}: {
  foto: ReactNode;
  initialName: string;
  initialLevel: AcademicLevel;
  initialMatricula: string;
  initialOrgao: string;
  initialConsentimento: boolean;
}) {
  const atualizar = useUpdateMyProfile();
  const salvarPrivado = useSaveMyPrivateData();
  const [nome, setNome] = useState(initialName);
  const [nivel, setNivel] = useState<AcademicLevel>(initialLevel);
  const [matricula, setMatricula] = useState(initialMatricula);
  const [orgao, setOrgao] = useState(initialOrgao);
  const [consentimento, setConsentimento] = useState(initialConsentimento);
  const [erroNome, setErroNome] = useState<string | null>(null);
  const [erroMatricula, setErroMatricula] = useState<string | null>(null);
  const [erroOrgao, setErroOrgao] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const erro = atualizar.error ?? salvarPrivado.error;

  return (
    <Section primeira titulo="Dados pessoais" acao={<LevelTag level={nivel} />}>
      {foto}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setSalvo(false);
          const nomeInvalido = nome.trim().length < 2;
          const matriculaInvalida = !matriculaValida(matricula);
          const orgaoInvalido = !orgaoValido(orgao);
          setErroNome(nomeInvalido ? 'Informe seu nome completo (pelo menos 2 caracteres).' : null);
          setErroMatricula(matriculaInvalida ? ERRO_MATRICULA : null);
          setErroOrgao(orgaoInvalido ? ERRO_ORGAO : null);
          const primeiro = nomeInvalido
            ? 'perfil-nome'
            : matriculaInvalida
              ? 'perfil-matricula'
              : orgaoInvalido
                ? 'perfil-orgao'
                : null;
          if (primeiro) {
            document.getElementById(primeiro)?.focus();
            return;
          }
          void Promise.all([
            atualizar.mutateAsync({ full_name: nome, academic_level: nivel }),
            salvarPrivado.mutateAsync({
              matricula,
              matricula_orgao: orgao,
              alumni_contact_consent: consentimento,
            }),
          ])
            .then(() => setSalvo(true))
            .catch(() => undefined);
        }}
      >
        <TextField
          id="perfil-nome"
          label="Nome completo"
          autoComplete="name"
          value={nome}
          error={erroNome ?? undefined}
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
        <fieldset>
          <legend className="text-texto font-semibold text-tinta">Vínculo institucional</legend>
          <p className="mt-0.5 text-texto-meta text-tinta-suave">
            Opcional. Só você e a coordenação do laboratório veem.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <TextField
              id="perfil-matricula"
              label="Matrícula (opcional)"
              autoComplete="off"
              spellCheck={false}
              maxLength={30}
              className="dado"
              hint="Letras, números, ponto, hífen ou barra."
              value={matricula}
              error={erroMatricula ?? undefined}
              onChange={(e) => setMatricula(e.target.value)}
            />
            <TextField
              id="perfil-orgao"
              label="Universidade ou órgão (opcional)"
              autoComplete="organization"
              maxLength={120}
              placeholder="Ex.: UFPA"
              value={orgao}
              error={erroOrgao ?? undefined}
              onChange={(e) => setOrgao(e.target.value)}
            />
          </div>
          <Checkbox
            id="perfil-contato-egresso"
            className="mt-2"
            label="Manter meu contato no banco de egressos"
            hint="Se você sair do laboratório, a coordenação continua vendo seu e-mail para falar com você."
            checked={consentimento}
            onChange={(e) => setConsentimento(e.target.checked)}
          />
        </fieldset>
        {erro ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(erro, 'Não foi possível salvar o perfil. Tente de novo.')}
          </Aviso>
        ) : null}
        {salvo ? <Aviso tom="sucesso">Perfil atualizado com sucesso.</Aviso> : null}
        <div>
          <Button type="submit" carregando={atualizar.isPending || salvarPrivado.isPending}>
            Salvar perfil
          </Button>
        </div>
      </form>
    </Section>
  );
}

function Senha() {
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState(false);

  return (
    <Section titulo="Senha">
      <form
        className="flex flex-col gap-4"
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
            setErro(
              err instanceof Error
                ? traduzirErroAuth(err.message)
                : 'Não foi possível alterar a senha.',
            );
          } finally {
            setSalvando(false);
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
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
        </div>
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        {sucesso ? <Aviso tom="sucesso">Senha alterada com sucesso.</Aviso> : null}
        <div>
          <Button type="submit" variante="secundario" carregando={salvando}>
            Alterar senha
          </Button>
        </div>
      </form>
    </Section>
  );
}

function Aparencia() {
  const [tema, setTema] = useTema();
  return (
    <Section titulo="Aparência" descricao="Vale para este navegador.">
      <RadioGroup<PreferenciaTema>
        nome="perfil-tema"
        legenda="Tema"
        horizontal
        valor={tema}
        onChange={setTema}
        opcoes={(['sistema', 'claro', 'escuro'] as const).map((t) => ({
          valor: t,
          rotulo: ROTULO_TEMA[t],
        }))}
      />
    </Section>
  );
}

function MeusVinculos() {
  const vinculos = useMyMemberships();
  const sair = useLeaveProject();
  const [saindo, setSaindo] = useState<MyMembership | null>(null);
  const lista = vinculos.data ?? [];

  return (
    <Section titulo={`Meus vínculos (${lista.length})`}>
      {vinculos.isLoading ? (
        <Carregando rotulo="Carregando vínculos…" linhas={2} />
      ) : vinculos.error ? (
        <ErrorState
          compacto
          titulo="Não foi possível carregar seus vínculos."
          erro={vinculos.error}
          onRetry={() => void vinculos.refetch()}
        />
      ) : lista.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">
          Você não tem vínculos como pesquisador(a) ou revisor(a) em projetos no momento.
        </p>
      ) : (
        <ul className="divide-y divide-linha border-y border-linha">
          {lista.map((v) => (
            <li
              key={v.membership_id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium wrap-break-word text-tinta">
                  <span className="dado" translate="no">
                    {v.project_code}
                  </span>{' '}
                  {v.project_title}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-texto-meta text-tinta-suave">
                  <span>{v.lab_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ROLE_LABEL[v.role]}</span>
                  {v.mentor_names && v.mentor_names.length > 0 ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Orientação: {v.mentor_names.join(', ')}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {v.status === 'PENDING' ? (
                  <StatusTag
                    situacao="aguardando"
                    rotulo="Aguardando aprovação"
                    icone="HourglassMedium"
                  />
                ) : v.status === 'REMOVED' ? (
                  <StatusTag situacao="neutro" rotulo="Removido" icone="Prohibit" />
                ) : null}
                <Button variante="discreto" onClick={() => setSaindo(v)}>
                  Sair do projeto
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        aberto={saindo !== null}
        onFechar={() => setSaindo(null)}
        titulo="Sair do projeto?"
        descricao={saindo ? `${saindo.project_code} · ${saindo.project_title}` : undefined}
      >
        <div className="flex flex-col gap-4">
          <p className="text-texto text-tinta">
            Você deixa de ver os planos e relatórios deste projeto. Para voltar, precisa de um novo
            convite.
          </p>
          {sair.error ? (
            <Aviso tom="erro">
              {mensagemParaUsuario(sair.error, 'Não foi possível sair do projeto. Tente de novo.')}
            </Aviso>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variante="secundario" onClick={() => setSaindo(null)}>
              Cancelar
            </Button>
            <Button
              variante="perigo"
              carregando={sair.isPending}
              onClick={() => {
                if (!saindo) return;
                sair.mutate(saindo.project_id, { onSuccess: () => setSaindo(null) });
              }}
            >
              Confirmar saída
            </Button>
          </div>
        </div>
      </Dialog>
    </Section>
  );
}

function Conta() {
  const enviarPedido = useSendFeedback();
  const [confirmando, setConfirmando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  return (
    <Section titulo="Conta">
      <p className="medida text-texto-pequeno text-tinta-suave">
        Durante o piloto, a exclusão da conta é atendida manualmente pela equipe responsável,
        respeitando as regras de retenção dos relatórios do laboratório.
      </p>
      <div className="mt-4">
        {enviado ? (
          <Aviso tom="sucesso">
            Pedido registrado. A equipe responsável recebeu sua solicitação e entrará em contato
            pelo e-mail cadastrado para confirmar o encerramento da conta.
          </Aviso>
        ) : (
          <Button variante="perigo" onClick={() => setConfirmando(true)}>
            Solicitar exclusão da conta
          </Button>
        )}
      </div>

      <Dialog
        aberto={confirmando}
        onFechar={() => setConfirmando(false)}
        titulo="Pedir a exclusão da conta?"
      >
        <div className="flex flex-col gap-4">
          <p className="text-texto text-tinta">
            A equipe responsável recebe o pedido e confirma por e-mail antes de encerrar a conta.
          </p>
          {enviarPedido.error ? (
            <Aviso tom="erro">
              {mensagemParaUsuario(
                enviarPedido.error,
                'Não foi possível registrar o pedido. Tente de novo.',
              )}
            </Aviso>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variante="secundario" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button
              variante="perigo"
              carregando={enviarPedido.isPending}
              onClick={() =>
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
                )
              }
            >
              Confirmar pedido de exclusão
            </Button>
          </div>
        </div>
      </Dialog>
    </Section>
  );
}
