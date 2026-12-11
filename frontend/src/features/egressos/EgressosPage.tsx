import { useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Data,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  FilterBar,
  LevelTag,
  Pagina,
} from '../../components';
import { DownloadSimple, FileText } from '../../components/icones';
import { CURRICULUM_KIND_LABEL } from '../../lib/curriculos';
import { mensagemParaUsuario } from '../../lib/db';
import {
  anosDeSaida,
  egressosParaCsv,
  filtrarEgressos,
  MOTIVOS,
  ROTULO_MOTIVO_SAIDA,
  rotuloDoMotivo,
  type Egresso,
  type FiltrosEgressos,
  type LeftReason,
} from '../../lib/egressos';
import type { AcademicLevel } from '../../types/domain';
import { useLab } from '../lab/labApi';
import { AvatarDaPessoa } from '../profile/AvatarDaPessoa';
import { abrirPdfDoCurriculo, useCurriculos } from '../profile/profileApi';
import { useEgressos, useExportarEgressos } from './egressosApi';
import { Ajuda } from '../ajuda/Ajuda';

const SEM_FILTROS: FiltrosEgressos = { busca: '', ano: '', motivo: '', projeto: '' };

/**
 * Banco de egressos do laboratório (Fase 2A, Bloco F): quem saiu, quando, por quê e o que
 * deixou de trabalho validado. O contato só aparece com a autorização da pessoa.
 */
export function EgressosPage() {
  const { labId = '' } = useParams();
  const lab = useLab(labId);
  const egressos = useEgressos(labId);
  const exportar = useExportarEgressos(labId);
  const [filtros, setFiltros] = useState<FiltrosEgressos>(SEM_FILTROS);
  const [ficha, setFicha] = useState<Egresso | null>(null);

  const lista = useMemo(() => egressos.data ?? [], [egressos.data]);
  const filtrados = useMemo(() => filtrarEgressos(lista, filtros), [lista, filtros]);
  const projetos = useMemo(
    () =>
      [...new Map(lista.map((e) => [e.project_id, e])).values()].sort((a, b) =>
        a.project_code.localeCompare(b.project_code),
      ),
    [lista],
  );
  const fuso = lab.data?.timezone;

  const baixarCsv = () => {
    exportar.mutate(undefined, {
      onSuccess: (linhas) => {
        const url = URL.createObjectURL(
          new Blob([egressosParaCsv(filtrarEgressos(linhas, filtros))], {
            type: 'text/csv;charset=utf-8',
          }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = `egressos-${(lab.data?.name ?? 'laboratorio')
          .normalize('NFD')
          .replace(/[^\w]+/g, '-')
          .toLowerCase()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
    });
  };

  if (egressos.isLoading) return <Carregando forma="pagina" rotulo="Carregando egressos…" />;

  return (
    <Pagina
      titulo="Egressos"
      aoLado={<Ajuda chave="egressos" nome="Egressos" sobreFaixa />}
      trilha={[
        { rotulo: 'Laboratórios', para: '/lab' },
        { rotulo: lab.data?.name ?? 'Laboratório', para: `/lab/${labId}` },
        { rotulo: 'Egressos' },
      ]}
      contexto="Quem saiu dos projetos do laboratório. Visível só para a coordenação e a vice-coordenação."
      acoes={
        lista.length > 0 ? (
          <Button
            variante="secundario"
            sobreFaixa
            icone={<DownloadSimple size={16} />}
            carregando={exportar.isPending}
            onClick={baixarCsv}
          >
            Exportar CSV
          </Button>
        ) : null
      }
    >
      {exportar.error ? (
        <div className="mb-4">
          <Aviso tom="erro">
            {mensagemParaUsuario(exportar.error, 'Não foi possível exportar. Tente de novo.')}
          </Aviso>
        </div>
      ) : null}

      {egressos.error ? (
        <ErrorState
          titulo="Não foi possível carregar os egressos."
          erro={egressos.error}
          onRetry={() => void egressos.refetch()}
        />
      ) : lista.length === 0 ? (
        <EmptyState
          titulo="Ninguém saiu dos projetos ainda."
          descricao="Quando a coordenação registra a saída de alguém, a pessoa aparece aqui com o período, o motivo e o trabalho validado."
        />
      ) : (
        <>
          <FilterBar
            busca={{
              id: 'egressos-busca',
              rotulo: 'Buscar por nome',
              placeholder: 'Nome do egresso',
              valor: filtros.busca,
              onChange: (busca) => setFiltros({ ...filtros, busca }),
            }}
            filtros={[
              {
                id: 'egressos-ano',
                rotulo: 'Ano de saída',
                todos: 'Todos os anos',
                valor: filtros.ano,
                opcoes: anosDeSaida(lista).map((a) => ({ valor: a, rotulo: a })),
                onChange: (ano) => setFiltros({ ...filtros, ano }),
              },
              {
                id: 'egressos-motivo',
                rotulo: 'Motivo',
                todos: 'Todos os motivos',
                valor: filtros.motivo,
                opcoes: MOTIVOS.map((m) => ({ valor: m, rotulo: ROTULO_MOTIVO_SAIDA[m] })),
                onChange: (motivo) => setFiltros({ ...filtros, motivo: motivo as LeftReason | '' }),
              },
              {
                id: 'egressos-projeto',
                rotulo: 'Projeto',
                todos: 'Todos os projetos',
                valor: filtros.projeto,
                opcoes: projetos.map((p) => ({ valor: p.project_id, rotulo: p.project_code })),
                onChange: (projeto) => setFiltros({ ...filtros, projeto }),
              },
            ]}
          />
          <p className="mt-4 mb-2 text-texto-pequeno text-tinta-suave" aria-live="polite">
            {filtrados.length === lista.length
              ? `${lista.length} ${lista.length === 1 ? 'egresso' : 'egressos'}`
              : `${filtrados.length} de ${lista.length} egressos`}
          </p>
          <DataTable<Egresso>
            legenda="Egressos do laboratório"
            linhas={filtrados}
            chave={(e) => e.membership_id}
            vazio={
              <p className="py-6 text-texto-pequeno text-tinta-suave">
                Nenhum egresso corresponde aos filtros.
              </p>
            }
            colunas={[
              {
                chave: 'nome',
                titulo: 'Nome',
                principal: true,
                render: (e) => (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <AvatarDaPessoa
                      userId={e.profile_id}
                      fotoEm={e.avatar_updated_at}
                      nome={e.full_name}
                      tamanho="pequeno"
                    />
                    <button
                      type="button"
                      className="min-h-11 text-left font-medium text-petroleo-link underline-offset-2 hover:underline"
                      onClick={() => setFicha(e)}
                    >
                      {e.full_name}
                    </button>
                    <LevelTag level={e.academic_level as AcademicLevel | null} />
                  </span>
                ),
              },
              {
                chave: 'projeto',
                titulo: 'Projeto',
                render: (e) => (
                  <span className="dado" translate="no" title={e.project_title}>
                    {e.project_code}
                  </span>
                ),
              },
              {
                chave: 'periodo',
                titulo: 'Período',
                render: (e) => (
                  <span>
                    <Data valor={e.joined_at.slice(0, 10)} fuso={fuso} /> a{' '}
                    <Data valor={e.left_at} fuso={fuso} />
                  </span>
                ),
              },
              { chave: 'motivo', titulo: 'Motivo', render: (e) => rotuloDoMotivo(e.left_reason) },
              {
                chave: 'orientacao',
                titulo: 'Orientação',
                prioridade: 3,
                render: (e) => (e.mentor_names.length ? e.mentor_names.join(', ') : '—'),
              },
              {
                chave: 'ultimo',
                titulo: 'Último relatório validado',
                prioridade: 3,
                render: (e) => <Data valor={e.last_validated_at} fuso={fuso} />,
              },
              {
                chave: 'contato',
                titulo: 'Contato',
                render: (e) => <Contato egresso={e} />,
              },
            ]}
          />
        </>
      )}

      <Dialog
        aberto={ficha !== null}
        onFechar={() => setFicha(null)}
        titulo={ficha?.full_name ?? 'Egresso'}
        descricao={ficha ? `${ficha.project_code} · ${ficha.project_title}` : undefined}
        largura="larga"
      >
        {ficha ? <FichaDoEgresso egresso={ficha} fuso={fuso} /> : null}
      </Dialog>
    </Pagina>
  );
}

function Contato({ egresso: e }: { egresso: Egresso }) {
  if (!e.contact_email) {
    return <span className="text-tinta-suave">Sem autorização</span>;
  }
  return (
    <a
      href={`mailto:${e.contact_email}`}
      className="break-all text-petroleo-link underline-offset-2 hover:underline"
      translate="no"
    >
      {e.contact_email}
    </a>
  );
}

function FichaDoEgresso({ egresso: e, fuso }: { egresso: Egresso; fuso?: string }) {
  const curriculos = useCurriculos(e.profile_id);
  const [erroPdf, setErroPdf] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-5">
      <dl className="grid gap-x-6 gap-y-3 text-texto sm:grid-cols-2">
        <Item rotulo="Período">
          <Data valor={e.joined_at.slice(0, 10)} fuso={fuso} /> a{' '}
          <Data valor={e.left_at} fuso={fuso} />
        </Item>
        <Item rotulo="Motivo">{rotuloDoMotivo(e.left_reason)}</Item>
        <Item rotulo="Orientação">{e.mentor_names.length ? e.mentor_names.join(', ') : '—'}</Item>
        <Item rotulo="Contato">
          <Contato egresso={e} />
        </Item>
        <Item rotulo="Planos concluídos">
          <span className="dado">{e.plans_completed}</span>
        </Item>
        <Item rotulo="Relatórios validados">
          <span className="dado">{e.validated_reports}</span>
          {e.last_validated_at ? (
            <span className="text-tinta-suave">
              {' '}
              · último em <Data valor={e.last_validated_at} fuso={fuso} />
            </span>
          ) : null}
        </Item>
        {e.previous_exits > 0 ? (
          <Item rotulo="Saídas anteriores">
            <span className="dado">{e.previous_exits}</span> (a pessoa já tinha saído e foi
            reativada)
          </Item>
        ) : null}
      </dl>

      {e.left_notes ? (
        <div>
          <h3 className="text-texto-pequeno font-semibold text-tinta">Observação da saída</h3>
          <p className="medida mt-1 text-texto text-tinta">{e.left_notes}</p>
        </div>
      ) : null}

      <div>
        <h3 className="text-texto-pequeno font-semibold text-tinta">Planos no projeto</h3>
        {e.plan_titles.length === 0 ? (
          <p className="mt-1 text-texto-pequeno text-tinta-suave">Nenhum plano.</p>
        ) : (
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-texto text-tinta">
            {e.plan_titles.map((t, i) => (
              <li key={`${i}-${t}`}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="text-texto-pequeno font-semibold text-tinta">Currículos</h3>
        {curriculos.isLoading ? (
          <Carregando rotulo="Carregando currículos…" linhas={1} />
        ) : (curriculos.data ?? []).length === 0 ? (
          <p className="mt-1 text-texto-pequeno text-tinta-suave">Nenhum currículo no perfil.</p>
        ) : (
          <ul className="mt-1 flex flex-col gap-2">
            {(curriculos.data ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 text-texto">
                <span className="font-medium">{CURRICULUM_KIND_LABEL[c.kind]}</span>
                {c.url ? (
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-petroleo-link underline-offset-2 hover:underline"
                    translate="no"
                  >
                    {c.url.replace(/^https?:\/\//, '')}
                  </a>
                ) : null}
                {c.file_path ? (
                  <Button
                    variante="discreto"
                    icone={<FileText size={16} />}
                    onClick={() => {
                      setErroPdf(null);
                      void abrirPdfDoCurriculo(c.file_path!).catch((err: unknown) =>
                        setErroPdf(mensagemParaUsuario(err, 'Não foi possível abrir o PDF.')),
                      );
                    }}
                  >
                    Abrir PDF
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {erroPdf ? (
          <p className="mt-1 text-texto-pequeno text-atrasado-texto" role="alert">
            {erroPdf}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Item({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-texto-meta text-tinta-suave">{rotulo}</dt>
      <dd className="mt-0.5 text-tinta">{children}</dd>
    </div>
  );
}
