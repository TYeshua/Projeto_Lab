import { useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  Aviso,
  Carregando,
  EmptyState,
  ErrorState,
  FilterBar,
  Pagina,
  Pagination,
  ResourceList,
} from '../../components';
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import { formatarNumero } from '../../lib/formatos';
import type { AcademicLevel } from '../../types/domain';
import { LinhaDaFila } from './LinhaDaFila';
import { useVisiblePlans } from '../plans/planApi';
import { useReviewQueuePage } from './reportApi';
import { Ajuda } from '../ajuda/Ajuda';

const PAGE_SIZE = 50;

/** Fila de revisão: a linha inteira abre a revisão; o mais antigo é a vez de quem revisa. */
export function ReviewQueuePage() {
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const planos = useVisiblePlans();

  // Filtros e página na URL: abrir uma revisão e voltar mantém a fila como estava.
  const [busca, setBusca] = useSearchParams();
  const projectId = busca.get('projeto') ?? '';
  const level = (busca.get('nivel') ?? '') as AcademicLevel | '';
  const onlyLate = busca.get('atrasados') === '1';
  const onlyResubmitted = busca.get('reenviados') === '1';
  const search = busca.get('q') ?? '';
  const page = Math.max(0, (Number(busca.get('pagina')) || 1) - 1);

  /** Troca um filtro e volta para a primeira página, numa única atualização da URL. */
  const filtro =
    <T extends string | boolean>(chave: string) =>
    (valor: T) => {
      const p = new URLSearchParams(busca);
      if (valor === '' || valor === false) p.delete(chave);
      else p.set(chave, valor === true ? '1' : String(valor));
      p.delete('pagina');
      setBusca(p, { replace: true });
    };
  const setPage = (n: number) => {
    const p = new URLSearchParams(busca);
    if (n > 0) p.set('pagina', String(n + 1));
    else p.delete('pagina');
    setBusca(p, { replace: true });
  };

  const projetosDisponiveis = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const p of planos.data ?? []) {
      const proj = p.meta.project;
      if (proj) mapa.set(proj.id, `${proj.code} · ${proj.title}`);
    }
    return [...mapa.entries()]
      .map(([valor, rotulo]) => ({ valor, rotulo }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  }, [planos.data]);

  const fila = useReviewQueuePage({
    projectId: projectId || null,
    level: level || null,
    onlyLate,
    onlyResubmitted,
    search,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });

  const total = fila.data?.total ?? 0;
  const itens = fila.data?.items ?? [];
  const temFiltros = Boolean(projectId || level || onlyLate || onlyResubmitted || search.trim());

  return (
    <Pagina
      titulo="Fila de revisão"
      aoLado={<Ajuda chave="fila-de-revisao" nome="Fila de revisão" sobreFaixa />}
      contexto={
        fila.data ? (
          <>
            <span className="dado text-sobre-petroleo">{formatarNumero(total)}</span>{' '}
            {total === 1 ? 'relatório aguardando' : 'relatórios aguardando'} · mais antigos primeiro
          </>
        ) : (
          'Relatórios aguardando sua validação'
        )
      }
    >
      {aviso ? (
        <div className="mb-6">
          <Aviso tom="sucesso">{aviso}</Aviso>
        </div>
      ) : null}

      <div className="mb-6">
        <FilterBar
          busca={{
            id: 'fila-busca',
            rotulo: 'Buscar pesquisador(a)',
            placeholder: 'Nome…',
            valor: search,
            onChange: filtro<string>('q'),
          }}
          filtros={[
            {
              id: 'fila-projeto',
              rotulo: 'Projeto',
              todos: 'Todos os projetos',
              valor: projectId,
              opcoes: projetosDisponiveis,
              onChange: filtro<string>('projeto'),
            },
            {
              id: 'fila-nivel',
              rotulo: 'Nível',
              todos: 'Todos os níveis',
              valor: level,
              opcoes: ACADEMIC_LEVELS.map((l) => ({ valor: l, rotulo: ACADEMIC_LEVEL_LABEL[l] })),
              onChange: filtro<string>('nivel'),
            },
          ]}
          alternancias={[
            {
              id: 'fila-atrasados',
              rotulo: 'Só atrasados',
              ligado: onlyLate,
              onChange: filtro<boolean>('atrasados'),
            },
            {
              id: 'fila-reenviados',
              rotulo: 'Só reenviados',
              ligado: onlyResubmitted,
              onChange: filtro<boolean>('reenviados'),
            },
          ]}
        />
      </div>

      {fila.isLoading ? (
        <Carregando rotulo="Carregando a fila…" linhas={6} />
      ) : fila.error ? (
        <ErrorState
          titulo="Não foi possível carregar a fila."
          erro={fila.error}
          onRetry={() => void fila.refetch()}
        />
      ) : itens.length === 0 ? (
        <EmptyState
          titulo="Fila vazia"
          descricao={
            temFiltros
              ? 'Nenhum relatório pendente corresponde aos filtros. Limpe os filtros para ver a fila inteira.'
              : 'Não há relatórios aguardando revisão agora. Quando alguém enviar, ele aparece aqui.'
          }
        />
      ) : (
        <>
          <ResourceList rotulo="Relatórios aguardando revisão">
            {itens.map((item, i) => (
              <LinhaDaFila key={item.id} item={item} destaque={page === 0 && i === 0} />
            ))}
          </ResourceList>
          <Pagination
            total={total}
            limite={PAGE_SIZE}
            deslocamento={page * PAGE_SIZE}
            onMudar={(d) => setPage(Math.floor(d / PAGE_SIZE))}
            rotulo="Páginas da fila"
          />
        </>
      )}
    </Pagina>
  );
}
