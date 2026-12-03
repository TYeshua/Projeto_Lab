import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, TextField } from '../../components/ui';
import { db } from '../../lib/db';
import { readPendingInvite } from '../invites/pendingInvite';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { destinoDepoisDoLogin } from './authRedirect';
import { traduzirErroAuth } from './authErrors';

const schema = z.object({
  email: z.email('Digite um e-mail válido.'),
  password: z.string().min(1, 'Digite sua senha.'),
});
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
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
      const { error } = await db().auth.signInWithPassword(values);
      if (error) {
        setErro(traduzirErroAuth(error.message));
        return;
      }
      navigate(destinoDepoisDoLogin(location.state, readPendingInvite()), { replace: true });
    } catch (e) {
      setErro(e instanceof Error ? traduzirErroAuth(e.message) : String(e));
    }
  };

  return (
    <AuthLayout title="Entrar" subtitle="Acesse seus planos de trabalho e relatórios.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {erro ? <Alert tone="error">{erro}</Alert> : null}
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
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <div className="mt-6 flex flex-col gap-2 text-texto-pequeno">
        <Link to="/recuperar-senha" className="font-semibold text-petroleo-link">
          Esqueci minha senha
        </Link>
        <p className="text-tinta-suave">
          Ainda não tem conta?{' '}
          <Link to="/cadastro" state={location.state} className="font-semibold text-petroleo-link">
            Criar conta
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
