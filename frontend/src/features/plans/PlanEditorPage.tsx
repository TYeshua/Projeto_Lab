import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Loading, PlanStatusBadge } from '../../components/ui';
import { useAuth } from '../auth/AuthContext';
import { CommentsList } from './CommentsList';
import { backupKey, clearBackup, readBackup } from './localBackup';
import {
  savePlanDiff,
  savePlanEditorLastTab,
  submitPlan,
  useComments,
  usePlan,
  useResolveComment,
  type LoadedPlan,
} from './planApi';
import { computePlanDiff } from './planDiff';
import {
  TabCronograma,
  TabDadosInstitucionais,
  TabEscopo,
  TabFundamentacao,
  TabMetodologia,
  TabReferencias,
} from './PlanTabs';
import { TABS, type PlanDraft, type ValidationItem } from './planTypes';
import { useAutosave, type SaveStatus } from './useAutosave';
import { useEngineValidation } from './useEngineValidation';
import { ValidationPanel } from './ValidationPanel';

const TAB_COMPONENTS = {
  1: TabDadosInstitucionais,
  2: TabFundamentacao,
  3: TabEscopo,
  4: TabMetodologia,
  5: TabCronograma,
  6: TabReferencias,
} as const;

export function PlanEditorPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const plano = usePlan(id);
  const [enviado, setEnviado] = useState(false);

  if (plano.isLoading) return <Loading label="Abrindo o plano…" />;
  if (plano.error || !plano.data) {
    return (
      <main className="p-6">
        <Alert tone="error">{plano.error?.message ?? 'Plano não encontrado.'}</Alert>
      </main>
    );
  }
  const { meta } = plano.data;
  const editavel =
    meta.researcher_id === user?.id &&
    (meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION');
  if (!editavel && !enviado) return <Navigate to={`/planos/${id}`} replace />;

  return <Editor key={meta.id} loaded={plano.data} onEnviado={() => setEnviado(true)} />;
}

function Editor({ loaded, onEnviado }: { loaded: LoadedPlan; onEnviado: () => void }) {
  const { meta } = loaded;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const chave = backupKey(meta.id);
  const [draft, setDraft] = useState<PlanDraft>(loaded.draft);
  const salvo = useRef<PlanDraft>(loaded.draft);
  const [aba, setAba] = useState(1);
  const mudarAba = useCallback(
    (proximaAba: number) => {
      setAba(proximaAba);
      void savePlanEditorLastTab(meta.id, proximaAba).catch(() => undefined);
    },
    [meta.id],
  );
  const [envio, setEnvio] = useState<{ erros: ValidationItem[]; mensagem?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [backupLocal, setBackupLocal] = useState(() => {
    const b = readBackup<PlanDraft>(chave);
    return b && !b.synced && b.updatedAt > Date.parse(meta.updated_at) ? b : null;
  });

  const save = useCallback(
    async (valor: PlanDraft) => {
      const diff = computePlanDiff(salvo.current, valor);
      await savePlanDiff(meta.id, diff);
      salvo.current = valor;
      // Marca as listas como desatualizadas sem buscar de novo agora (evita uma requisição por gravação).
      void qc.invalidateQueries({ queryKey: ['plano', meta.id], refetchType: 'none' });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'], refetchType: 'none' });
    },
    [meta.id, qc],
  );
  const autosave = useAutosave({ value: draft, save, backupKey: chave });
  const { estado } = useEngineValidation(draft);
  const comentarios = useComments(meta.id);
  const resolver = useResolveComment(meta.id);
  const pendentesPorAba = useMemo(() => {
    const mapa = new Map<number, number>();
    for (const c of comentarios.data ?? [])
      if (!c.resolved) mapa.set(c.tab, (mapa.get(c.tab) ?? 0) + 1);
    return mapa;
  }, [comentarios.data]);
  const errosPorAba = useMemo(() => {
    const mapa = new Map<number, number>();
    const erros = envio?.erros ?? (estado.kind === 'pronto' ? estado.result.erros : []);
    for (const e of erros) mapa.set(e.aba, (mapa.get(e.aba) ?? 0) + 1);
    return mapa;
  }, [estado, envio]);

  const irPara = (item: ValidationItem) => {
    mudarAba(item.aba);
    requestAnimationFrame(() => document.getElementById(`campo-${item.campo}`)?.focus());
  };

  const enviar = async () => {
    setEnviando(true);
    setEnvio(null);
    try {
      await autosave.flush();
      const res = await submitPlan(meta.id);
      if (!res.ok) {
        setEnvio({ erros: res.erros });
        const primeiro = res.erros[0];
        if (primeiro) irPara(primeiro);
        return;
      }
      clearBackup(chave);
      onEnviado();
      navigate(`/planos/${meta.id}`, {
        replace: true,
        state: { aviso: 'Plano enviado para homologação.' },
      });
      void qc.invalidateQueries({ queryKey: ['plano', meta.id] });
      void qc.invalidateQueries({ queryKey: ['planos-visiveis'] });
    } catch (e) {
      setEnvio({ erros: [], mensagem: e instanceof Error ? e.message : String(e) });
    } finally {
      setEnviando(false);
    }
  };

  const TabAtual = TAB_COMPONENTS[aba as keyof typeof TAB_COMPONENTS];
  const comentariosDaAba = (comentarios.data ?? []).filter((c) => c.tab === aba);
  const projectLabel = meta.project ? `${meta.project.code} · ${meta.project.title}` : '';

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-texto-pequeno text-tinta-suave">{projectLabel}</p>
          <h1 className="text-titulo-secao font-bold break-words">
            {draft.title.trim() || 'Plano sem título'}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <PlanStatusBadge status={meta.status} />
            <SaveIndicator
              status={autosave.status}
              lastSavedAt={autosave.lastSavedAt}
              error={autosave.error}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              void autosave
                .flush()
                .then(() => qc.invalidateQueries({ queryKey: ['plano', meta.id] }))
                .then(() => navigate(`/planos/${meta.id}`));
            }}
          >
            Pré-visualizar
          </Button>
          <Button onClick={() => void enviar()} disabled={enviando}>
            {enviando ? 'Enviando…' : 'Enviar para homologação'}
          </Button>
        </div>
      </div>

      {backupLocal ? (
        <div className="mb-4">
          <Alert tone="warning">
            <p>
              Este aparelho tem alterações mais recentes que ainda não foram salvas no servidor.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setDraft(backupLocal.data);
                  setBackupLocal(null);
                }}
              >
                Restaurar rascunho deste aparelho
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  clearBackup(chave);
                  setBackupLocal(null);
                }}
              >
                Descartar
              </Button>
            </div>
          </Alert>
        </div>
      ) : null}

      {envio && (envio.erros.length > 0 || envio.mensagem) ? (
        <div className="mb-4">
          <Alert tone="error">
            {envio.mensagem ??
              `O plano ainda não pode ser enviado: ${envio.erros.length} pendência(s). Veja a lista ao lado.`}
          </Alert>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <nav aria-label="Abas do plano" className="relative mb-4 overflow-x-auto">
            <div role="tablist" className="flex min-w-max gap-1 border-b border-linha">
              {TABS.map((t) => {
                const nErros = errosPorAba.get(t.n) ?? 0;
                const nComent = pendentesPorAba.get(t.n) ?? 0;
                return (
                  <button
                    key={t.n}
                    type="button"
                    role="tab"
                    id={`aba-${t.n}`}
                    aria-selected={aba === t.n}
                    aria-controls="painel-aba"
                    onClick={() => mudarAba(t.n)}
                    className={`relative min-h-11 rounded-t-controle px-3 text-texto-pequeno font-semibold whitespace-nowrap ${
                      aba === t.n
                        ? 'border-b-2 border-petroleo text-petroleo-link'
                        : 'text-tinta-suave hover:text-tinta'
                    }`}
                  >
                    {t.n}. {t.titulo}
                    {nErros > 0 ? (
                      <span className="ml-1.5 rounded-pilula bg-atrasado-tint px-1.5 text-texto-meta text-atrasado-texto">
                        <span className="sr-only">, pendências: </span>
                        {nErros}
                      </span>
                    ) : null}
                    {nComent > 0 ? (
                      <span className="ml-1.5 rounded-pilula bg-ajuste-solido px-1.5 text-texto-meta text-ajuste-texto">
                        <span className="sr-only">, comentários: </span>
                        {nComent}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </nav>
          <div
            id="painel-aba"
            role="tabpanel"
            aria-labelledby={`aba-${aba}`}
            className="rounded-painel border border-linha bg-gelo-superficie p-5 sm:p-6"
          >
            {comentariosDaAba.length > 0 ? (
              <div className="mb-5">
                <h2 className="mb-2 text-texto-pequeno font-bold">
                  Comentários do revisor nesta aba
                </h2>
                <CommentsList
                  comentarios={comentariosDaAba}
                  podeResolver
                  onResolver={(cid, resolved) => resolver.mutate({ id: cid, resolved })}
                />
              </div>
            ) : null}
            <TabAtual draft={draft} onChange={setDraft} projectLabel={projectLabel} />
            <div className="mt-6 flex justify-between border-t border-linha pt-4">
              <Button variant="secondary" disabled={aba === 1} onClick={() => mudarAba(aba - 1)}>
                ← Aba anterior
              </Button>
              <Button
                variant="secondary"
                disabled={aba === TABS.length}
                onClick={() => mudarAba(aba + 1)}
              >
                Próxima aba →
              </Button>
            </div>
          </div>
        </div>
        <div className="lg:sticky lg:top-4 lg:self-start">
          <ValidationPanel estado={estado} onIr={irPara} />
        </div>
      </div>
    </main>
  );
}

function SaveIndicator({
  status,
  lastSavedAt,
  error,
}: {
  status: SaveStatus;
  lastSavedAt: number | null;
  error: string | null;
}) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  let texto = '';
  if (status === 'pending' || status === 'saving') texto = 'Salvando…';
  else if (status === 'saved' && lastSavedAt) {
    const s = Math.max(0, Math.round((agora - lastSavedAt) / 1000));
    texto = s < 60 ? `Salvo há ${s} s` : `Salvo há ${Math.round(s / 60)} min`;
  } else if (status === 'offline') texto = 'Sem conexão: salvo neste aparelho';
  else if (status === 'error') texto = `Erro ao salvar: ${error ?? ''}`;
  return (
    <span
      role="status"
      aria-live="polite"
      className={`text-texto-pequeno ${status === 'error' || status === 'offline' ? 'font-semibold text-atrasado-texto' : 'text-tinta-suave'}`}
    >
      {texto}
    </span>
  );
}
