import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { Aviso, Button, TextField } from '../../components';
import { db } from '../../lib/db';
import { AuthLayout } from './AuthLayout';
import { traduzirErroAuth } from './authErrors';

const schema = z.object({ email: z.email('Digite um e-mail válido.') });
type FormValues = z.infer<typeof schema>;

export function RecoverPasswordPage() {
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async ({ email }: FormValues) => {
    setErro(null);
    try {
      const { error } = await db().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/nova-senha`,
      });
      if (error) {
        setErro(traduzirErroAuth(error.message));
        return;
      }
      setEnviado(true);
    } catch (e) {
      setErro(e instanceof Error ? traduzirErroAuth(e.message) : String(e));
    }
  };

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Enviaremos um link para você criar uma senha nova."
    >
      {enviado ? (
        <Aviso tom="sucesso">Se existir uma conta com este e-mail, o link já está a caminho.</Aviso>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
          {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
          <TextField
            id="email"
            label="E-mail"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" carregando={isSubmitting} largo>
            Enviar link
          </Button>
        </form>
      )}
      <p className="mt-6 text-texto-pequeno">
        <Link
          to="/entrar"
          className="font-medium text-petroleo-link underline-offset-2 hover:underline"
        >
          Voltar para a entrada
        </Link>
      </p>
    </AuthLayout>
  );
}
