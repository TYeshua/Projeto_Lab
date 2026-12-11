import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Carregando,
  EmptyState,
  ErrorState,
  LinhaDeslizavel,
  Pagina,
  StatusTag,
  Tabs,
  useToast,
} from '../../components';
import { Check } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { formatarDataHora } from '../../lib/formatos';
import type { AnnouncementSeverity } from '../../types/domain';
import { useMarkAnnouncementRead, useMyAnnouncements } from '../agenda/agendaApi';
import {
  ROTULO_TIPO,
  useMarcarLida,
  useMarcarTodasLidas,
  useNotificacoes,
  type Notificacao,
} from './notificacoesApi';
import { Ajuda } from '../ajuda/Ajuda';

const GRAVIDADE: Record<
  AnnouncementSeverity,
  { rotulo: string; situacao: 'neutro' | 'ajuste' | 'atrasado' }
> = {
  INFO: { rotulo: 'Aviso', situacao: 'neutro' },
  IMPORTANT: { rotulo: 'Aviso importante', situacao: 'ajuste' },
  URGENT: { rotulo: 'Aviso urgente', situacao: 'atrasado' },
};

/** Um item da lista: notificação automática do app ou aviso do mural do laboratório. */
interface Item {
  id: string;
  tipo: 'notificacao' | 'aviso';
  rotulo: string;
  situacao: 'neutro' | 'ajuste' | 'atrasado' | 'aguardando';
  titulo: string;
  corpo: string | null;
  quando: string;
  lida: boolean;
  link: string | null;
  origem?: string;
}

function situacaoDaNotificacao(n: Notificacao): Item['situacao'] {
  if (n.kind === 'RELATORIO_ATRASADO') return 'atrasado';
  if (
    n.kind === 'RELATORIO_VENCENDO' ||
    n.kind === 'BOLSA_VENCENDO' ||
    n.kind === 'PLANO_DEVOLVIDO'
  )
    return 'ajuste';
  if (n.kind === 'REVISAO_PENDENTE') return 'aguardando';
  return 'neutro';
}

/**
 * Notificações: um só lugar para ler o que o app avisa sozinho (prazos, revisões, bolsas,
 * tarefas e menções) e os avisos que a coordenação publica no mural. Sem e-mail.
 */
export function NotificacoesPage() {
  const toast = useToast();
  const notificacoes = useNotificacoes();
  const avisos = useMyAnnouncements();
  const marcar = useMarcarLida();
  const marcarTodas = useMarcarTodasLidas();
  const marcarAviso = useMarkAnnouncementRead();
  const [filtro, setFiltro] = useState<'nao-lidas' | 'todas'>('nao-lidas');

  const falhou = (e: unknown) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível marcar.'));

  const itens: Item[] = [
    ...(notificacoes.data ?? []).map((n) => ({
      id: n.id,
      tipo: 'notificacao' as const,
      rotulo: ROTULO_TIPO[n.kind],
      situacao: situacaoDaNotificacao(n),
      titulo: n.title,
      corpo: n.body,
      quando: n.created_at,
      lida: n.read_at !== null,
      link: n.link,
    })),
    ...(avisos.data ?? []).map((a) => ({
      id: a.id,
      tipo: 'aviso' as const,
      rotulo: GRAVIDADE[a.severity].rotulo,
      situacao: GRAVIDADE[a.severity].situacao,
      titulo: a.title,
      corpo: a.body,
      quando: a.created_at,
      lida: a.is_read,
      link: '/agenda?aba=avisos',
      origem: a.lab_name,
    })),
  ].sort((x, y) => y.quando.localeCompare(x.quando));

  const visiveis = filtro === 'nao-lidas' ? itens.filter((i) => !i.lida) : itens;
  const naoLidas = itens.filter((i) => !i.lida).length;
  const carregando = notificacoes.isLoading || avisos.isLoading;
  const erro = notificacoes.error ?? avisos.error;

  return (
    <Pagina
      titulo="Notificações"
      aoLado={<Ajuda chave="notificacoes" nome="Notificações" sobreFaixa />}
      contexto="Prazos, revisões, bolsas, tarefas, menções e avisos do laboratório."
    >
      {carregando ? (
        <Carregando forma="lista" rotulo="Carregando as notificações…" />
      ) : erro ? (
        <ErrorState
          titulo="Não foi possível carregar as notificações."
          erro={erro}
          onRetry={() => {
            void notificacoes.refetch();
            void avisos.refetch();
          }}
        />
      ) : (
        <Tabs
          rotulo="Filtro das notificações"
          idBase="notificacoes"
          ativa={filtro}
          onMudar={(f) => setFiltro(f as 'nao-lidas' | 'todas')}
          abas={[
            { id: 'nao-lidas', rotulo: `Não lidas (${naoLidas})` },
            { id: 'todas', rotulo: 'Todas' },
          ]}
        >
          {(notificacoes.data ?? []).some((n) => n.read_at === null) ? (
            <div className="mb-4 flex justify-end">
              <Button
                variante="discreto"
                carregando={marcarTodas.isPending}
                onClick={() => marcarTodas.mutate(undefined, { onError: falhou })}
              >
                Marcar notificações como lidas
              </Button>
            </div>
          ) : null}
          {visiveis.length === 0 ? (
            <EmptyState
              titulo={filtro === 'nao-lidas' ? 'Nada novo por aqui.' : 'Nenhuma notificação ainda.'}
              descricao="O app avisa aqui quando um relatório está vencendo, uma revisão espera, uma bolsa vai terminar ou alguém atribui uma tarefa a você."
            />
          ) : (
            <ul className="entrada-escalonada flex flex-col divide-y divide-linha overflow-hidden rounded-painel border border-linha bg-gelo-superficie">
              {visiveis.map((i) => {
                const marcarEsta = () =>
                  i.tipo === 'notificacao'
                    ? marcar.mutate(i.id, { onError: falhou })
                    : marcarAviso.mutate(i.id, { onError: falhou });
                const conteudo = (
                  <div className="flex flex-col gap-2 p-3 md:flex-row md:items-start md:gap-4">
                    <div className="shrink-0 md:w-44">
                      <StatusTag situacao={i.situacao} rotulo={i.rotulo} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-texto-pequeno text-tinta ${i.lida ? '' : 'font-semibold'}`}
                      >
                        {i.lida ? null : <span className="sr-only">Não lida: </span>}
                        {i.link ? (
                          <Link to={i.link} className="hover:underline">
                            {i.titulo}
                          </Link>
                        ) : (
                          i.titulo
                        )}
                      </p>
                      {i.corpo ? (
                        <p className="mt-0.5 line-clamp-3 text-texto-meta whitespace-pre-line text-tinta-suave">
                          {i.corpo}
                        </p>
                      ) : null}
                      <p className="mt-1 text-texto-meta text-tinta-suave">
                        <span className="dado">{formatarDataHora(i.quando)}</span>
                        {i.origem ? ` · ${i.origem}` : ''}
                      </p>
                    </div>
                    {!i.lida ? (
                      <Button variante="discreto" onClick={marcarEsta}>
                        Marcar como lida<span className="sr-only">: {i.titulo}</span>
                      </Button>
                    ) : null}
                  </div>
                );
                return (
                  <li key={`${i.tipo}-${i.id}`}>
                    {i.lida ? (
                      conteudo
                    ) : (
                      // No celular, deslizar para a esquerda marca como lida.
                      <LinhaDeslizavel
                        acao={{
                          rotulo: 'Lida',
                          icone: <Check size={18} aria-hidden="true" />,
                          aoConfirmar: marcarEsta,
                        }}
                        sair={filtro === 'nao-lidas'}
                      >
                        {conteudo}
                      </LinhaDeslizavel>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Tabs>
      )}
    </Pagina>
  );
}
