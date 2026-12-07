import { useState } from 'react';
import {
  Button,
  Carregando,
  Dialog,
  EmptyState,
  ErrorState,
  Pagina,
  ResourceList,
  ResourceRow,
  StatusTag,
} from '../../components';
import { Plus } from '../../components/icones';
import { formatarData } from '../../lib/formatos';
import { useAuth } from '../auth/AuthContext';
import { NewPlanForm } from '../home/NewPlanForm';
import { useMyMemberships } from '../lab/labApi';
import { ehEncarregadoDoPlano, rotuloEquipe, useVisiblePlans } from './planApi';

/** Meus planos: os planos de trabalho da pessoa, em todos os laboratórios. */
export function MeusPlanosPage() {
  const { user } = useAuth();
  const planos = useVisiblePlans();
  const vinculos = useMyMemberships();
  const [novo, setNovo] = useState(false);

  const meus = (planos.data ?? []).filter((p) => ehEncarregadoDoPlano(p.meta, user?.id));
  const projetos = (vinculos.data ?? [])
    .filter((v) => v.role === 'RESEARCHER' && v.status === 'ACTIVE')
    .map((v) => ({ id: v.project_id, label: `${v.project_code} · ${v.project_title}` }));

  return (
    <Pagina
      titulo="Meus planos"
      contexto="Planos de trabalho em todos os seus projetos."
      acoes={
        projetos.length > 0 ? (
          <Button
            variante="secundario"
            sobreFaixa
            icone={<Plus size={16} />}
            onClick={() => setNovo(true)}
          >
            Novo plano
          </Button>
        ) : null
      }
    >
      {planos.isLoading ? (
        <Carregando rotulo="Carregando seus planos…" />
      ) : planos.error ? (
        <ErrorState
          titulo="Não foi possível carregar seus planos."
          erro={planos.error}
          onRetry={() => void planos.refetch()}
        />
      ) : meus.length === 0 ? (
        <EmptyState
          titulo="Você ainda não tem planos de trabalho."
          descricao={
            projetos.length > 0
              ? 'Crie o plano do seu projeto para começar os relatórios semanais.'
              : 'Entre num projeto pelo convite da coordenação para criar o seu plano.'
          }
          acao={
            projetos.length > 0 ? (
              <Button icone={<Plus size={16} />} onClick={() => setNovo(true)}>
                Novo plano
              </Button>
            ) : null
          }
        />
      ) : (
        <ResourceList rotulo="Seus planos de trabalho">
          {meus.map((p) => {
            const editavel = p.meta.status === 'DRAFT' || p.meta.status === 'NEEDS_REVISION';
            return (
              <ResourceRow
                key={p.meta.id}
                para={editavel ? `/planos/${p.meta.id}/editar` : `/planos/${p.meta.id}`}
                titulo={p.draft.title.trim() || 'Plano sem título'}
                contexto={
                  <>
                    <span className="dado" translate="no">
                      {p.meta.project?.code}
                    </span>
                    {' · '}
                    {p.meta.project?.lab?.name}
                    {(p.meta.co_members?.length ?? 0) > 0 ? ` · ${rotuloEquipe(p.meta)}` : ''}
                  </>
                }
                meta={
                  p.draft.start_date ? (
                    <span className="dado">
                      {formatarData(p.draft.start_date)} a {formatarData(p.draft.end_date)}
                    </span>
                  ) : null
                }
                status={<StatusTag plano={p.meta.status} />}
              />
            );
          })}
        </ResourceList>
      )}

      <Dialog aberto={novo} onFechar={() => setNovo(false)} titulo="Novo plano de trabalho">
        <NewPlanForm projetos={projetos} planosAnteriores={meus} />
      </Dialog>
    </Pagina>
  );
}
