import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, PageHeader, TextField } from '../../components/ui';
import { useCreateLab } from '../lab/labApi';

const labSchema = z
  .object({
    name: z.string().trim().min(3, 'Digite o nome do laboratório.'),
    institution: z.string().trim(),
    projectCode: z.string().trim().max(40, 'Use no máximo 40 caracteres.'),
    projectTitle: z.string().trim().max(200, 'Use no máximo 200 caracteres.'),
  })
  .refine((v) => (v.projectCode === '') === (v.projectTitle === ''), {
    path: ['projectTitle'],
    message: 'Preencha o código e o título do projeto, ou deixe os dois em branco.',
  });
type LabValues = z.infer<typeof labSchema>;

export function StartPage() {
  const navigate = useNavigate();
  const createLab = useCreateLab();
  const [codigo, setCodigo] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LabValues>({
    resolver: zodResolver(labSchema),
    defaultValues: { name: '', institution: '', projectCode: '', projectTitle: '' },
  });

  const onCreateLab = async (values: LabValues) => {
    await createLab.mutateAsync(values);
    navigate('/lab');
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Como você vai usar o lab-manager?"
        subtitle="Escolha uma das opções abaixo."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="text-texto-destaque font-bold">Sou coordenador(a): criar laboratório</h2>
          <p className="mt-1 text-texto-pequeno text-tinta-suave">
            Você cadastra o laboratório e os projetos guarda-chuva e depois convida os bolsistas.
          </p>
          <form
            onSubmit={handleSubmit(onCreateLab)}
            noValidate
            className="mt-5 flex flex-col gap-4"
          >
            {createLab.error ? <Alert tone="error">{createLab.error.message}</Alert> : null}
            <TextField
              id="lab-nome"
              label="Nome do laboratório"
              error={errors.name?.message}
              {...register('name')}
            />
            <TextField
              id="lab-instituicao"
              label="Instituição (opcional)"
              hint="Exemplo: UFPA"
              error={errors.institution?.message}
              {...register('institution')}
            />
            <TextField
              id="projeto-codigo"
              label="Código do primeiro projeto (opcional)"
              hint="Exemplo: PRO1234-2026"
              error={errors.projectCode?.message}
              {...register('projectCode')}
            />
            <TextField
              id="projeto-titulo"
              label="Título do primeiro projeto (opcional)"
              error={errors.projectTitle?.message}
              {...register('projectTitle')}
            />
            <Button type="submit" disabled={createLab.isPending}>
              {createLab.isPending ? 'Criando…' : 'Criar laboratório'}
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-texto-destaque font-bold">Tenho um código de convite</h2>
          <p className="mt-1 text-texto-pequeno text-tinta-suave">
            O coordenador do seu laboratório envia um link ou um código. Depois que você entrar, ele
            aprova seu pedido.
          </p>
          <form
            className="mt-5 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (codigo.trim()) navigate(`/convite/${encodeURIComponent(codigo.trim())}`);
            }}
          >
            <TextField
              id="codigo-convite"
              label="Código do convite"
              autoComplete="off"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={!codigo.trim()}>
              Usar convite
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
