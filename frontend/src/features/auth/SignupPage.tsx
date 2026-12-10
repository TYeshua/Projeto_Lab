import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Aviso, Button, Checkbox, SelectField, TextField } from '../../components';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { db } from '../../lib/db';
import { readPendingInvite } from '../invites/pendingInvite';
import { CURRENT_TERMS_VERSION } from '../legal/termsConfig';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { BotaoGoogle } from './BotaoGoogle';
import { destinoDepoisDoLogin } from './authRedirect';
import { traduzirErroAuth } from './authErrors';

const schema = z
  .object({
    fullName: z.string().trim().min(3, 'Digite seu nome completo.'),
    academicLevel: z.enum(['IC', 'MESTRADO', 'DOUTORADO', 'POSDOC', 'OUTRO'], {
      message: 'Escolha seu nível atual.',
    }),
    email: z.email('Digite um e-mail válido.'),
    password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
    confirm: z.string(),
    acceptedTerms: z.boolean().refine((v) => v === true, {
      message: 'Você precisa aceitar os Termos de uso e a Política de privacidade.',
    }),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'As senhas não são iguais.',
  });
type FormValues = z.infer<typeof schema>;

export function SignupPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
  const [aguardandoEmail, setAguardandoEmail] = useState<string | null>(null);
  const convite = readPendingInvite();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (user) {
    return <Navigate to={destinoDepoisDoLogin(location.state, readPendingInvite())} replace />;
  }

  const onSubmit = async (values: FormValues) => {
    setErro(null);
    try {
      const { data, error } = await db().auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: {
            full_name: values.fullName.trim(),
            academic_level: values.academicLevel,
            terms_version: CURRENT_TERMS_VERSION,
          },
          emailRedirectTo: `${window.location.origin}/entrar`,
        },
      });
      if (error) {
        setErro(traduzirErroAuth(error.message));
        return;
      }
      if (data.session) {
        navigate(destinoDepoisDoLogin(location.state, readPendingInvite()), { replace: true });
      } else {
        setAguardandoEmail(values.email);
      }
    } catch (e) {
      setErro(traduzirErroAuth(e instanceof Error ? e.message : ''));
    }
  };

  if (aguardandoEmail) {
    return (
      <AuthLayout title="Confirme seu e-mail">
        <Aviso tom="sucesso">
          Enviamos um link de confirmação para <strong>{aguardandoEmail}</strong>. Abra o link e
          depois entre com sua senha{convite ? '; o convite será aceito automaticamente' : ''}.
        </Aviso>
        <p className="mt-6 text-texto-pequeno">
          <Link
            to="/entrar"
            className="font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Ir para a tela de entrada
          </Link>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Criar conta"
      subtitle={
        convite ? (
          <>
            Você chegou pelo convite <span className="dado text-tinta">{convite}</span>. Depois do
            cadastro, o pedido de entrada no projeto é enviado.
          </>
        ) : (
          'Leva menos de um minuto. Use o e-mail da instituição, se tiver.'
        )
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <TextField
          id="nome"
          label="Nome completo"
          autoComplete="name"
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <SelectField
          id="nivel-academico"
          label="Seu nível atual"
          error={errors.academicLevel?.message}
          defaultValue=""
          {...register('academicLevel')}
        >
          <option value="">Escolha seu nível</option>
          {ACADEMIC_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {ACADEMIC_LEVEL_LABEL[lvl]}
            </option>
          ))}
        </SelectField>
        <TextField
          id="email"
          label="E-mail"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          id="senha"
          label="Senha"
          type="password"
          autoComplete="new-password"
          hint="Pelo menos 8 caracteres."
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          id="confirmar-senha"
          label="Repita a senha"
          type="password"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm')}
        />
        <Checkbox
          id="aceitar-termos"
          error={errors.acceptedTerms?.message}
          label={
            <>
              Li e aceito os{' '}
              <Link
                to="/termos"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-petroleo-link underline underline-offset-2"
              >
                Termos de uso
              </Link>{' '}
              e a{' '}
              <Link
                to="/privacidade"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-petroleo-link underline underline-offset-2"
              >
                Política de privacidade
              </Link>
              <span className="sr-only"> (abrem em nova aba)</span>.
            </>
          }
          {...register('acceptedTerms')}
        />
        <Button type="submit" carregando={isSubmitting} largo>
          Criar conta
        </Button>
      </form>
      <div className="mt-5 flex flex-col gap-3">
        <p className="flex items-center gap-3 text-texto-pequeno text-tinta-suave before:h-px before:flex-1 before:bg-linha after:h-px after:flex-1 after:bg-linha">
          ou
        </p>
        <BotaoGoogle rotulo="Criar conta com Google" onErro={setErro} />
        <p className="text-texto-meta text-tinta-suave">
          Com o Google, você escolhe o nível e aceita os termos no primeiro acesso.
        </p>
      </div>
      <p className="mt-6 text-texto-pequeno text-tinta-suave">
        Já tem conta?{' '}
        <Link
          to="/entrar"
          state={location.state}
          className="font-medium text-petroleo-link underline-offset-2 hover:underline"
        >
          Entrar
        </Link>
      </p>
    </AuthLayout>
  );
}
