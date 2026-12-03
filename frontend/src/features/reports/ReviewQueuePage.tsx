import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
import { ACADEMIC_LEVELS, ACADEMIC_LEVEL_LABEL } from '../../lib/academicLevel';
import type { AcademicLevel } from '../../types/domain';
import { useVisiblePlans } from '../plans/planApi';
import { useReviewQueuePage } from './reportApi';
import { enviadoComAtraso } from './reportUtils';
import { diasDesde, formatarData } from '../../lib/formatos';

const PAGE_SIZE = 50;

export function ReviewQueuePage() {
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const planos = useVisiblePlans();

  const [projectId, setProjectId] = useState('');
  const [level, setLevel] = useState<AcademicLevel | ''>('');
  const [onlyLate, setOnlyLate] = useState(false);
  const [onlyResubmitted, setOnlyResubmitted] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const projetosDisponiveis = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const p of planos.data ?? []) {
      const proj = p.meta.project;
      if (proj) mapa.set(proj.id, `${proj.code} · ${proj.title}`);
    }
    return [...mapa.entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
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
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const temFiltros = Boolean(projectId || level || onlyLate || onlyResubmitted || search.trim());

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
      {aviso ? (
        <div className="mb-4">
          <Alert tone="success">{aviso}</Alert>
        </div>
      ) : null}

      <PageHeader
        title={`Fila de revisão (${total})`}
        subtitle="Relatórios aguardando sua validação nos planos que você supervisiona (mais antigos primeiro)."
      />

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            id="fila-busca"
            label="Buscar pesquisador(a)"
            placeholder="Digite o nome"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
          <SelectField
            id="fila-projeto"
            label="Projeto"
            value={projectId}
            onChange={(e) => {
              setProjectId(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todos os projetos</option>
            {projetosDisponiveis.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="fila-nivel"
            label="Nível acadêmico"
            value={level}
            onChange={(e) => {
              setLevel(e.target.value as AcademicLevel | '');
              setPage(0);
            }}
          >
            <option value="">Todos os níveis</option>
            {ACADEMIC_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {ACADEMIC_LEVEL_LABEL[lvl]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="flex min-h-11 items-center gap-2 text-texto-pequeno">
            <input
              type="checkbox"
              className="h-4 w-4 accent-petroleo"
              checked={onlyLate}
              onChange={(e) => {
                setOnlyLate(e.target.checked);
                setPage(0);
              }}
            />
            Só atrasados
          </label>
          <label className="flex min-h-11 items-center gap-2 text-texto-pequeno">
            <input
              type="checkbox"
              className="h-4 w-4 accent-petroleo"
              checked={onlyResubmitted}
              onChange={(e) => {
                setOnlyResubmitted(e.target.checked);
                setPage(0);
              }}
            />
            Só reenviados
          </label>
          {temFiltros ? (
            <Button
              variant="ghost"
              onClick={() => {
                setProjectId('');
                setLevel('');
                setOnlyLate(false);
                setOnlyResubmitted(false);
                setSearch('');
                setPage(0);
              }}
            >
              Limpar filtros
            </Button>
          ) : null}
        </div>
      </Card>

      {fila.isLoading ? <Loading /> : null}
      {fila.error ? <Alert tone="error">{fila.error.message}</Alert> : null}

      {!fila.isLoading && !fila.error ? (
        <Card>
          {itens.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-texto-destaque font-bold text-tinta">Fila vazia</p>
              <p className="mt-1 text-texto-pequeno text-tinta-suave">
                {temFiltros
                  ? 'Nenhum relatório pendente corresponde aos filtros selecionados.'
                  : 'Não há relatórios aguardando revisão no momento.'}
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-linha">
                {itens.map((item) => {
                  const dias = diasDesde(item.submitted_at);
                  const atrasado =
                    item.is_late ??
                    enviadoComAtraso(
                      item.submitted_at,
                      item.slot?.due_date,
                      item.plan?.lab_timezone,
                    );
                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/revisoes/${item.id}`}
                            className="text-texto font-bold text-petroleo-link hover:underline"
                          >
                            {item.researcher?.full_name ?? 'Pesquisador(a)'}
                          </Link>
                          <AcademicLevelBadge level={item.researcher?.academic_level} />
                          {item.resubmitted_at ? (
                            <span className="inline-flex items-center rounded-pilula bg-ajuste-tint px-2.5 py-0.5 text-texto-meta font-semibold text-ajuste-texto">
                              Reenviado
                            </span>
                          ) : null}
                          {atrasado ? (
                            <span className="inline-flex items-center rounded-pilula bg-atrasado-solido px-2.5 py-0.5 text-texto-meta font-semibold text-sobre-petroleo">
                              × Atrasado
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-texto-pequeno text-tinta break-words">
                          {item.plan?.project_code ? `${item.plan.project_code} · ` : ''}
                          {item.plan?.title ?? 'Plano de trabalho'}
                        </p>
                        <p className="mt-0.5 text-texto-meta text-tinta-suave">
                          {item.slot
                            ? `Período ${formatarData(item.slot.period_start)} a ${formatarData(item.slot.period_end)} · `
                            : ''}
                          {dias === 0
                            ? 'Enviado hoje'
                            : dias === 1
                              ? 'Há 1 dia'
                              : `Há ${dias} dias`}
                        </p>
                      </div>

                      <LinkButton to={`/revisoes/${item.id}`}>Revisar</LinkButton>
                    </li>
                  );
                })}
              </ul>
              {total > PAGE_SIZE ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4 text-texto-pequeno">
                  <span className="text-tinta-suave">
                    Página {page + 1} de {totalPages} · {total} relatórios
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      disabled={page === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={page + 1 >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Próxima
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </Card>
      ) : null}
    </main>
  );
}
