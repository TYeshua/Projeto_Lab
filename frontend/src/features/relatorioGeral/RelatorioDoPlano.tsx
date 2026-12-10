import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarraProgresso, StatusTag } from '../../components';
import {
  ROTULO_AGENCIA,
  ROTULO_MODALIDADE,
  ROTULO_SITUACAO_BOLSA,
  formatarReais,
} from '../../lib/bolsas';
import {
  dataIsoNoFuso,
  formatarHora,
  formatarNumero,
  formatarPercentual,
} from '../../lib/formatos';
import {
  dataCurta,
  emOrdemDeArvore,
  formatarPontos,
  resumirAtividades,
  type AtividadeDoRelatorio,
  type DadosDoRelatorioGeral,
  type RelatorioValidado,
} from '../../lib/relatorioGeral';
import type { SemaphoreState } from '../../types/engine';
import { ROTULO_NIVEL } from '../plans/hierarquia';
import { createSignedEvidenceUrl } from '../reports/reportApi';
import { REVIEW_ACTION_LABEL } from '../reports/reportUtils';
import { useStatusDoMotor } from './relatorioGeralApi';

const NIVEL_ACADEMICO: Record<string, string> = {
  IC: 'Iniciação científica',
  MESTRADO: 'Mestrado',
  DOUTORADO: 'Doutorado',
  POSDOC: 'Pós-doutorado',
};
const FREQUENCIA: Record<string, string> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quinzenal',
  MONTHLY: 'Mensal',
};
const SITUACAO_DO_PLANO: Record<string, string> = {
  APPROVED: 'Homologado',
  SUSPENDED: 'Suspenso',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
  SUBMITTED: 'Em análise',
  NEEDS_REVISION: 'Em ajuste',
  DRAFT: 'Rascunho',
};
const SEMAFORO: Record<
  SemaphoreState,
  { rotulo: string; situacao: 'validado' | 'ajuste' | 'atrasado' }
> = {
  NO_PRAZO: { rotulo: 'No prazo', situacao: 'validado' },
  ATENCAO: { rotulo: 'Atenção', situacao: 'ajuste' },
  CRITICO: { rotulo: 'Crítico', situacao: 'atrasado' },
};

/** Documento impresso: data completa com ano e hora no fuso do laboratório. */
function dataHora(instante: string, fuso: string): string {
  return `${dataCurta(dataIsoNoFuso(instante, fuso))} ${formatarHora(instante, fuso)}`;
}

function periodoDa(a: AtividadeDoRelatorio): string {
  return a.start_date && a.end_date
    ? `${dataCurta(a.start_date)}–${dataCurta(a.end_date)}`
    : `M${a.start_month}–M${a.end_month}`;
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="break-inside-avoid">
      <dt className="text-texto-meta text-tinta-suave">{rotulo}</dt>
      <dd className="text-texto-pequeno text-tinta">{children}</dd>
    </div>
  );
}

function Numero({
  rotulo,
  valor,
  detalhe,
}: {
  rotulo: string;
  valor: string;
  detalhe?: ReactNode;
}) {
  return (
    <div className="break-inside-avoid rounded-painel border border-linha bg-gelo-superficie p-3">
      <p className="text-texto-meta text-tinta-suave">{rotulo}</p>
      <p className="dado text-titulo-secao text-tinta">{valor}</p>
      {detalhe ? <p className="text-texto-meta text-tinta-suave">{detalhe}</p> : null}
    </div>
  );
}

function TituloDaParte({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-6 mb-2 border-b border-linha pb-1 text-texto font-semibold text-tinta break-after-avoid">
      {children}
    </h3>
  );
}

/** Planejado × realizado pelo motor. Enquanto o motor carrega, a folha diz isso. */
function PlanejadoRealizado({ dados }: { dados: DadosDoRelatorioGeral }) {
  const motor = useStatusDoMotor(dados);
  if (motor.isPending && motor.fetchStatus === 'idle') {
    return (
      <p className="text-texto-pequeno text-tinta-suave">
        Sem cronograma com vigência definida: não há planejado para comparar.
      </p>
    );
  }
  if (motor.isPending) {
    return (
      <p className="text-texto-pequeno text-tinta-suave" role="status">
        Calculando planejado e realizado…
      </p>
    );
  }
  if (motor.error || !motor.data) {
    return (
      <p className="text-texto-pequeno text-tinta-suave">
        Não foi possível calcular planejado e realizado agora. Os demais dados do relatório estão
        completos.
      </p>
    );
  }
  const r = motor.data;
  const sem = SEMAFORO[r.semaforo];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 print:grid-cols-4">
      <Numero rotulo="Planejado até a data" valor={formatarPercentual(r.planejado, 1)} />
      <Numero rotulo="Realizado validado" valor={formatarPercentual(r.realizado, 1)} />
      <Numero rotulo="Desvio" valor={formatarPontos(r.gap)} />
      <div className="break-inside-avoid rounded-painel border border-linha bg-gelo-superficie p-3">
        <p className="text-texto-meta text-tinta-suave">Situação</p>
        <p className="mt-1">
          <StatusTag situacao={sem.situacao} rotulo={sem.rotulo} />
        </p>
        <p className="text-texto-meta text-tinta-suave">
          mês <span className="dado">{r.mes}</span> da vigência
        </p>
      </div>
    </div>
  );
}

function FolhaDeResumo({
  dados,
  principal,
  marca,
}: {
  dados: DadosDoRelatorioGeral;
  principal: boolean;
  marca?: ReactNode;
}) {
  const Titulo = principal ? 'h1' : 'h2';
  const { plano, contagem, bolsa } = dados;
  const resumo = resumirAtividades(dados);
  const arvore = emOrdemDeArvore(dados.atividades);
  return (
    <section aria-labelledby={`resumo-${plano.id}`} className="break-after-page">
      {marca}
      <p className="text-texto-meta font-semibold tracking-wide text-tinta-suave uppercase">
        Relatório geral do plano de trabalho
      </p>
      <Titulo id={`resumo-${plano.id}`} className="mt-1 font-serif text-titulo-pagina text-tinta">
        {plano.title.trim() || 'Plano sem título'}
      </Titulo>
      <p className="mt-1 text-texto text-tinta">
        {plano.pesquisador.full_name}
        {plano.pesquisador.academic_level
          ? ` · ${NIVEL_ACADEMICO[plano.pesquisador.academic_level] ?? plano.pesquisador.academic_level}`
          : ''}
      </p>
      <p className="text-texto-pequeno text-tinta-suave">
        <span className="dado" translate="no">
          {plano.projeto.code}
        </span>{' '}
        {plano.projeto.title} · {plano.projeto.lab}
      </p>

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-3 print:grid-cols-3">
        <Campo rotulo="Período do relatório">
          <span className="dado">
            {dataCurta(plano.start_date)} a {dataCurta(dados.ate)}
          </span>
        </Campo>
        <Campo rotulo="Vigência do plano">
          <span className="dado">
            {dataCurta(plano.start_date)} a {dataCurta(plano.end_date)}
          </span>
        </Campo>
        <Campo rotulo="Situação do plano">
          {SITUACAO_DO_PLANO[plano.status] ?? plano.status}
          {plano.versao_atual ? (
            <>
              {' '}
              · versão <span className="dado">{plano.versao_atual}</span>
            </>
          ) : null}
        </Campo>
        <Campo rotulo="Orientação">
          {dados.orientadores.length > 0
            ? dados.orientadores.join(', ')
            : 'Sem orientação designada'}
        </Campo>
        <Campo rotulo="Modalidade">
          {plano.grant_modality ? ROTULO_MODALIDADE[plano.grant_modality] : 'Não informada'}
        </Campo>
        <Campo rotulo="Frequência dos relatórios">
          {plano.report_frequency
            ? (FREQUENCIA[plano.report_frequency] ?? plano.report_frequency)
            : '—'}
        </Campo>
        {bolsa ? (
          <Campo rotulo="Bolsa">
            {ROTULO_AGENCIA[bolsa.agency]}
            {bolsa.agency_detail ? ` (${bolsa.agency_detail})` : ''} ·{' '}
            {ROTULO_MODALIDADE[bolsa.modality]} ·{' '}
            <span className="dado">
              {dataCurta(bolsa.start_date)} a {dataCurta(bolsa.end_date)}
            </span>{' '}
            · {ROTULO_SITUACAO_BOLSA[bolsa.status]}
            {bolsa.monthly_amount_cents !== null ? (
              <>
                {' '}
                · <span className="dado">{formatarReais(bolsa.monthly_amount_cents)}</span> por mês
              </>
            ) : null}
          </Campo>
        ) : null}
      </dl>

      {plano.general_objective ? (
        <>
          <TituloDaParte>Objetivo geral</TituloDaParte>
          <p className="text-texto-pequeno whitespace-pre-line text-tinta">
            {plano.general_objective}
          </p>
        </>
      ) : null}

      <TituloDaParte>Planejado × realizado</TituloDaParte>
      <PlanejadoRealizado dados={dados} />

      <TituloDaParte>Relatórios até {dataCurta(dados.ate)}</TituloDaParte>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 print:grid-cols-4">
        <Numero
          rotulo="Validados"
          valor={formatarNumero(contagem.validados)}
          detalhe={`de ${formatarNumero(contagem.prazos_vencidos)} prazos vencidos`}
        />
        <Numero rotulo="Aguardando validação" valor={formatarNumero(contagem.pendentes)} />
        <Numero rotulo="Com ajuste pedido" valor={formatarNumero(contagem.em_ajuste)} />
        <Numero rotulo="Sem envio" valor={formatarNumero(contagem.sem_envio)} />
      </div>
      <p className="mt-2 text-texto-meta text-tinta-suave">
        Só relatórios validados entram no progresso e na linha do tempo. Os aguardando validação e
        com ajuste pedido aparecem apenas na contagem.
      </p>

      <TituloDaParte>Atividades</TituloDaParte>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 print:grid-cols-3">
        <Numero
          rotulo="Concluídas"
          valor={`${formatarNumero(resumo.concluidas)} de ${formatarNumero(resumo.total)}`}
        />
        <Numero rotulo="Atrasadas" valor={formatarNumero(resumo.atrasadas.length)} />
        <Numero
          rotulo="Marcos cumpridos"
          valor={`${formatarNumero(resumo.marcosCumpridos.length)} de ${formatarNumero(resumo.marcos)}`}
        />
      </div>
      {resumo.atrasadas.length > 0 ? (
        <p className="mt-2 text-texto-pequeno text-tinta">
          <span className="font-medium">Atrasadas:</span>{' '}
          {resumo.atrasadas
            .map((a) => `${a.title} (${formatarPercentual(a.progresso_validado)})`)
            .join('; ')}
        </p>
      ) : null}
      {resumo.marcosCumpridos.length > 0 ? (
        <p className="mt-1 text-texto-pequeno text-tinta">
          <span className="font-medium">Marcos cumpridos:</span>{' '}
          {resumo.marcosCumpridos.map((a) => a.title).join('; ')}
        </p>
      ) : null}

      {arvore.length > 0 ? (
        <table className="mt-4 w-full border-collapse text-texto-pequeno">
          <caption className="sr-only">Cronograma com o progresso validado até a data</caption>
          <thead>
            <tr className="border-b border-linha-forte text-left text-texto-meta text-tinta-suave">
              <th scope="col" className="py-1 pr-2 font-medium">
                Atividade
              </th>
              <th
                scope="col"
                className="hidden py-1 pr-2 font-medium whitespace-nowrap md:table-cell print:table-cell"
              >
                Período
              </th>
              <th scope="col" className="w-24 py-1 font-medium md:w-32">
                Validado
              </th>
            </tr>
          </thead>
          <tbody>
            {arvore.map(({ atividade: a, profundidade }) => (
              <tr key={a.id} className="break-inside-avoid border-b border-linha align-top">
                <td
                  className="py-1 pr-2 text-tinta"
                  style={{ paddingLeft: `${profundidade * 1}rem` }}
                >
                  {a.is_milestone ? <span aria-hidden="true">◆ </span> : null}
                  {a.title}
                  <span className="sr-only">
                    {' '}
                    ({ROTULO_NIVEL[a.level]}
                    {a.is_milestone ? ', marco' : ''})
                  </span>
                  {/* No celular o período vem abaixo do título: a tabela cabe em 320 px. */}
                  <span className="dado block text-texto-meta text-tinta-suave md:hidden print:hidden">
                    {periodoDa(a)}
                  </span>
                </td>
                <td className="dado hidden py-1 pr-2 whitespace-nowrap text-tinta-suave md:table-cell print:table-cell">
                  {periodoDa(a)}
                </td>
                <td className="py-1">
                  <BarraProgresso
                    valor={a.progresso_validado}
                    label={`Progresso validado de ${a.title}`}
                    mostrarValor
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

function ImagemDaEvidencia({ caminho, legenda }: { caminho: string; legenda: string | null }) {
  const url = useQuery({
    queryKey: ['evidencia-url', caminho],
    staleTime: 50 * 60 * 1000,
    queryFn: () => createSignedEvidenceUrl(caminho),
  });
  return (
    <figure className="break-inside-avoid">
      {url.data ? (
        <img
          src={url.data}
          alt={legenda ?? 'Imagem de evidência do relatório'}
          className="max-h-72 w-auto max-w-full rounded-controle border border-linha"
        />
      ) : (
        <p className="text-texto-meta text-tinta-suave">
          {url.error ? 'Não foi possível carregar esta imagem.' : 'Carregando imagem…'}
        </p>
      )}
      {legenda ? (
        <figcaption className="mt-1 text-texto-meta text-tinta-suave">{legenda}</figcaption>
      ) : null}
    </figure>
  );
}

function TrechoDoRelato({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto?.trim()) return null;
  return (
    <div className="mt-2">
      <p className="text-texto-meta font-medium text-tinta-suave">{titulo}</p>
      <p className="text-texto-pequeno whitespace-pre-line text-tinta">{texto}</p>
    </div>
  );
}

function EntradaDaLinhaDoTempo({ r, fuso }: { r: RelatorioValidado; fuso: string }) {
  const imagens = r.evidencias.filter((e) => e.type === 'IMAGE' && e.storage_path);
  const links = r.evidencias.filter((e) => e.type === 'EXTERNAL_LINK' && e.url);
  return (
    <li className="border-l-2 border-petroleo pb-6 pl-4">
      <article
        aria-label={`Relatório de ${dataCurta(r.period_start)} a ${dataCurta(r.period_end)}`}
      >
        <header className="break-after-avoid">
          <h3 className="dado text-texto font-semibold text-tinta">
            {dataCurta(r.period_start)} a {dataCurta(r.period_end)}
          </h3>
          <p className="text-texto-meta text-tinta-suave">
            Enviado em <span className="dado">{dataHora(r.submitted_at, fuso)}</span>
            {r.versao ? (
              <>
                {' '}
                · plano na versão <span className="dado">{r.versao}</span>
              </>
            ) : null}
          </p>
        </header>
        <TrechoDoRelato titulo="O que fez" texto={r.did_text} />
        <TrechoDoRelato titulo="O que travou" texto={r.blocked_text} />
        <TrechoDoRelato titulo="Próximos passos" texto={r.next_text} />
        {r.atividades.length > 0 ? (
          <div className="mt-2">
            <p className="text-texto-meta font-medium text-tinta-suave">Atividades</p>
            <ul className="text-texto-pequeno text-tinta">
              {r.atividades.map((a, i) => (
                <li key={i}>
                  {a.title}
                  {a.fora_do_plano ? ' (fora do plano)' : ''}
                  {a.progresso !== null ? (
                    <>
                      {' '}
                      · <span className="dado">{formatarPercentual(a.progresso)}</span>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {imagens.length > 0 ? (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 print:grid-cols-2">
            {imagens.map((e) => (
              <ImagemDaEvidencia
                key={e.storage_path}
                caminho={e.storage_path!}
                legenda={e.caption}
              />
            ))}
          </div>
        ) : null}
        {links.length > 0 ? (
          <div className="mt-2">
            <p className="text-texto-meta font-medium text-tinta-suave">Links</p>
            <ul className="text-texto-pequeno">
              {links.map((e) => (
                <li key={e.url} className="break-all">
                  {e.caption ? `${e.caption}: ` : ''}
                  <a
                    href={e.url!}
                    className="text-petroleo-link underline"
                    rel="noreferrer noopener"
                    target="_blank"
                  >
                    {e.url}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {r.revisoes.length > 0 ? (
          <div className="mt-3 rounded-controle bg-gelo-2 p-3 break-inside-avoid">
            <p className="text-texto-meta font-medium text-tinta-suave">Revisões</p>
            <ul className="text-texto-pequeno text-tinta">
              {r.revisoes.map((rv, i) => (
                <li key={i} className="mt-1">
                  <span className="font-medium">{REVIEW_ACTION_LABEL[rv.action]}</span> por{' '}
                  {rv.reviewer} em <span className="dado">{dataHora(rv.created_at, fuso)}</span>
                  {rv.comment ? (
                    <span className="block whitespace-pre-line">“{rv.comment}”</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </article>
    </li>
  );
}

/** Relatório geral de um plano: folha de resumo e linha do tempo dos relatórios validados. */
export function RelatorioDoPlano({
  dados,
  principal = false,
  marca,
}: {
  dados: DadosDoRelatorioGeral;
  /** Página do plano: o título do plano é o h1. No relatório do projeto, o h1 é o projeto. */
  principal?: boolean;
  /** Fase 2B (H6): logo e nome do laboratório no topo da primeira folha. */
  marca?: ReactNode;
}) {
  return (
    <div className="relatorio-geral">
      <FolhaDeResumo dados={dados} principal={principal} marca={marca} />
      <section aria-labelledby={`linha-${dados.plano.id}`} className="mt-8 print:mt-0">
        <h2 id={`linha-${dados.plano.id}`} className="mb-4 font-serif text-titulo-secao text-tinta">
          Linha do tempo dos relatórios validados
        </h2>
        {dados.relatorios.length > 0 ? (
          <ol>
            {dados.relatorios.map((r) => (
              <EntradaDaLinhaDoTempo key={r.id} r={r} fuso={dados.fuso} />
            ))}
          </ol>
        ) : (
          <p className="text-texto-pequeno text-tinta-suave">
            Nenhum relatório validado até {dataCurta(dados.ate)}.
          </p>
        )}
      </section>
    </div>
  );
}
