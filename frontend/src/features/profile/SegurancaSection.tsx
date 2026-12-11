import { useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Aviso,
  Button,
  CampoDeCodigo,
  Carregando,
  Dialog,
  ErrorState,
  Section,
  StatusTag,
  TextField,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import {
  codigoRecuperacaoValido,
  codigoTotpValido,
  ROTULO_MOTIVO,
  type SituacaoDuasEtapas,
} from '../../lib/duasEtapas';
import { CadastroDuasEtapas, CodigosDeRecuperacao } from '../auth/CadastroDuasEtapas';
import {
  confirmarCodigo,
  desativarComCodigo,
  fatorVerificado,
  gerarCodigosRecuperacao,
  usarCodigoRecuperacao,
  useSituacaoDuasEtapas,
} from '../auth/duasEtapasApi';
import { AparelhosConfiaveis } from './AparelhosConfiaveis';
import { Ajuda } from '../ajuda/Ajuda';

/** Sem resposta do banco (demonstração e banco de telas): conta sem fator e sem obrigação. */
const SEM_SITUACAO: SituacaoDuasEtapas = {
  aal: 'aal1',
  has_verified_factor: false,
  required: false,
  reasons: [],
  grace_until: null,
  blocked: false,
  recovery_codes_left: 0,
};

type Tela = { tipo: 'resumo' } | { tipo: 'codigos'; codigos: string[] } | { tipo: 'cadastro' };

/** Ações que pedem o código atual. "gerar": a sessão entrou pelo aparelho confiável (H0). */
type AcaoComCodigo = 'desativar' | 'trocar' | 'gerar';

/** Segurança da conta (Fase 2A, A4): verificação em duas etapas por aplicativo autenticador. */
export function SegurancaSection() {
  const situacao = useSituacaoDuasEtapas();
  const location = useLocation();
  const removidas = Boolean(
    (location.state as { duasEtapasRemovidas?: boolean } | null)?.duasEtapasRemovidas,
  );
  const [tela, setTela] = useState<Tela>({ tipo: 'resumo' });
  const [dialogo, setDialogo] = useState<AcaoComCodigo | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const voltar = () => {
    setTela({ tipo: 'resumo' });
    void situacao.refetch();
  };

  const gerar = () => {
    setErro(null);
    setGerando(true);
    gerarCodigosRecuperacao()
      .then((codigos) => setTela({ tipo: 'codigos', codigos }))
      .catch((err: unknown) =>
        setErro(mensagemParaUsuario(err, 'Não foi possível gerar os códigos.')),
      )
      .finally(() => setGerando(false));
  };

  const dados = situacao.data ?? SEM_SITUACAO;
  let conteudo;
  if (situacao.isLoading) {
    conteudo = <Carregando rotulo="Carregando…" linhas={2} />;
  } else if (situacao.error) {
    conteudo = (
      <ErrorState
        compacto
        titulo="Não foi possível carregar a segurança da conta."
        erro={situacao.error}
        onRetry={() => void situacao.refetch()}
      />
    );
  } else if (tela.tipo === 'codigos') {
    conteudo = <CodigosDeRecuperacao codigos={tela.codigos} onConcluir={voltar} />;
  } else if (tela.tipo === 'cadastro' || !dados.has_verified_factor) {
    conteudo = (
      <div className="flex flex-col gap-4">
        {removidas && tela.tipo !== 'cadastro' ? (
          <Aviso tom="atencao" titulo="A verificação em duas etapas foi desligada.">
            Você entrou com um código de recuperação. Cadastre o aplicativo de novo para voltar a
            proteger a conta.
          </Aviso>
        ) : null}
        <Explicacao situacao={dados} />
        <CadastroDuasEtapas onIniciar={() => setTela({ tipo: 'cadastro' })} onConcluir={voltar} />
      </div>
    );
  } else {
    const restantes = dados.recovery_codes_left;
    conteudo = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <StatusTag situacao="validado" rotulo="Ativa" icone="CheckCircle" />
          <p className="text-texto-pequeno text-tinta-suave">
            A entrada pede a senha e o código do aplicativo autenticador.
          </p>
        </div>
        <p className="text-texto text-tinta">
          Códigos de recuperação restantes: <span className="dado">{restantes}</span> de{' '}
          <span className="dado">10</span>
        </p>
        {restantes <= 3 ? (
          <Aviso tom="atencao">
            {restantes === 0
              ? 'Você não tem mais códigos de recuperação.'
              : 'Restam poucos códigos de recuperação.'}{' '}
            Gere códigos novos e guarde-os; os antigos deixam de valer.
          </Aviso>
        ) : null}
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <div className="flex flex-wrap gap-2">
          <Button
            variante="secundario"
            carregando={gerando}
            // Códigos novos exigem o código digitado nesta sessão, não só o aparelho confiável.
            onClick={() => (dados.code_verified === false ? setDialogo('gerar') : gerar())}
          >
            Gerar novos códigos de recuperação
          </Button>
          <Button variante="secundario" onClick={() => setDialogo('trocar')}>
            Trocar de aplicativo
          </Button>
          <Button variante="discreto" onClick={() => setDialogo('desativar')}>
            Desativar
          </Button>
        </div>
        <AparelhosConfiaveis sessaoPeloAparelho={dados.trusted_device === true} />
      </div>
    );
  }

  return (
    <Section
      id="seguranca"
      titulo="Verificação em duas etapas"
      ajuda={<Ajuda chave="perfil-seguranca" nome="Segurança" />}
      descricao="Um código do celular, além da senha, para entrar."
    >
      {conteudo}
      <ConfirmarRemocao
        acao={dialogo}
        obrigatoria={dados.required}
        onFechar={() => setDialogo(null)}
        onRemovido={(acao) => {
          setDialogo(null);
          void situacao.refetch();
          if (acao === 'gerar') gerar();
          else setTela(acao === 'trocar' ? { tipo: 'cadastro' } : { tipo: 'resumo' });
        }}
      />
    </Section>
  );
}

function Explicacao({ situacao }: { situacao: SituacaoDuasEtapas }) {
  return (
    <div className="medida flex flex-col gap-2 text-texto text-tinta">
      <p>
        Funciona com aplicativos autenticadores comuns, como Microsoft Authenticator, Google
        Authenticator e Authy.
      </p>
      {situacao.required ? (
        <p className="font-medium">
          Obrigatória para quem tem papel de{' '}
          {situacao.reasons.map((m) => ROTULO_MOTIVO[m]).join(' e ')}.
        </p>
      ) : (
        <p className="text-tinta-suave">Opcional para você, e recomendada.</p>
      )}
    </div>
  );
}

/**
 * Remover ou trocar o aplicativo exige o código atual ou um código de recuperação. Gerar códigos
 * novos numa sessão aceita pelo aparelho confiável exige o código do aplicativo.
 */
function ConfirmarRemocao({
  acao,
  obrigatoria,
  onFechar,
  onRemovido,
}: {
  acao: AcaoComCodigo | null;
  obrigatoria: boolean;
  onFechar: () => void;
  onRemovido: (acao: AcaoComCodigo) => void;
}) {
  const [recuperacao, setRecuperacao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campoRef = useRef<HTMLInputElement>(null);
  const [recusas, setRecusas] = useState(0);

  const fechar = () => {
    setErro(null);
    setRecuperacao(false);
    onFechar();
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!acao) return;
    const codigo = String(new FormData(e.currentTarget).get('codigo') ?? '');
    const valido = recuperacao ? codigoRecuperacaoValido(codigo) : codigoTotpValido(codigo);
    if (!valido) {
      setErro(
        recuperacao
          ? 'O código de recuperação tem 10 letras e números, como ABCDE-23456.'
          : 'Digite os 6 números que aparecem no aplicativo.',
      );
      campoRef.current?.focus();
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      if (recuperacao) {
        if (!(await usarCodigoRecuperacao(codigo))) {
          setErro('Código de recuperação inválido ou já usado.');
          return;
        }
      } else {
        const fator = await fatorVerificado();
        if (fator && acao === 'gerar') await confirmarCodigo(fator.id, codigo);
        else if (fator) await desativarComCodigo(fator.id, codigo);
      }
      setRecuperacao(false);
      onRemovido(acao);
    } catch (err) {
      setErro(mensagemParaUsuario(err, 'Não foi possível confirmar o código. Tente de novo.'));
      if (recuperacao) campoRef.current?.select();
      else setRecusas((n) => n + 1);
    } finally {
      setEnviando(false);
    }
  };

  const trocar = acao === 'trocar';
  const gerarCodigos = acao === 'gerar';
  return (
    <Dialog
      aberto={acao !== null}
      onFechar={fechar}
      titulo={
        gerarCodigos
          ? 'Gerar novos códigos de recuperação?'
          : trocar
            ? 'Trocar de aplicativo?'
            : 'Desativar a verificação em duas etapas?'
      }
      descricao={
        gerarCodigos
          ? 'Você entrou sem o código, por este aparelho confiável. Confirme com o código do aplicativo.'
          : trocar
            ? 'Confirme com o código atual. Depois, cadastre o aplicativo novo.'
            : 'Confirme com o código atual. A entrada volta a pedir só a senha.'
      }
    >
      <form noValidate className="flex flex-col gap-4" onSubmit={(e) => void onSubmit(e)}>
        {obrigatoria && acao === 'desativar' ? (
          <Aviso tom="atencao">
            Para o seu papel, a verificação é obrigatória: a gestão fica bloqueada até você
            cadastrar um aplicativo de novo.
          </Aviso>
        ) : null}
        {recuperacao ? (
          <TextField
            key="recuperacao"
            ref={campoRef}
            id="remocao-codigo"
            name="codigo"
            label="Código de recuperação"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={11}
            className="dado tracking-wider uppercase"
            error={erro ?? undefined}
          />
        ) : (
          <CampoDeCodigo
            key="aplicativo"
            ref={campoRef}
            id="remocao-codigo"
            name="codigo"
            label="Código do aplicativo"
            error={erro ?? undefined}
            recusas={recusas}
          />
        )}
        {gerarCodigos ? null : (
          <button
            type="button"
            className="min-h-11 self-start text-texto-pequeno font-medium text-petroleo-link underline-offset-2 hover:underline"
            onClick={() => {
              setRecuperacao(!recuperacao);
              setErro(null);
            }}
          >
            {recuperacao ? 'Usar o código do aplicativo' : 'Usar um código de recuperação'}
          </button>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" onClick={fechar}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variante={acao === 'desativar' ? 'perigo' : 'principal'}
            carregando={enviando}
          >
            {gerarCodigos ? 'Confirmar e gerar' : trocar ? 'Confirmar e trocar' : 'Desativar'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
