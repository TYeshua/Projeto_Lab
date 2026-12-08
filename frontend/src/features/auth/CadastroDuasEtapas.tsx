import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Aviso, Button, CampoDeCodigo, Checkbox } from '../../components';
import { Copy, DownloadSimple } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { agruparChave, codigoTotpValido } from '../../lib/duasEtapas';
import {
  confirmarCodigo,
  gerarCodigosRecuperacao,
  iniciarCadastro,
  type CadastroDoFator,
} from './duasEtapasApi';

type Etapa =
  | { tipo: 'inicio' }
  | { tipo: 'qr'; cadastro: CadastroDoFator }
  | { tipo: 'codigos'; codigos: string[] };

/**
 * Cadastro do aplicativo autenticador (Fase 2A, A4): QR code e chave → primeiro código →
 * códigos de recuperação mostrados uma única vez. Usado no perfil e na tela obrigatória da
 * coordenação.
 */
export function CadastroDuasEtapas({
  onIniciar,
  onConcluir,
  rotuloIniciar = 'Ativar a verificação em duas etapas',
}: {
  /**
   * Avisa o pai que o cadastro começou: ele deve manter este componente na tela até
   * onConcluir, mesmo que a situação de 2FA já mostre o fator ativo (senão os códigos de
   * recuperação somem antes de a pessoa guardá-los).
   */
  onIniciar?: () => void;
  onConcluir: () => void;
  rotuloIniciar?: string;
}) {
  const qc = useQueryClient();
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'inicio' });
  const [erro, setErro] = useState<string | null>(null);
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const campoRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [recusas, setRecusas] = useState(0);

  const comecar = async () => {
    setErro(null);
    setOcupado(true);
    onIniciar?.();
    try {
      setEtapa({ tipo: 'qr', cadastro: await iniciarCadastro() });
    } catch (err) {
      setErro(mensagemParaUsuario(err, 'Não foi possível começar o cadastro. Tente de novo.'));
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = async (e: FormEvent<HTMLFormElement>, cadastro: CadastroDoFator) => {
    e.preventDefault();
    if (ocupado) return;
    const codigo = String(new FormData(e.currentTarget).get('codigo') ?? '');
    if (!codigoTotpValido(codigo)) {
      setErroCampo('Digite os 6 números que aparecem no aplicativo.');
      campoRef.current?.focus();
      return;
    }
    setErroCampo(null);
    setErro(null);
    setOcupado(true);
    try {
      await confirmarCodigo(cadastro.factorId, codigo);
      const codigos = await gerarCodigosRecuperacao();
      setEtapa({ tipo: 'codigos', codigos });
    } catch (err) {
      setErro(mensagemParaUsuario(err, 'Não foi possível confirmar o código. Tente de novo.'));
      setRecusas((n) => n + 1);
    } finally {
      setOcupado(false);
    }
  };

  if (etapa.tipo === 'inicio') {
    return (
      <div className="flex flex-col gap-4">
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <div>
          <Button onClick={() => void comecar()} carregando={ocupado}>
            {rotuloIniciar}
          </Button>
        </div>
      </div>
    );
  }

  if (etapa.tipo === 'codigos') {
    return (
      <CodigosDeRecuperacao
        codigos={etapa.codigos}
        onConcluir={() => {
          // A sessão agora é aal2: o que foi lido antes (sem a segunda etapa) é lido de novo.
          void qc.invalidateQueries();
          onConcluir();
        }}
      />
    );
  }

  const { cadastro } = etapa;
  return (
    <div className="flex flex-col gap-6">
      <ol className="medida flex list-decimal flex-col gap-2 pl-5 text-texto text-tinta">
        <li>
          Instale um aplicativo autenticador no celular, como Microsoft Authenticator, Google
          Authenticator ou Authy.
        </li>
        <li>No aplicativo, escolha adicionar conta e leia o QR code abaixo.</li>
        <li>Digite o código de 6 números que o aplicativo mostrar.</li>
      </ol>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {/* Fundo branco fixo: leitores de QR code precisam de contraste também no tema escuro. */}
        <img
          src={cadastro.qrCode}
          width={176}
          height={176}
          alt="QR code para cadastrar o lab-manager no aplicativo autenticador"
          className="size-44 shrink-0 rounded-controle border border-linha bg-white p-2"
        />
        <div className="min-w-0 text-texto-pequeno text-tinta-suave">
          <p>Sem câmera? Digite esta chave no aplicativo, no modo de chave manual (por tempo):</p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <code
              id="chave-totp"
              translate="no"
              className="dado rounded-selo bg-gelo-2 px-2 py-1 break-all text-tinta"
            >
              {agruparChave(cadastro.segredo)}
            </code>
            <BotaoCopiar texto={cadastro.segredo} rotulo="Copiar chave" />
          </p>
        </div>
      </div>
      <form
        ref={formRef}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => void confirmar(e, cadastro)}
      >
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <CampoDeCodigo
          ref={campoRef}
          id="codigo-cadastro"
          name="codigo"
          label="Código do aplicativo"
          error={erroCampo ?? undefined}
          recusas={recusas}
          onCompleto={() => formRef.current?.requestSubmit()}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" carregando={ocupado}>
            Confirmar e ativar
          </Button>
          <Button
            variante="secundario"
            onClick={() => {
              setEtapa({ tipo: 'inicio' });
              setErro(null);
              setErroCampo(null);
            }}
          >
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Códigos de recuperação: mostrados uma vez; o banco guarda só o hash. */
export function CodigosDeRecuperacao({
  codigos,
  onConcluir,
}: {
  codigos: string[];
  onConcluir: () => void;
}) {
  const [guardou, setGuardou] = useState(false);
  const texto = codigos.join('\n');
  return (
    <div className="flex flex-col gap-4">
      <Aviso tom="sucesso" titulo="Verificação em duas etapas ativada.">
        Guarde estes códigos de recuperação agora. Eles não aparecem de novo. Cada um vale uma vez,
        para entrar quando você estiver sem o celular.
      </Aviso>
      <ol
        aria-label="Códigos de recuperação"
        className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-controle border border-linha bg-gelo-superficie p-4 sm:max-w-md"
      >
        {codigos.map((c) => (
          <li key={c} className="dado text-texto text-tinta" translate="no">
            {c}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <BotaoCopiar texto={texto} rotulo="Copiar os códigos" />
        <Button
          variante="secundario"
          icone={<DownloadSimple size={16} />}
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob(
                [`lab-manager — códigos de recuperação\nCada código vale uma vez.\n\n${texto}\n`],
                { type: 'text/plain;charset=utf-8' },
              ),
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = 'lab-manager-codigos-de-recuperacao.txt';
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Baixar arquivo .txt
        </Button>
      </div>
      <Checkbox
        id="guardei-codigos"
        label="Guardei os códigos em um lugar seguro"
        checked={guardou}
        onChange={(e) => setGuardou(e.target.checked)}
      />
      <div>
        <Button onClick={onConcluir} disabled={!guardou}>
          Concluir
        </Button>
      </div>
    </div>
  );
}

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      variante="secundario"
      icone={<Copy size={16} />}
      onClick={() => {
        void navigator.clipboard?.writeText(texto).then(() => {
          setCopiado(true);
          window.setTimeout(() => setCopiado(false), 2000);
        });
      }}
    >
      <span aria-live="polite">{copiado ? 'Copiado' : rotulo}</span>
    </Button>
  );
}
