import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Dialog,
  EmptyState,
  ErrorState,
  LevelTag,
  LinkButton,
  Pagina,
  ResourceList,
  ResourceRow,
  Section,
  SelectField,
  StatusTag,
  TextField,
} from '../../components';
import { Plus } from '../../components/icones';
import { BRAZIL_TIMEZONES } from '../../lib/academicLevel';
import { mensagemParaUsuario } from '../../lib/db';
import { nomeDoFuso } from '../../lib/formatos';
import type { Laboratory, UmbrellaProject } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { AssistenteDoLaboratorio } from '../assistente/AssistenteDoLaboratorio';
import { BolsasDoLaboratorio } from '../bolsas/BolsasDoLaboratorio';
import { PaletaDoLaboratorioSection } from '../aparencia/AparenciaSecoes';
import {
  CabecalhoDoLaboratorio,
  IdentidadeDoLaboratorio,
} from './identidade/IdentidadeDoLaboratorio';
import {
  useLab,
  useLabPeople,
  useLabProjects,
  useProjectMembers,
  useSaveProject,
  useSetViceCoordinator,
  useUpdateLab,
} from './labApi';
import { Ajuda } from '../ajuda/Ajuda';

/**
 * A2 & A9: detalhes do laboratório em /lab/:labId (projetos, vice-coordenação e configurações).
 */
export function LabDetailPage() {
  const { user } = useAuth();
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const projetos = useLabProjects(labId);
  const [novoProjeto, setNovoProjeto] = useState(false);

  if (lab.isLoading) return <Carregando forma="pagina" rotulo="Carregando o laboratório…" />;
  if (lab.error || !lab.data) {
    return (
      <Pagina
        titulo="Laboratório"
        trilha={[{ rotulo: 'Laboratórios', para: '/lab' }, { rotulo: 'Laboratório' }]}
      >
        <ErrorState
          titulo="Não foi possível abrir este laboratório."
          erro={lab.error}
          onRetry={() => void lab.refetch()}
          acao={
            <LinkButton variante="discreto" to="/lab">
              Voltar aos laboratórios
            </LinkButton>
          }
        />
      </Pagina>
    );
  }
  const l = lab.data;
  const lista = projetos.data ?? [];

  return (
    <Pagina
      titulo={l.name}
      aoLado={<Ajuda chave="laboratorio" nome="Laboratório" sobreFaixa />}
      trilha={[{ rotulo: 'Laboratórios', para: '/lab' }, { rotulo: l.name }]}
      contexto={
        <>
          {l.institution ?? 'Instituição não informada'} · {nomeDoFuso(l.timezone)}
        </>
      }
      acoes={
        <LinkButton variante="secundario" sobreFaixa to={`/lab/${l.id}/piloto`}>
          Métricas do piloto
        </LinkButton>
      }
    >
      {/* Fase 2B (H6): banner com o logo do laboratório. */}
      <CabecalhoDoLaboratorio labId={l.id} />
      <Section
        primeira
        titulo="Projetos"
        descricao="Projetos guarda-chuva do laboratório. Abra um projeto para ver membros, orientações e convites."
        acao={
          // Sem projetos, a ação fica só no estado vazio (um único "Adicionar projeto").
          lista.length > 0 ? (
            <Button
              variante="secundario"
              icone={<Plus size={16} />}
              onClick={() => setNovoProjeto(true)}
            >
              Adicionar projeto
            </Button>
          ) : null
        }
      >
        {projetos.isLoading ? (
          <Carregando rotulo="Carregando projetos…" linhas={3} />
        ) : projetos.error ? (
          <ErrorState
            titulo="Não foi possível carregar os projetos."
            erro={projetos.error}
            onRetry={() => void projetos.refetch()}
          />
        ) : lista.length === 0 ? (
          <EmptyState
            titulo="Nenhum projeto ainda."
            descricao="Cadastre o primeiro projeto para gerar convites e receber planos."
            acao={
              <Button icone={<Plus size={16} />} onClick={() => setNovoProjeto(true)}>
                Adicionar projeto
              </Button>
            }
          />
        ) : (
          <ResourceList rotulo="Projetos do laboratório">
            {lista.map((p) => (
              <LinhaDoProjeto key={p.id} project={p} />
            ))}
          </ResourceList>
        )}
      </Section>

      {user && (user.id === l.coordinator_id || user.id === l.vice_coordinator_id) ? (
        <BolsasDoLaboratorio labId={l.id} fuso={l.timezone} />
      ) : null}
      <ViceCoordenacao lab={l} projectIds={lista.map((p) => p.id)} />
      <Configuracoes key={`${l.name}-${l.timezone}`} lab={l} />
      {user && (user.id === l.coordinator_id || user.id === l.vice_coordinator_id) ? (
        <>
          <IdentidadeDoLaboratorio labId={l.id} />
          <PaletaDoLaboratorioSection labId={l.id} />
        </>
      ) : null}
      <AssistenteDoLaboratorio labId={l.id} />

      <Dialog
        aberto={novoProjeto}
        onFechar={() => setNovoProjeto(false)}
        titulo="Adicionar projeto"
      >
        <NovoProjeto labId={l.id} onCriado={() => setNovoProjeto(false)} />
      </Dialog>
    </Pagina>
  );
}

function LinhaDoProjeto({ project }: { project: UmbrellaProject }) {
  const membros = useProjectMembers(project.id);
  const ativos = (membros.data ?? []).filter((m) => m.status === 'ACTIVE').length;
  const pendentes = (membros.data ?? []).filter((m) => m.status === 'PENDING').length;
  return (
    <ResourceRow
      para={`/lab/${project.lab_id}/projetos/${project.id}`}
      destaque={pendentes > 0}
      titulo={
        <>
          <span className="dado" translate="no">
            {project.code}
          </span>{' '}
          {project.title}
        </>
      }
      meta={
        membros.data ? (
          <>
            <span>
              <span className="dado">{ativos}</span> {ativos === 1 ? 'membro' : 'membros'}
            </span>
            {pendentes > 0 ? (
              <span>
                <span className="dado">{pendentes}</span> {pendentes === 1 ? 'pedido' : 'pedidos'}{' '}
                de entrada
              </span>
            ) : null}
          </>
        ) : null
      }
      status={
        project.active ? null : <StatusTag situacao="neutro" rotulo="Desativado" icone="Prohibit" />
      }
    />
  );
}

function NovoProjeto({ labId, onCriado }: { labId: string; onCriado: () => void }) {
  const save = useSaveProject();
  const [codigo, setCodigo] = useState('');
  const [titulo, setTitulo] = useState('');
  const [erros, setErros] = useState<{ codigo?: string; titulo?: string }>({});
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const novos = {
          codigo: codigo.trim() ? undefined : 'Informe o código do projeto.',
          titulo: titulo.trim() ? undefined : 'Informe o título do projeto.',
        };
        setErros(novos);
        if (novos.codigo || novos.titulo) {
          document
            .getElementById(novos.codigo ? `novo-codigo-${labId}` : `novo-titulo-${labId}`)
            ?.focus();
          return;
        }
        save.mutate({ labId, code: codigo, title: titulo, active: true }, { onSuccess: onCriado });
      }}
    >
      <TextField
        id={`novo-codigo-${labId}`}
        label="Código"
        error={erros.codigo}
        hint="Exemplo: PRO1234-2026"
        spellCheck={false}
        autoComplete="off"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value)}
      />
      <TextField
        id={`novo-titulo-${labId}`}
        label="Título do projeto"
        error={erros.titulo}
        autoComplete="off"
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
      />
      {save.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(save.error, 'Não foi possível adicionar o projeto. Tente de novo.')}
        </Aviso>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" carregando={save.isPending}>
          Adicionar projeto
        </Button>
      </div>
    </form>
  );
}

function ViceCoordenacao({ lab, projectIds }: { lab: Laboratory; projectIds: string[] }) {
  const { user } = useAuth();
  const titular = user?.id === lab.coordinator_id;
  const pessoas = useLabPeople(lab.id, projectIds);
  const definir = useSetViceCoordinator();
  const candidatos = (pessoas.data ?? []).filter((p) => p.id !== lab.coordinator_id);
  const atual = candidatos.find((p) => p.id === lab.vice_coordinator_id);

  return (
    <Section
      titulo="Vice-coordenação"
      descricao={`A vice-coordenação tem os mesmos poderes da coordenação: projetos, convites, membros, fuso e planos.${
        titular ? '' : ' Só a coordenação titular pode alterar.'
      }`}
    >
      {titular ? (
        <div className="max-w-md">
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
        <p className="flex items-center gap-2 text-texto font-medium text-tinta">
          {lab.vice_coordinator_id ? (atual?.nome ?? 'Você') : 'Sem vice'}
          {atual?.level ? <LevelTag level={atual.level} /> : null}
        </p>
      )}
      {definir.error ? (
        <div className="mt-3">
          <Aviso tom="erro">
            {mensagemParaUsuario(definir.error, 'Não foi possível alterar a vice-coordenação.')}
          </Aviso>
        </div>
      ) : null}
    </Section>
  );
}

function Configuracoes({ lab }: { lab: Laboratory }) {
  const updateLab = useUpdateLab();
  const [nome, setNome] = useState(lab.name);
  const [erroNome, setErroNome] = useState<string | null>(null);
  const [instituicao, setInstituicao] = useState(lab.institution ?? '');
  const [timezone, setTimezone] = useState(lab.timezone);
  const [salvo, setSalvo] = useState(false);
  return (
    <Section titulo="Configurações" descricao="Nome, instituição e fuso horário usados nos prazos.">
      <form
        className="grid max-w-2xl gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSalvo(false);
          if (nome.trim().length < 3) {
            setErroNome('Digite o nome do laboratório (pelo menos 3 caracteres).');
            document.getElementById(`lab-nome-${lab.id}`)?.focus();
            return;
          }
          setErroNome(null);
          updateLab.mutate(
            { id: lab.id, name: nome, institution: instituicao, timezone },
            { onSuccess: () => setSalvo(true) },
          );
        }}
      >
        <TextField
          id={`lab-nome-${lab.id}`}
          label="Nome"
          error={erroNome ?? undefined}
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
                {nomeDoFuso(tz.iana)}
              </option>
            ))}
          </SelectField>
        </div>
        {updateLab.error ? (
          <div className="sm:col-span-2">
            <Aviso tom="erro">
              {mensagemParaUsuario(updateLab.error, 'Não foi possível salvar. Tente de novo.')}
            </Aviso>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" variante="secundario" carregando={updateLab.isPending}>
            Salvar configurações
          </Button>
          <p role="status" className="text-texto-meta text-tinta-suave">
            {salvo ? 'Configurações salvas.' : ''}
          </p>
        </div>
      </form>
    </Section>
  );
}
