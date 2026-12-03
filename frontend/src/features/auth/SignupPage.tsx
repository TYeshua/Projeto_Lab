import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, SelectField, TextField } from '../../components/ui';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { db } from '../../lib/db';
import { readPendingInvite } from '../invites/pendingInvite';
import { CURRENT_TERMS_VERSION } from '../legal/termsConfig';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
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
      setErro(e instanceof Error ? traduzirErroAuth(e.message) : String(e));
    }
  };

  if (aguardandoEmail) {
    return (
      <AuthLayout title="Confirme seu e-mail">
        <Alert tone="success">
          Enviamos um link de confirmação para <strong>{aguardandoEmail}</strong>. Abra o link e
          depois entre com sua senha{convite ? '; o convite será aceito automaticamente' : ''}.
        </Alert>
        <p className="mt-6 text-texto-pequeno">
          <Link to="/entrar" className="font-semibold text-petroleo-link">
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
        convite ? 'Depois do cadastro, seu pedido de entrada no projeto será enviado.' : undefined
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {erro ? <Alert tone="error">{erro}</Alert> : null}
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
        <div>
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-texto-pequeno text-tinta">
            <input
              id="aceitar-termos"
              type="checkbox"
              className="mt-1 h-4 w-4"
              {...register('acceptedTerms')}
            />
            <span>
              Li e aceito os{' '}
              <Link
                to="/termos"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-petroleo-link underline"
              >
                Termos de uso
              </Link>{' '}
              e a{' '}
              <Link
                to="/privacidade"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-petroleo-link underline"
              >
                Política de privacidade
              </Link>
              .
            </span>
          </label>
          {errors.acceptedTerms?.message ? (
            <p className="mt-1 text-texto-meta font-medium text-atrasado-texto" role="alert">
              {errors.acceptedTerms.message}
            </p>
          ) : null}
        </div>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Criando conta…' : 'Criar conta'}
        </Button>
      </form>
      <p className="mt-6 text-texto-pequeno text-tinta-suave">
        Já tem conta?{' '}
        <Link to="/entrar" state={location.state} className="font-semibold text-petroleo-link">
          Entrar
        </Link>
      </p>
    </AuthLayout>
  );
}
