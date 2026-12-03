import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  LinkButton,
  Loading,
  PageHeader,
  SelectField,
  TextField,
} from '../../components/ui';
import { BRAZIL_TIMEZONES } from '../../lib/academicLevel';
import type { Laboratory } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { useCreateLab, useLabProjects, useMyLabs } from './labApi';

/**
 * A2: /lab funciona como seletor de laboratórios que o usuário coordena ou vice-coordena,
 * com atalho para criar outro laboratório e acesso direto a /lab/:labId e seus projetos.
 */
export function LabPage() {
  const { user } = useAuth();
  const labs = useMyLabs();
  const [criando, setCriando] = useState(false);

  if (labs.isLoading) return <Loading />;
  if (labs.error) {
    return (
      <main className="p-6">
        <Alert tone="error">{labs.error.message}</Alert>
      </main>
    );
  }

  const lista = labs.data ?? [];

  if (lista.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <PageHeader title="Laboratórios" />
        <Card>
          <p className="text-tinta-suave">Você ainda não coordena nenhum laboratório.</p>
          <LinkButton to="/comecar" className="mt-4">
            Criar laboratório
          </LinkButton>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <PageHeader
        title="Seus laboratórios"
        subtitle="Escolha um laboratório para gerenciar projetos, membros, convites e fuso horário."
        actions={
          <Button
            variant={criando ? 'secondary' : 'primary'}
            aria-expanded={criando}
            onClick={() => setCriando((v) => !v)}
          >
            {criando ? 'Cancelar' : 'Criar outro laboratório'}
          </Button>
        }
      />

      {criando ? (
        <div className="mb-6">
          <CreateAnotherLabCard onClose={() => setCriando(false)} />
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2">
        {lista.map((lab) => (
          <LabSelectorCard key={lab.id} lab={lab} isTitular={lab.coordinator_id === user?.id} />
        ))}
      </div>
    </main>
  );
}

function LabSelectorCard({ lab, isTitular }: { lab: Laboratory; isTitular: boolean }) {
  const projetos = useLabProjects(lab.id);

  return (
    <Card className="flex flex-col justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-texto-destaque font-bold break-words">{lab.name}</h2>
            <p className="text-texto-pequeno text-tinta-suave">
              {lab.institution ?? 'Instituição não informada'} · {lab.timezone}
            </p>
          </div>
          <span className="inline-flex items-center rounded-pilula bg-petroleo-tint px-2.5 py-0.5 text-texto-meta font-semibold text-petroleo-link whitespace-nowrap">
            {isTitular ? 'Coordenação' : 'Vice-coordenação'}
          </span>
        </div>

        <div className="mt-4 border-t border-linha pt-3">
          <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
            Projetos guarda-chuva
          </p>
          {projetos.isLoading ? (
            <p className="mt-1 text-texto-meta text-tinta-suave">Carregando…</p>
          ) : null}
          {!projetos.isLoading && (projetos.data ?? []).length === 0 ? (
            <p className="mt-1 text-texto-pequeno text-tinta-suave">
              Nenhum projeto cadastrado ainda.
            </p>
          ) : null}
          <ul className="mt-2 flex flex-col gap-1.5">
            {(projetos.data ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-texto-pequeno">
                <Link
                  to={`/lab/${lab.id}/projetos/${p.id}`}
                  className="font-semibold text-petroleo-link hover:underline"
                >
                  {p.code}
                </Link>
                <span className="truncate text-texto-meta text-tinta-suave">{p.title}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <LinkButton to={`/lab/${lab.id}`}>Gerenciar laboratório</LinkButton>
      </div>
    </Card>
  );
}

function CreateAnotherLabCard({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const createLab = useCreateLab();
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [timezone, setTimezone] = useState('America/Belem');
  const [projectCode, setProjectCode] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  return (
    <Card>
      <h2 className="text-texto-destaque font-bold">Criar outro laboratório</h2>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setErroLocal(null);
          if (name.trim().length < 3) {
            setErroLocal('Digite o nome do laboratório (pelo menos 3 caracteres).');
            return;
          }
          if ((projectCode.trim() === '') !== (projectTitle.trim() === '')) {
            setErroLocal(
              'Preencha o código e o título do primeiro projeto, ou deixe ambos vazios.',
            );
            return;
          }
          const labId = await createLab.mutateAsync({
            name,
            institution,
            timezone,
            projectCode,
            projectTitle,
          });
          onClose();
          navigate(`/lab/${labId}`);
        }}
      >
        <TextField
          id="novo-lab-nome"
          label="Nome do laboratório"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <TextField
          id="novo-lab-instituicao"
          label="Instituição (opcional)"
          value={institution}
          onChange={(e) => setInstitution(e.target.value)}
        />
        <SelectField
          id="novo-lab-fuso"
          label="Fuso horário"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        >
          {BRAZIL_TIMEZONES.map((tz) => (
            <option key={tz.iana} value={tz.iana}>
              {tz.label}
            </option>
          ))}
        </SelectField>
        <TextField
          id="novo-lab-proj-codigo"
          label="Código do primeiro projeto (opcional)"
          value={projectCode}
          onChange={(e) => setProjectCode(e.target.value)}
        />
        <div className="sm:col-span-2">
          <TextField
            id="novo-lab-proj-titulo"
            label="Título do primeiro projeto (opcional)"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
          />
        </div>
        {erroLocal ? (
          <div className="sm:col-span-2">
            <Alert tone="error">{erroLocal}</Alert>
          </div>
        ) : null}
        {createLab.error ? (
          <div className="sm:col-span-2">
            <Alert tone="error">{createLab.error.message}</Alert>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={createLab.isPending}>
            {createLab.isPending ? 'Criando…' : 'Salvar novo laboratório'}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}
