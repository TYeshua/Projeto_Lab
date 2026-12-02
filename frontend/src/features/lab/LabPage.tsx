import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  LinkButton,
  Loading,
  PageHeader,
  TextField,
} from '../../components/ui';
import type { Laboratory, UmbrellaProject } from '../../types/domain';
import { useLabProjects, useMyLabs, useSaveProject, useUpdateLab } from './labApi';

export function LabPage() {
  const labs = useMyLabs();

  if (labs.isLoading) return <Loading />;
  if (labs.error)
    return (
      <main className="p-6">
        <Alert tone="error">{labs.error.message}</Alert>
      </main>
    );
  if (!labs.data || labs.data.length === 0) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <PageHeader title="Laboratório" />
        <Card>
          <p className="text-muted">Você ainda não coordena nenhum laboratório.</p>
          <LinkButton to="/comecar" className="mt-4">
            Criar laboratório
          </LinkButton>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      {labs.data.map((lab) => (
        <LabSection key={lab.id} lab={lab} />
      ))}
    </main>
  );
}

function LabSection({ lab }: { lab: Laboratory }) {
  const projetos = useLabProjects(lab.id);
  const updateLab = useUpdateLab();
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(lab.name);
  const [instituicao, setInstituicao] = useState(lab.institution ?? '');

  return (
    <section className="mb-10">
      <PageHeader
        title={lab.name}
        subtitle={lab.institution ?? 'Instituição não informada'}
        actions={
          <Button
            variant="secondary"
            onClick={() => setEditando((v) => !v)}
            aria-expanded={editando}
          >
            {editando ? 'Fechar edição' : 'Editar laboratório'}
          </Button>
        }
      />
      {editando ? (
        <Card className="mb-6">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              updateLab.mutate(
                { id: lab.id, name: nome, institution: instituicao },
                { onSuccess: () => setEditando(false) },
              );
            }}
          >
            <TextField
              id={`lab-nome-${lab.id}`}
              label="Nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
            <TextField
              id={`lab-inst-${lab.id}`}
              label="Instituição"
              value={instituicao}
              onChange={(e) => setInstituicao(e.target.value)}
            />
            {updateLab.error ? <Alert tone="error">{updateLab.error.message}</Alert> : null}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={updateLab.isPending || nome.trim().length < 3}>
                Salvar
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <h2 className="text-lg font-bold">Projetos guarda-chuva</h2>
        {projetos.isLoading ? <Loading /> : null}
        {projetos.error ? <Alert tone="error">{projetos.error.message}</Alert> : null}
        <ul className="mt-4 divide-y divide-line">
          {(projetos.data ?? []).map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
        </ul>
        {projetos.data && projetos.data.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            Nenhum projeto ainda. Cadastre o primeiro abaixo.
          </p>
        ) : null}
        <NewProjectForm labId={lab.id} />
      </Card>
    </section>
  );
}

function ProjectRow({ project }: { project: UmbrellaProject }) {
  const save = useSaveProject();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link to={`/lab/projetos/${project.id}`} className="font-semibold text-accent">
          {project.code}
        </Link>
        <p className="text-sm text-muted">{project.title}</p>
      </div>
      <div className="flex items-center gap-3">
        <span
          className={`text-xs font-semibold ${project.active ? 'text-accent-dark' : 'text-muted'}`}
        >
          {project.active ? '● Ativo' : '○ Inativo'}
        </span>
        <Button
          variant="secondary"
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              id: project.id,
              labId: project.lab_id,
              code: project.code,
              title: project.title,
              active: !project.active,
            })
          }
        >
          {project.active ? 'Desativar' : 'Ativar'}
        </Button>
        <LinkButton variant="ghost" to={`/lab/projetos/${project.id}`}>
          Membros e convites
        </LinkButton>
      </div>
    </li>
  );
}

function NewProjectForm({ labId }: { labId: string }) {
  const save = useSaveProject();
  const [codigo, setCodigo] = useState('');
  const [titulo, setTitulo] = useState('');
  return (
    <form
      className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          { labId, code: codigo, title: titulo, active: true },
          {
            onSuccess: () => {
              setCodigo('');
              setTitulo('');
            },
          },
        );
      }}
    >
      <TextField
        id={`novo-codigo-${labId}`}
        label="Código"
        hint="Exemplo: PRO1234-2026"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value)}
      />
      <TextField
        id={`novo-titulo-${labId}`}
        label="Título do projeto"
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
      />
      <Button type="submit" disabled={save.isPending || !codigo.trim() || !titulo.trim()}>
        Adicionar projeto
      </Button>
      {save.error ? (
        <div className="sm:col-span-3">
          <Alert tone="error">{save.error.message}</Alert>
        </div>
      ) : null}
    </form>
  );
}
