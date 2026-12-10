import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Aviso, Button, CampoDeCodigo, Carregando, Checkbox, TextField } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { queryClient } from '../../lib/queryClient';
import { sessaoIncompleta } from '../../lib/sessaoIncompleta';
import { codigoRecuperacaoValido, codigoTotpValido } from '../../lib/duasEtapas';
import { readPendingInvite } from '../invites/pendingInvite';
import { confiarNesteAparelho } from './aparelhoConfiavelApi';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { destinoDepoisDoLogin } from './authRedirect';
import { confirmarCodigo, fatorVerificado, usarCodigoRecuperacao } from './duasEtapasApi';

/**
 * Segunda etapa do login (Fase 2A, A4): o código de 6 dígitos do aplicativo autenticador ou,
 * sem o celular, um código de recuperação (que desliga a verificação e pede o cadastro de novo).
 * Fase 2B (H0.2): com a caixa marcada, este aparelho não pede o código por 30 dias. Com
 * `state.confirmar`, pede o código mesmo numa sessão aceita pelo aparelho confiável (autorizar
 * um assistente de IA exige o código digitado).
 */
export function VerificacaoPage() {
  const { user, session, loading, segundaEtapaPendente, signOut } = useAuth();
  const location = useLocation();
  const [modo, setModo] = useState<'aplicativo' | 'recuperacao'>('aplicativo');
  const [erro, setErro] = useState<string | null>(null);
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recuperado, setRecuperado] = useState(false);
  const campoRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [recusas, setRecusas] = useState(0);
  const [confiar, setConfiar] = useState(true);

  if (loading) return <Carregando forma="pagina" rotulo="Verificando sua sessão…" />;
  if (!user) return <Navigate to="/entrar" replace />;
  const confirmar = Boolean((location.state as { confirmar?: boolean } | null)?.confirmar);
  const pedeCodigo = segundaEtapaPendente || (confirmar && sessaoIncompleta(session));
  if (recuperado && !pedeCodigo) {
    return <Navigate to="/perfil" replace state={{ duasEtapasRemovidas: true }} />;
  }
  if (!pedeCodigo) {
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
        void queryClient.invalidateQueries({ queryKey: ['duas-etapas'] });
        // A sessão já é aal2 e a tela segue; o registro termina em segundo plano.
        if (confiar && user) void confiarNesteAparelho(user.id);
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
        {/* Antes do campo: completar as 6 casas já envia. */}
        {aplicativo ? (
          <Checkbox
            id="confiar-aparelho"
            label="Não pedir o código neste aparelho por 30 dias"
            hint="Desmarque em computador compartilhado. Você pode remover o aparelho em Perfil, Segurança."
            checked={confiar}
            onChange={(e) => setConfiar(e.target.checked)}
          />
        ) : null}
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
