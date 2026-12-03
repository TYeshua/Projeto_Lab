import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AcademicLevelBadge,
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
import type { Laboratory, UmbrellaProject } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import {
  useLab,
  useLabPeople,
  useLabProjects,
  useSaveProject,
  useSetViceCoordinator,
  useUpdateLab,
} from './labApi';

/**
 * A2 & A9: detalhes do laboratório em /lab/:labId (edição, fuso horário, vice-coordenação e projetos).
 */
export function LabDetailPage() {
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const projetos = useLabProjects(labId);

  if (lab.isLoading) return <Loading />;
  if (lab.error || !lab.data) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <Alert tone="error">{lab.error?.message ?? 'Laboratório não encontrado.'}</Alert>
        <div className="mt-4">
          <LinkButton variant="secondary" to="/lab">
            Voltar aos laboratórios
          </LinkButton>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <LabSection
        lab={lab.data}
        projetos={projetos.data ?? []}
        loadingProjects={projetos.isLoading}
      />
    </main>
  );
}

function LabSection({
  lab,
  projetos,
  loadingProjects,
}: {
  lab: Laboratory;
  projetos: UmbrellaProject[];
  loadingProjects: boolean;
}) {
  const updateLab = useUpdateLab();
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(lab.name);
  const [instituicao, setInstituicao] = useState(lab.institution ?? '');
  const [timezone, setTimezone] = useState(lab.timezone);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={lab.name}
        subtitle={`${lab.institution ?? 'Instituição não informada'} · Fuso: ${lab.timezone}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <LinkButton variant="secondary" to={`/lab/${lab.id}/piloto`}>
              Métricas do piloto
            </LinkButton>
            <LinkButton variant="secondary" to="/lab">
              Todos os laboratórios
            </LinkButton>
            <Button
              variant="secondary"
              onClick={() => setEditando((v) => !v)}
              aria-expanded={editando}
            >
              {editando ? 'Fechar edição' : 'Editar laboratório'}
            </Button>
          </div>
        }
      />

      {editando ? (
        <Card>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              updateLab.mutate(
                { id: lab.id, name: nome, institution: instituicao, timezone },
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
            <div className="sm:col-span-2">
              <SelectField
                id={`lab-fuso-${lab.id}`}
                label="Fuso horário do laboratório"
                hint="As datas de prazo e atraso dos relatórios seguem este calendário local."
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {BRAZIL_TIMEZONES.map((tz) => (
                  <option key={tz.iana} value={tz.iana}>
                    {tz.label}
                  </option>
                ))}
              </SelectField>
            </div>
            {updateLab.error ? (
              <div className="sm:col-span-2">
                <Alert tone="error">{updateLab.error.message}</Alert>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={updateLab.isPending || nome.trim().length < 3}>
                Salvar
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <ViceCoordinatorCard lab={lab} projectIds={projetos.map((p) => p.id)} />

      <Card>
        <h2 className="text-texto-destaque font-bold">Projetos guarda-chuva</h2>
        {loadingProjects ? <Loading /> : null}
        <ul className="mt-4 divide-y divide-linha">
          {projetos.map((p) => (
            <ProjectRow key={p.id} project={p} />
          ))}
        </ul>
        {!loadingProjects && projetos.length === 0 ? (
          <p className="mt-2 text-texto-pequeno text-tinta-suave">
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
  const projectPath = `/lab/${project.lab_id}/projetos/${project.id}`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link to={projectPath} className="font-semibold text-petroleo-link hover:underline">
          {project.code}
        </Link>
        <p className="text-texto-pequeno text-tinta-suave">{project.title}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`text-texto-meta font-semibold ${project.active ? 'text-petroleo-link' : 'text-tinta-suave'}`}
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
        <LinkButton variant="ghost" to={projectPath}>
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
      className="mt-6 grid gap-4 border-t border-linha pt-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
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

function ViceCoordinatorCard({ lab, projectIds }: { lab: Laboratory; projectIds: string[] }) {
  const { user } = useAuth();
  const titular = user?.id === lab.coordinator_id;
  const pessoas = useLabPeople(lab.id, projectIds);
  const definir = useSetViceCoordinator();
  const candidatos = (pessoas.data ?? []).filter((p) => p.id !== lab.coordinator_id);
  const atual = candidatos.find((p) => p.id === lab.vice_coordinator_id);

  return (
    <Card>
      <h2 className="text-texto-destaque font-bold">Vice-coordenação</h2>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">
        A vice-coordenação tem os mesmos poderes da coordenação: projetos, convites, membros, fuso e
        planos.
        {titular ? '' : ' Só a coordenação titular pode alterar.'}
      </p>
      {titular ? (
        <div className="mt-4 max-w-md">
          <SelectField
            id={`vice-${lab.id}`}
            label="Vice-coordenador(a)"
            hint={
              candidatos.length === 0
                ? 'A pessoa precisa estar ativa em algum projeto do laboratório.'
                : undefined
            }
            value={lab.vice_coordinator_id ?? ''}
            disabled={definir.isPending}
            onChange={(e) => definir.mutate({ labId: lab.id, viceId: e.target.value || null })}
          >
            <option value="">Sem vice</option>
            {candidatos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </SelectField>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2 text-texto-pequeno font-semibold">
          <span>{lab.vice_coordinator_id ? (atual?.nome ?? 'Você') : 'Sem vice'}</span>
          {atual?.level ? <AcademicLevelBadge level={atual.level} /> : null}
        </div>
      )}
      {definir.error ? (
        <div className="mt-3">
          <Alert tone="error">{definir.error.message}</Alert>
        </div>
      ) : null}
    </Card>
  );
}
