import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  ErrorState,
  LinkButton,
  Pagina,
  Panel,
  SelectField,
  Sheet,
  StatusTag,
  TextAreaField,
} from '../../components';
import { useClasseDeTela } from '../../components/useClasseDeTela';
import { mensagemParaUsuario } from '../../lib/db';
import { ApprovePanel } from './ApprovePanel';
import { CommentsList } from './CommentsList';
import { useAddComment, useComments, usePlan, useRequestRevision } from './planApi';
import { CAMPOS_POR_ABA, TABS } from './planTypes';
import { PlanView } from './PlanView';
import { usePlanRole } from './usePlanRole';
import { Ajuda } from '../ajuda/Ajuda';

export function PlanReviewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const plano = usePlan(id);
  const papel = usePlanRole(plano.data?.meta);
  const comentarios = useComments(id);
  const adicionar = useAddComment(id);
  const pedirAjustes = useRequestRevision(id);
  const classe = useClasseDeTela();
  const larga = classe === 'expandida';
  const [folha, setFolha] = useState(false);
  const [aba, setAba] = useState(1);
  const [campo, setCampo] = useState('');
  const [texto, setTexto] = useState('');
  const [acao, setAcao] = useState<'nenhuma' | 'ajustes' | 'aprovar'>('nenhuma');
  const [motivo, setMotivo] = useState('');
  const [erroMotivo, setErroMotivo] = useState<string | null>(null);

  if (plano.isLoading || papel.carregando)
    return <Carregando forma="pagina" rotulo="Carregando o plano…" />;
  if (plano.error || !plano.data) {
    return (
      <Pagina titulo="Revisar plano">
        <ErrorState
          titulo="Não foi possível abrir o plano."
          erro={plano.error}
          onRetry={() => void plano.refetch()}
        />
      </Pagina>
    );
  }
  const { meta, draft } = plano.data;
  if (!papel.supervisiona) return <Navigate to={`/planos/${id}`} replace />;

  const projectLabel = meta.project ? `${meta.project.code} · ${meta.project.title}` : '';
  const podeComentar = meta.status === 'SUBMITTED' || meta.status === 'NEEDS_REVISION';
  const podeDecidir = papel.supervisiona && meta.status === 'SUBMITTED';
  const lista = comentarios.data ?? [];

  const painel = (
    <div className="flex flex-col gap-6">
      {podeDecidir ? (
        <section aria-labelledby="decisao-plano" className="flex flex-col gap-3">
          <h2 id="decisao-plano" className="text-titulo-secao font-semibold text-tinta">
            Decisão sobre o plano
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variante={acao === 'aprovar' ? 'principal' : 'secundario'}
              onClick={() => setAcao('aprovar')}
              aria-expanded={acao === 'aprovar'}
            >
              Aprovar
            </Button>
            <Button
              variante={acao === 'ajustes' ? 'principal' : 'secundario'}
              onClick={() => setAcao('ajustes')}
              aria-expanded={acao === 'ajustes'}
            >
              Pedir ajustes
            </Button>
          </div>
          {acao === 'ajustes' ? (
            <form
              className="mt-2 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!motivo.trim()) {
                  setErroMotivo('Escreva o que precisa ser ajustado para enviar.');
                  document.getElementById('motivo-ajustes')?.focus();
                  return;
                }
                setErroMotivo(null);
                pedirAjustes.mutate(motivo, {
                  onSuccess: () =>
                    navigate(`/planos/${id}`, {
                      state: { aviso: 'Ajustes pedidos ao pesquisador.' },
                    }),
                });
              }}
            >
              <TextAreaField
                id="motivo-ajustes"
                label="O que precisa ser ajustado"
                hint="Aparece para o pesquisador junto com os comentários por campo."
                value={motivo}
                error={erroMotivo ?? undefined}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={2000}
              />
              {pedirAjustes.error ? (
                <Aviso tom="erro">
                  {mensagemParaUsuario(
                    pedirAjustes.error,
                    'Não foi possível pedir os ajustes. Tente de novo.',
                  )}
                </Aviso>
              ) : null}
              <Button type="submit" carregando={pedirAjustes.isPending} largo>
                Enviar pedido de ajustes
              </Button>
            </form>
          ) : null}
          {acao === 'aprovar' ? (
            <div className="mt-2">
              <ApprovePanel
                planId={id}
                startDate={draft.start_date}
                endDate={draft.end_date}
                onAprovado={(v) =>
                  navigate(`/planos/${id}`, { state: { aviso: `Plano homologado (versão ${v}).` } })
                }
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {podeComentar ? (
        <section
          aria-labelledby="comentar-campo"
          className={podeDecidir ? 'border-t border-linha pt-5' : ''}
        >
          <h2 id="comentar-campo" className="text-texto font-semibold text-tinta">
            Comentar um campo
          </h2>
          <form
            className="mt-3 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              adicionar.mutate(
                { tab: aba, field: campo || null, body: texto },
                { onSuccess: () => setTexto('') },
              );
            }}
          >
            <SelectField
              id="comentario-aba"
              label="Parte do plano"
              value={aba}
              onChange={(e) => {
                setAba(Number(e.target.value));
                setCampo('');
              }}
            >
              {TABS.map((t) => (
                <option key={t.n} value={t.n}>
                  {t.n}. {t.titulo}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="comentario-campo"
              label="Campo"
              value={campo}
              onChange={(e) => setCampo(e.target.value)}
            >
              <option value="">A parte inteira</option>
              {(CAMPOS_POR_ABA[aba] ?? []).map((c) => (
                <option key={c.campo} value={c.campo}>
                  {c.rotulo}
                </option>
              ))}
            </SelectField>
            <TextAreaField
              id="comentario-texto"
              label="Comentário"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={2000}
            />
            {adicionar.error ? (
              <Aviso tom="erro">
                {mensagemParaUsuario(
                  adicionar.error,
                  'Não foi possível salvar o comentário. Tente de novo.',
                )}
              </Aviso>
            ) : null}
            <Button
              type="submit"
              variante="secundario"
              disabled={!texto.trim()}
              carregando={adicionar.isPending}
            >
              Adicionar comentário
            </Button>
          </form>
        </section>
      ) : (
        <Aviso tom="info">
          Este plano não está em revisão no momento; não é possível comentar.
        </Aviso>
      )}
    </div>
  );

  return (
    <Pagina
      titulo={draft.title.trim() || 'Plano sem título'}
      tituloDaAba="Revisar plano"
      trilha={[
        { rotulo: 'Início', para: '/' },
        { rotulo: 'Plano', para: `/planos/${id}` },
        { rotulo: 'Revisar' },
      ]}
      aoLado={
        <>
          <StatusTag plano={meta.status} />
          <Ajuda chave="homologacao" nome="Homologação" sobreFaixa />
        </>
      }
      contexto={`${meta.researcher?.full_name ?? ''} · ${projectLabel}`}
      acoes={
        <LinkButton variante="secundario" sobreFaixa to={`/planos/${id}`}>
          Ver plano
        </LinkButton>
      }
      rodape={
        larga ? null : classe === 'media' ? (
          // Tablet em pé: só o botão, flutuando no canto inferior direito.
          <div className="barra-de-acao pointer-events-none flex justify-end px-pagina pb-4">
            <Button
              variante={podeDecidir ? 'vez' : 'secundario'}
              onClick={() => setFolha(true)}
              className="pointer-events-auto shadow-flutuante"
            >
              {podeDecidir ? 'Decidir' : 'Comentar'}
            </Button>
          </div>
        ) : (
          <div className="barra-de-acao flex items-center justify-between gap-3 border-t border-linha bg-gelo-superficie px-pagina py-2 baixa:py-1.5 md:py-3">
            <p className="text-texto-meta text-tinta-suave">
              {podeDecidir ? 'Aguardando sua decisão' : 'Comentários do plano'}
            </p>
            <Button variante={podeDecidir ? 'vez' : 'secundario'} onClick={() => setFolha(true)}>
              {podeDecidir ? 'Decidir' : 'Comentar'}
            </Button>
          </div>
        )
      }
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <PlanView
            draft={draft}
            projectLabel={projectLabel}
            extraPorAba={(n) => {
              const daAba = lista.filter((c) => c.tab === n);
              return daAba.length > 0 ? (
                <Panel tom="ajuste" as="div">
                  <CommentsList comentarios={daAba} podeResolver={false} />
                </Panel>
              ) : null;
            }}
          />
        </div>
        {larga ? (
          <aside aria-label="Decisão e comentários" className="lg:sticky lg:top-6 lg:self-start">
            <Panel tom={podeDecidir ? 'vez' : 'superficie'} as="div" className="sm:p-5">
              {painel}
            </Panel>
          </aside>
        ) : null}
      </div>
      {larga ? null : (
        <Sheet
          lateral
          aberto={folha}
          onFechar={() => setFolha(false)}
          titulo="Decisão e comentários"
        >
          {painel}
        </Sheet>
      )}
    </Pagina>
  );
}
