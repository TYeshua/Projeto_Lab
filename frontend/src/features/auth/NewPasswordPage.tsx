import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { Aviso, Button, Carregando, TextField } from '../../components';
import { db } from '../../lib/db';
import { useAuth } from './AuthContext';
import { AuthLayout } from './AuthLayout';
import { traduzirErroAuth } from './authErrors';

const schema = z
  .object({
    password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'As senhas não são iguais.',
  });
type FormValues = z.infer<typeof schema>;

export function NewPasswordPage() {
  const { loading, user } = useAuth();
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (loading) return <Carregando forma="pagina" rotulo="Verificando o link…" />;

  if (!user) {
    return (
      <AuthLayout title="Link inválido ou expirado">
        <p className="text-texto-pequeno text-tinta-suave">
          Peça um novo link de recuperação de senha.
        </p>
        <p className="mt-6 text-texto-pequeno">
          <Link
            to="/recuperar-senha"
            className="font-medium text-petroleo-link underline-offset-2 hover:underline"
          >
            Pedir novo link
          </Link>
        </p>
      </AuthLayout>
    );
  }

  const onSubmit = async ({ password }: FormValues) => {
    setErro(null);
    const { error } = await db().auth.updateUser({ password });
    if (error) {
      setErro(traduzirErroAuth(error.message));
      return;
    }
    navigate('/', { replace: true });
  };

  return (
    <AuthLayout title="Criar senha nova">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <TextField
          id="senha"
          label="Senha nova"
          type="password"
          autoComplete="new-password"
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
        <Button type="submit" carregando={isSubmitting} largo>
          Salvar senha
        </Button>
      </form>
    </AuthLayout>
  );
}
