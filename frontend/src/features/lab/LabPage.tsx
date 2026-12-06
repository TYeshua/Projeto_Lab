import { AntesDeCoordenar } from '../auth/AntesDeCoordenar';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Dialog,
  EmptyState,
  ErrorState,
  LinkButton,
  Pagina,
  ResourceList,
  ResourceRow,
  SelectField,
  StatusTag,
  TextField,
} from '../../components';
import { Plus } from '../../components/icones';
import { BRAZIL_TIMEZONES } from '../../lib/academicLevel';
import { mensagemParaUsuario } from '../../lib/db';
import { nomeDoFuso } from '../../lib/formatos';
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

  if (labs.isLoading) return <Carregando forma="pagina" rotulo="Carregando laboratórios…" />;
  if (labs.error) {
    return (
      <Pagina titulo="Laboratórios">
        <ErrorState
          titulo="Não foi possível carregar seus laboratórios."
          erro={labs.error}
          onRetry={() => void labs.refetch()}
        />
      </Pagina>
    );
  }

  const lista = labs.data ?? [];

  return (
    <Pagina
      titulo="Seus laboratórios"
      contexto="Escolha um laboratório para gerenciar projetos, membros, convites e fuso horário."
      acoes={
        <Button
          variante="secundario"
          sobreFaixa
          icone={<Plus size={16} />}
          onClick={() => setCriando(true)}
        >
          Criar outro laboratório
        </Button>
      }
    >
      {lista.length === 0 ? (
        <EmptyState
          titulo="Você ainda não coordena nenhum laboratório."
          descricao="Crie um laboratório para convidar a equipe e acompanhar os planos."
          acao={<LinkButton to="/comecar">Criar laboratório</LinkButton>}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {lista.map((lab) => (
            <LaboratorioNaLista
              key={lab.id}
              lab={lab}
              isTitular={lab.coordinator_id === user?.id}
            />
          ))}
        </div>
      )}
      <Dialog
        aberto={criando}
        onFechar={() => setCriando(false)}
        titulo="Criar outro laboratório"
        largura="larga"
      >
        <AntesDeCoordenar>
          <NovoLaboratorio onClose={() => setCriando(false)} />
        </AntesDeCoordenar>
      </Dialog>
    </Pagina>
  );
}

function LaboratorioNaLista({ lab, isTitular }: { lab: Laboratory; isTitular: boolean }) {
  const projetos = useLabProjects(lab.id);
  const n = projetos.data?.length ?? 0;
  return (
    <section aria-label={lab.name}>
      <ResourceList rotulo={`Laboratório ${lab.name}`}>
        <ResourceRow
          para={`/lab/${lab.id}`}
          titulo={<span className="text-texto-destaque">{lab.name}</span>}
          contexto={
            <>
              {lab.institution ?? 'Instituição não informada'} · {nomeDoFuso(lab.timezone)}
            </>
          }
          meta={
            <>
              <span>{isTitular ? 'Coordenação' : 'Vice-coordenação'}</span>
              {projetos.data ? (
                <span>
                  <span className="dado">{n}</span> {n === 1 ? 'projeto' : 'projetos'}
                </span>
              ) : null}
            </>
          }
          status={
            <span className="text-texto-pequeno font-medium text-petroleo-link">
              Gerenciar laboratório
            </span>
          }
        />
      </ResourceList>
      {n > 0 ? (
        <ul
          aria-label={`Projetos de ${lab.name}`}
          className="ml-4 border-l border-linha pl-2 sm:ml-6"
        >
          {(projetos.data ?? []).map((p) => (
            <ResourceRow
              key={p.id}
              para={`/lab/${lab.id}/projetos/${p.id}`}
              titulo={
                <span className="dado" translate="no">
                  {p.code}
                </span>
              }
              contexto={p.title}
              status={
                p.active ? null : (
                  <StatusTag situacao="neutro" rotulo="Desativado" icone="Prohibit" />
                )
              }
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function NovoLaboratorio({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const createLab = useCreateLab();
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [timezone, setTimezone] = useState('America/Belem');
  const [projectCode, setProjectCode] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setErroLocal(null);
        if (name.trim().length < 3) {
          setErroLocal('Digite o nome do laboratório (pelo menos 3 caracteres).');
          return;
        }
        if ((projectCode.trim() === '') !== (projectTitle.trim() === '')) {
          setErroLocal('Preencha o código e o título do primeiro projeto, ou deixe ambos vazios.');
          return;
        }
        const labId = await createLab
          .mutateAsync({ name, institution, timezone, projectCode, projectTitle })
          .catch(() => null);
        if (!labId) return;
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
            {nomeDoFuso(tz.iana)}
          </option>
        ))}
      </SelectField>
      <TextField
        id="novo-lab-proj-codigo"
        label="Código do primeiro projeto (opcional)"
        spellCheck={false}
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
          <Aviso tom="erro">{erroLocal}</Aviso>
        </div>
      ) : null}
      {createLab.error ? (
        <div className="sm:col-span-2">
          <Aviso tom="erro">
            {mensagemParaUsuario(
              createLab.error,
              'Não foi possível criar o laboratório. Tente de novo.',
            )}
          </Aviso>
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        <Button variante="secundario" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" carregando={createLab.isPending}>
          Criar laboratório
        </Button>
      </div>
    </form>
  );
}
