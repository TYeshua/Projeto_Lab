import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Aviso, Button, CampoDeCodigo, Carregando, TextField } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { codigoRecuperacaoValido, codigoTotpValido } from '../../lib/duasEtapas';
import { readPendingInvite } from '../invites/pendingInvite';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { destinoDepoisDoLogin } from './authRedirect';
import { confirmarCodigo, fatorVerificado, usarCodigoRecuperacao } from './duasEtapasApi';

/**
 * Segunda etapa do login (Fase 2A, A4): o código de 6 dígitos do aplicativo autenticador ou,
 * sem o celular, um código de recuperação (que desliga a verificação e pede o cadastro de novo).
 */
export function VerificacaoPage() {
  const { user, loading, segundaEtapaPendente, signOut } = useAuth();
  const location = useLocation();
  const [modo, setModo] = useState<'aplicativo' | 'recuperacao'>('aplicativo');
  const [erro, setErro] = useState<string | null>(null);
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recuperado, setRecuperado] = useState(false);
  const campoRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [recusas, setRecusas] = useState(0);

  if (loading) return <Carregando forma="pagina" rotulo="Verificando sua sessão…" />;
  if (!user) return <Navigate to="/entrar" replace />;
  if (recuperado && !segundaEtapaPendente) {
    return <Navigate to="/perfil" replace state={{ duasEtapasRemovidas: true }} />;
  }
  if (!segundaEtapaPendente) {
    return <Navigate to={destinoDepoisDoLogin(location.state, readPendingInvite())} replace />;
  }

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;
    const codigo = String(new FormData(e.currentTarget).get('codigo') ?? '');
    setErro(null);
    if (modo === 'aplicativo' && !codigoTotpValido(codigo)) {
      setErroCampo('Digite os 6 números que aparecem no aplicativo.');
      campoRef.current?.focus();
      return;
    }
    if (modo === 'recuperacao' && !codigoRecuperacaoValido(codigo)) {
      setErroCampo('O código de recuperação tem 10 letras e números, como ABCDE-23456.');
      campoRef.current?.focus();
      return;
    }
    setErroCampo(null);
    setEnviando(true);
    try {
      if (modo === 'aplicativo') {
        const fator = await fatorVerificado();
        if (!fator) {
          setErro('Não encontramos o aplicativo cadastrado. Entre de novo.');
          return;
        }
        await confirmarCodigo(fator.id, codigo);
      } else {
        const aceito = await usarCodigoRecuperacao(codigo);
        if (!aceito) {
          setErro('Código de recuperação inválido ou já usado.');
          campoRef.current?.select();
          return;
        }
        setRecuperado(true);
      }
    } catch (err) {
      setErro(mensagemParaUsuario(err, 'Não foi possível confirmar o código. Tente de novo.'));
      if (modo === 'aplicativo') setRecusas((n) => n + 1);
      else campoRef.current?.select();
    } finally {
      setEnviando(false);
    }
  };

  const aplicativo = modo === 'aplicativo';
  return (
    <AuthLayout
      title="Verificação em duas etapas"
      subtitle={
        aplicativo
          ? 'Abra o aplicativo autenticador e digite o código de 6 números do lab-manager.'
          : 'Digite um dos códigos de recuperação que você guardou. Cada um vale uma vez.'
      }
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        {aplicativo ? (
          <CampoDeCodigo
            key="aplicativo"
            ref={campoRef}
            id="codigo"
            name="codigo"
            label="Código do aplicativo"
            error={erroCampo ?? undefined}
            recusas={recusas}
            onCompleto={() => formRef.current?.requestSubmit()}
            autoFocus
          />
        ) : (
          <TextField
            key="recuperacao"
            ref={campoRef}
            id="codigo"
            name="codigo"
            label="Código de recuperação"
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="send"
            spellCheck={false}
            maxLength={11}
            className="dado tracking-wider uppercase"
            hint="Ao usar um código, a verificação em duas etapas é desligada e você cadastra o aplicativo de novo."
            error={erroCampo ?? undefined}
            autoFocus
          />
        )}
        <Button type="submit" carregando={enviando} largo>
          Confirmar
        </Button>
      </form>
      <div className="mt-8 flex flex-col items-start gap-3 border-t border-linha pt-6 text-texto-pequeno">
        <button
          type="button"
          className="min-h-11 font-medium text-petroleo-link underline-offset-2 hover:underline"
          onClick={() => {
            setModo(aplicativo ? 'recuperacao' : 'aplicativo');
            setErro(null);
            setErroCampo(null);
          }}
        >
          {aplicativo ? 'Estou sem o celular: usar um código de recuperação' : 'Usar o aplicativo'}
        </button>
        <button
          type="button"
          className="min-h-11 font-medium text-tinta-suave underline-offset-2 hover:underline"
          onClick={() => void signOut()}
        >
          Sair e entrar com outra conta
        </button>
      </div>
    </AuthLayout>
  );
}
