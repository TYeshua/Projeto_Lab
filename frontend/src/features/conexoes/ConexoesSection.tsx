import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Aviso,
  Button,
  Confirmacao,
  Section,
  TextField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { ArrowSquareOut, Copy } from '../../components/icones';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import { formatarDataHora } from '../../lib/formatos';
import { enderecoDoFeed, linksDeAssinatura } from '../../lib/feedAgenda';
import { AgendaGoogle } from './AgendaGoogle';
import { Ajuda } from '../ajuda/Ajuda';

interface EstadoDoFeed {
  ativo: boolean;
  criado_em: string | null;
  usado_em: string | null;
}

function AssinarAgenda() {
  const toast = useToast();
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const estado = useQuery({
    queryKey: ['feed-agenda'],
    queryFn: async () => unwrap(await db().rpc('my_calendar_feed')) as EstadoDoFeed,
  });
  const gerar = useMutation({
    mutationFn: async () => unwrap(await db().rpc('rotate_my_calendar_feed')) as string,
    onSuccess: (t) => {
      setToken(t);
      void qc.invalidateQueries({ queryKey: ['feed-agenda'] });
    },
    onError: (e) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível gerar o link.')),
  });
  const desligar = useMutation({
    mutationFn: async () => {
      unwrap(await db().rpc('revoke_my_calendar_feed'));
    },
    onSuccess: () => {
      setToken(null);
      void qc.invalidateQueries({ queryKey: ['feed-agenda'] });
    },
  });

  const endereco = token ? enderecoDoFeed(token) : null;
  const links = endereco ? linksDeAssinatura(endereco) : null;
  const ativo = estado.data?.ativo ?? false;

  return (
    <div className="rounded-painel border border-linha bg-gelo-superficie p-4">
      <h3 className="text-texto font-semibold text-tinta">Assinar a agenda</h3>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">
        Um link de calendário com seus compromissos, prazos de relatório, demandas e tarefas do
        lab-manager. Funciona no Google Agenda, no Outlook e no calendário do celular.
      </p>

      {endereco && links ? (
        <div className="mt-4 flex flex-col gap-3">
          <Aviso tom="info">
            Guarde o link agora: ele só aparece desta vez. Se perder, troque o link.
          </Aviso>
          <TextField id="feed-endereco" label="Link da sua agenda" value={endereco} readOnly />
          <div className="flex flex-wrap gap-2">
            <Button
              variante="secundario"
              icone={<Copy size={18} />}
              onClick={() =>
                void navigator.clipboard
                  .writeText(endereco)
                  .then(() => toast.mostrar('Link copiado.'))
                  .catch(() => toast.mostrar('Não foi possível copiar. Selecione o link e copie.'))
              }
            >
              Copiar link
            </Button>
            <a
              href={links.google}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-controle border border-linha-forte px-4 text-texto-pequeno font-medium text-tinta hover:bg-gelo-2"
            >
              Adicionar ao Google Agenda
              <ArrowSquareOut size={16} aria-hidden="true" />
              <span className="sr-only">(abre em nova aba)</span>
            </a>
            <a
              href={links.outlook}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-controle border border-linha-forte px-4 text-texto-pequeno font-medium text-tinta hover:bg-gelo-2"
            >
              Adicionar ao Outlook
              <ArrowSquareOut size={16} aria-hidden="true" />
              <span className="sr-only">(abre em nova aba)</span>
            </a>
          </div>
        </div>
      ) : ativo ? (
        <p className="mt-3 text-texto-pequeno text-tinta">
          Link ativo desde{' '}
          <span className="dado">{formatarDataHora(estado.data?.criado_em ?? null)}</span>
          {estado.data?.usado_em ? (
            <>
              ; lido pela última vez em{' '}
              <span className="dado">{formatarDataHora(estado.data.usado_em)}</span>
            </>
          ) : null}
          .
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {!ativo && !endereco ? (
          <Button variante="principal" carregando={gerar.isPending} onClick={() => gerar.mutate()}>
            Gerar link
          </Button>
        ) : (
          <>
            <Button
              variante="secundario"
              onClick={() =>
                setConfirmacao({
                  titulo: 'Trocar o link da agenda?',
                  texto:
                    'O link atual para de funcionar. Os calendários que assinaram o link antigo precisam assinar o novo.',
                  rotulo: 'Trocar link',
                  acao: () => gerar.mutateAsync(),
                })
              }
            >
              Trocar link
            </Button>
            <Button
              variante="discreto"
              onClick={() =>
                setConfirmacao({
                  titulo: 'Desligar o link da agenda?',
                  texto: 'Os calendários que assinaram deixam de receber os compromissos.',
                  rotulo: 'Desligar',
                  perigo: true,
                  acao: () => desligar.mutateAsync(),
                })
              }
            >
              Desligar link
            </Button>
          </>
        )}
      </div>
      <p className="mt-3 text-texto-meta text-tinta-suave">
        O Google e o Outlook atualizam agendas assinadas a cada algumas horas. Para as reuniões
        aparecerem na hora no Google Agenda, conecte a agenda Google acima.
      </p>
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </div>
  );
}

/** Meu perfil → Conexões: a agenda Google conectada (IA-4) e a assinatura da agenda (IA-1). */
export function ConexoesSection() {
  return (
    <Section
      titulo="Conexões"
      ajuda={<Ajuda chave="perfil-conexoes" nome="Conexões" />}
      id="conexoes"
      descricao="Leve suas reuniões do lab-manager para o calendário que você já usa."
    >
      <div className="flex flex-col gap-4">
        <AgendaGoogle />
        <AssinarAgenda />
      </div>
    </Section>
  );
}
