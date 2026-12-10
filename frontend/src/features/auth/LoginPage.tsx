import { lazy, Suspense, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Aviso } from '../../components/Aviso';
import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import { db } from '../../lib/db';
import { readPendingInvite } from '../invites/pendingInvite';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { BotaoGoogle, erroNaVoltaDoGoogle } from './BotaoGoogle';
import { ConhecerSemConta } from './ConhecerSemConta';
import { destinoDepoisDoLogin } from './authRedirect';
import { traduzirErroAuth } from './authErrors';

// Fase 2A (A0 da ESPEC-IA): o motor não baixa mais na entrada. Ele carrega depois do login (na
// área logada) ou aqui, se a pessoa pedir para ver. Assim /entrar cabe no orçamento de JS.
const ProgressoDoMotor = lazy(() =>
  import('./ProgressoDoMotor').then((m) => ({ default: m.ProgressoDoMotor })),
);

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Entrada. Validação própria e leve (sem react-hook-form/zod) para a primeira tela caber no
 * orçamento de JavaScript; aceita colar a senha e o gerenciador de senhas.
 */
export function LoginPage() {
  const { user, segundaEtapaPendente } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(erroNaVoltaDoGoogle);
  const [erros, setErros] = useState<{ email?: string; senha?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [verMotor, setVerMotor] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);

  if (user && segundaEtapaPendente) {
    return <Navigate to="/entrar/verificacao" replace state={location.state} />;
  }
  if (user) {
    return <Navigate to={destinoDepoisDoLogin(location.state, readPendingInvite())} replace />;
  }

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    const email = String(dados.get('email') ?? '').trim();
    const password = String(dados.get('senha') ?? '');
    const novos = {
      email: EMAIL_VALIDO.test(email) ? undefined : 'Digite um e-mail válido.',
      senha: password ? undefined : 'Digite sua senha.',
    };
    setErros(novos);
    if (novos.email) return emailRef.current?.focus();
    if (novos.senha) return senhaRef.current?.focus();
    setErro(null);
    setEnviando(true);
    // Enquanto o login vai e volta, já baixa a área logada e a tela inicial (os robôs mediram
    // 4,5 a 8 s entre o "Entrar" e o início pronto na homologação).
    void import('../../shell/AreaLogada').catch(() => undefined);
    void import('../home/HomePage').catch(() => undefined);
    try {
      const { error } = await db().auth.signInWithPassword({ email, password });
      if (error) {
        setErro(traduzirErroAuth(error.message));
        return;
      }
      navigate(destinoDepoisDoLogin(location.state, readPendingInvite()), { replace: true });
    } catch (err) {
      setErro(traduzirErroAuth(err instanceof Error ? err.message : ''));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AuthLayout title="Entrar" subtitle="Seus planos de trabalho, prazos e relatórios.">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <TextField
          ref={emailRef}
          id="email"
          name="email"
          label="E-mail"
          type="email"
          inputMode="email"
          enterKeyHint="next"
          autoComplete="email"
          spellCheck={false}
          error={erros.email}
        />
        <TextField
          ref={senhaRef}
          id="senha"
          name="senha"
          label="Senha"
          type="password"
          enterKeyHint="send"
          autoComplete="current-password"
          error={erros.senha}
        />
        <Button type="submit" carregando={enviando} largo>
          Entrar
        </Button>
      </form>
      <div className="mt-5 flex flex-col gap-5">
        <p className="flex items-center gap-3 text-texto-pequeno text-tinta-suave before:h-px before:flex-1 before:bg-linha after:h-px after:flex-1 after:bg-linha">
          ou
        </p>
        <BotaoGoogle onErro={setErro} />
      </div>
      <div className="mt-5">
        {verMotor ? (
          <Suspense fallback={null}>
            <ProgressoDoMotor />
          </Suspense>
        ) : (
          <button
            type="button"
            onClick={() => setVerMotor(true)}
            className="min-h-11 text-texto-pequeno font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Ver o motor de cálculo
          </button>
        )}
      </div>
      <div className="mt-8 flex flex-col gap-3 border-t border-linha pt-6 text-texto-pequeno">
        <Link
          to="/recuperar-senha"
          className="self-start font-medium text-petroleo-link underline-offset-2 hover:underline"
        >
          Esqueci minha senha
        </Link>
        <p className="text-tinta-suave">
          Ainda não tem conta?{' '}
          <Link
            to="/cadastro"
            state={location.state}
            className="font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Criar conta
          </Link>
        </p>
        <p className="text-tinta-suave">
          Primeira vez por aqui?{' '}
          <Link
            to="/ajuda"
            className="font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Ler o manual de uso
          </Link>
        </p>
      </div>
      <ConhecerSemConta />
    </AuthLayout>
  );
}
