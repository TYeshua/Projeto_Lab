import { useParams } from 'react-router-dom';
import {
  Carregando,
  CountBadge,
  EmptyState,
  ErrorState,
  LinkButton,
  Pagina,
  ResourceList,
  ResourceRow,
  StatusTag,
} from '../../components';
import type { UmbrellaProject } from '../../types/domain';
import { useLab, useLabProjects, useProjectMembers } from './labApi';

function LinhaDeProjeto({ labId, p }: { labId: string; p: UmbrellaProject }) {
  const membros = useProjectMembers(p.id);
  const ativos = (membros.data ?? []).filter((m) => m.status === 'ACTIVE').length;
  const pendentes = (membros.data ?? []).filter((m) => m.status === 'PENDING').length;
  return (
    <ResourceRow
      para={`/lab/${labId}/projetos/${p.id}`}
      titulo={
        <>
          <span className="dado" translate="no">
            {p.code}
          </span>{' '}
          {p.title}
        </>
      }
      destaque={pendentes > 0}
      meta={
        membros.data ? (
          <span>
            <span className="dado">{ativos}</span>{' '}
            {ativos === 1 ? 'membro ativo' : 'membros ativos'}
          </span>
        ) : null
      }
      status={
        pendentes > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-texto-meta text-tinta">
            <CountBadge valor={pendentes} />{' '}
            {pendentes === 1 ? 'pedido de entrada' : 'pedidos de entrada'}
          </span>
        ) : p.active ? null : (
          <StatusTag situacao="neutro" rotulo="Desativado" icone="Prohibit" />
        )
      }
    />
  );
}

/** Projetos e membros do laboratório em foco. */
export function LabProjectsPage() {
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const projetos = useLabProjects(labId);
  return (
    <Pagina
      titulo="Projetos e membros"
      contexto={lab.data?.name}
      trilha={[{ rotulo: 'Laboratório', para: `/lab/${labId}` }, { rotulo: 'Projetos e membros' }]}
      acoes={
        <LinkButton variante="secundario" sobreFaixa to={`/lab/${labId}`}>
          Adicionar projeto
        </LinkButton>
      }
    >
      {projetos.isLoading ? (
        <Carregando rotulo="Carregando projetos…" />
      ) : projetos.error ? (
        <ErrorState
          titulo="Não foi possível carregar os projetos."
          erro={projetos.error}
          onRetry={() => void projetos.refetch()}
        />
      ) : (projetos.data ?? []).length === 0 ? (
        <EmptyState
          titulo="Este laboratório ainda não tem projetos."
          descricao="Crie o primeiro projeto guarda-chuva para gerar convites e receber planos."
          acao={<LinkButton to={`/lab/${labId}`}>Adicionar projeto</LinkButton>}
        />
      ) : (
        <ResourceList rotulo="Projetos do laboratório">
          {(projetos.data ?? []).map((p) => (
            <LinhaDeProjeto key={p.id} labId={labId} p={p} />
          ))}
        </ResourceList>
      )}
    </Pagina>
  );
}
