// Fase 2B (H4): Mensagens. Lista de conversas à esquerda e a conversa aberta à direita (no
// celular, uma de cada vez). Texto puro: o React escapa tudo, e as quebras de linha são
// mostradas como estão. A coordenação liga aqui a conversa entre pesquisadores do laboratório.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Carregando,
  Confirmacao,
  CountBadge,
  Data,
  Dialog,
  EmptyState,
  ErrorState,
  Pagina,
  Section,
  SelectField,
  Switch,
  TextAreaField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { ArrowLeft, Paperclip, Plus } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { usePapeis } from '../../shell/navegacao';
import {
  LIMITE_TEXTO,
  conferirAnexo,
  linkDoAnexoDaMensagem,
  previaDaConversa,
  useApagarMensagem,
  useContatos,
  useConversa,
  useConversaEntrePesquisadores,
  useConversas,
  useDefinirConversaEntrePesquisadores,
  useEditarMensagem,
  useEnviarMensagem,
  useIniciarConversa,
  useMarcarConversaLida,
  type Mensagem,
  type ResumoDaConversa,
} from './mensagensApi';
import { Ajuda } from '../ajuda/Ajuda';

export function MensagensPage() {
  const { conversaId = '' } = useParams();
  const conversas = useConversas();
  const papeis = usePapeis();
  const variosLabs = new Set((conversas.data ?? []).map((c) => c.lab_id)).size > 1;

  return (
    <Pagina
      titulo="Mensagens"
      aoLado={<Ajuda chave="mensagens" nome="Mensagens" sobreFaixa />}
      contexto="Só quem está na conversa lê. A coordenação não lê conversas de que não participa."
      atalhos={<NovaConversa />}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <nav
          aria-label="Conversas"
          className={conversaId ? 'hidden lg:block' : 'block'}
          data-testid="lista-de-conversas"
        >
          {conversas.isLoading ? (
            <Carregando rotulo="Carregando conversas…" linhas={4} />
          ) : conversas.error ? (
            <ErrorState
              titulo="Não foi possível carregar as conversas."
              erro={conversas.error}
              onRetry={() => void conversas.refetch()}
            />
          ) : (conversas.data ?? []).length === 0 ? (
            <EmptyState
              titulo="Nenhuma conversa ainda."
              descricao="Comece uma em “Nova conversa” ou pelo botão “Mandar mensagem” na ficha da pessoa."
            />
          ) : (
            <ul className="flex flex-col gap-1">
              {(conversas.data ?? []).map((c) => (
                <ItemDaLista
                  key={c.id}
                  conversa={c}
                  ativa={c.id === conversaId}
                  mostrarLab={variosLabs}
                />
              ))}
            </ul>
          )}
        </nav>

        <section
          aria-label="Conversa"
          className={`min-w-0 ${conversaId ? 'block' : 'hidden lg:block'}`}
        >
          {conversaId ? (
            <ConversaAberta key={conversaId} conversaId={conversaId} />
          ) : (
            <div className="hidden rounded-controle border border-dashed border-linha-forte p-8 text-center text-texto-pequeno text-tinta-suave lg:block">
              Escolha uma conversa na lista.
            </div>
          )}
        </section>
      </div>

      {papeis.labs.length > 0 && !conversaId ? (
        <Section
          titulo="Conversa entre pesquisadores"
          descricao="Coordenação, vice e orientação falam com qualquer pessoa do laboratório. Pesquisadores e colaboradores só conversam entre si se a coordenação ligar."
        >
          {papeis.labs.map((l) => (
            <InterruptorDoLab key={l.id} labId={l.id} nome={l.name} />
          ))}
        </Section>
      ) : null}
    </Pagina>
  );
}

function ItemDaLista({
  conversa: c,
  ativa,
  mostrarLab,
}: {
  conversa: ResumoDaConversa;
  ativa: boolean;
  mostrarLab: boolean;
}) {
  return (
    <li>
      <Link
        to={`/mensagens/${c.id}`}
        aria-current={ativa ? 'page' : undefined}
        className={`flex min-h-11 items-start gap-3 rounded-controle px-3 py-2.5 hover:bg-gelo-2 focus-visible:outline-2 focus-visible:outline-foco ${
          ativa ? 'bg-petroleo-tint' : ''
        }`}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline justify-between gap-2">
            <span
              className={`truncate text-texto-pequeno text-tinta ${c.nao_lidas > 0 ? 'font-semibold' : 'font-medium'}`}
            >
              {c.outra_nome}
            </span>
            <Data
              valor={c.quando}
              formato="relativa"
              className="shrink-0 text-texto-meta text-tinta-suave"
            />
          </span>
          {mostrarLab ? (
            <span className="truncate text-texto-meta text-tinta-suave">{c.lab_name}</span>
          ) : null}
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-texto-meta text-tinta-suave">{previaDaConversa(c)}</span>
            {c.nao_lidas > 0 ? (
              <CountBadge
                valor={c.nao_lidas}
                tom="navegacao"
                rotulo={c.nao_lidas === 1 ? '1 mensagem não lida' : `${c.nao_lidas} não lidas`}
              />
            ) : null}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ConversaAberta({ conversaId }: { conversaId: string }) {
  const conversa = useConversa(conversaId);
  const marcar = useMarcarConversaLida();
  const fim = useRef<HTMLLIElement>(null);
  const marcada = useRef<string | null>(null);
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const apagar = useApagarMensagem();

  const mensagens = conversa.data?.mensagens ?? [];
  const ultima = mensagens[mensagens.length - 1];
  const ultimaDaOutra = [...mensagens].reverse().find((m) => !m.minha);

  // Mensagem nova na tela: desce até ela.
  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: 'end' });
  }, [ultima?.id]);

  // Chegou mensagem de quem escreve do outro lado: marca a conversa (e o aviso) como lida.
  useEffect(() => {
    if (!ultimaDaOutra || marcada.current === ultimaDaOutra.id) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    marcada.current = ultimaDaOutra.id;
    marcar.mutate(conversaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ultimaDaOutra?.id, conversaId]);

  if (conversa.isLoading) return <Carregando rotulo="Carregando a conversa…" linhas={4} />;
  if (conversa.error || !conversa.data) {
    return (
      <ErrorState
        titulo="Não foi possível abrir esta conversa."
        erro={conversa.error}
        onRetry={() => void conversa.refetch()}
      />
    );
  }
  const c = conversa.data;
  const lidaPelaOutra =
    ultima?.minha && c.outra_leu_em ? c.outra_leu_em >= ultima.criada_em : false;

  return (
    <div className="flex flex-col rounded-controle border border-linha bg-gelo-superficie">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-linha px-4 py-3">
        <Link
          to="/mensagens"
          className="inline-flex min-h-11 items-center gap-1 text-texto-pequeno font-medium text-petroleo-link lg:hidden"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Conversas
        </Link>
        <h2 className="text-texto-destaque font-semibold text-tinta">
          {c.outra_id && c.outra_nome !== 'Ex-membro' ? (
            <Link to={`/pessoas/${c.outra_id}`} className="hover:underline">
              {c.outra_nome}
            </Link>
          ) : (
            c.outra_nome
          )}
        </h2>
        <span className="text-texto-meta text-tinta-suave">
          {[c.outra_papel, c.lab_nome].filter(Boolean).join(' · ')}
        </span>
        {!conversa.tempoReal ? (
          <span className="ml-auto text-texto-meta text-tinta-suave">
            Atualiza a cada 20 segundos
          </span>
        ) : null}
      </header>

      <ol
        className="flex max-h-[60vh] min-h-48 flex-col gap-3 overflow-y-auto px-4 py-4"
        aria-label={`Mensagens com ${c.outra_nome}`}
        aria-live="polite"
      >
        {mensagens.length === 0 ? (
          <li className="text-texto-pequeno text-tinta-suave">
            Nenhuma mensagem ainda. Escreva a primeira abaixo.
          </li>
        ) : null}
        {mensagens.map((m) => (
          <Bolha
            key={m.id}
            mensagem={m}
            onApagar={() =>
              setConfirmacao({
                titulo: 'Apagar a mensagem?',
                texto: 'Ela some para as duas pessoas e fica no lugar o aviso “Mensagem apagada”.',
                rotulo: 'Apagar mensagem',
                perigo: true,
                acao: () => apagar.mutateAsync(m.id),
              })
            }
          />
        ))}
        <li ref={fim} aria-hidden="true" />
      </ol>
      {lidaPelaOutra ? (
        <p className="px-4 pb-2 text-right text-texto-meta text-tinta-suave">Lida</p>
      ) : null}

      {c.pode_enviar ? (
        <Escrever conversaId={conversaId} />
      ) : (
        <div className="border-t border-linha p-4">
          <Aviso tom="info">
            {c.outra_nome === 'Ex-membro'
              ? 'Esta pessoa não participa mais do laboratório. A conversa fica só para leitura.'
              : 'Vocês não podem mais trocar mensagens neste laboratório. A conversa fica só para leitura.'}
          </Aviso>
        </div>
      )}
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </div>
  );
}

function Bolha({ mensagem: m, onApagar }: { mensagem: Mensagem; onApagar: () => void }) {
  const toast = useToast();
  const editar = useEditarMensagem();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(m.texto);

  const abrirAnexo = async () => {
    if (!m.anexo) return;
    try {
      window.open(await linkDoAnexoDaMensagem(m.anexo.caminho), '_blank', 'noopener');
    } catch (e) {
      toast.mostrar(mensagemParaUsuario(e, 'Não foi possível abrir o anexo.'));
    }
  };

  return (
    <li className={`flex flex-col ${m.minha ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[85%] rounded-controle px-3 py-2 ${
          m.apagada
            ? 'border border-dashed border-linha-forte text-tinta-suave'
            : m.minha
              ? 'bg-petroleo-tint text-tinta'
              : 'bg-gelo-2 text-tinta'
        }`}
      >
        {!m.minha ? (
          <span className="block text-texto-meta font-medium text-tinta-suave">{m.autor}</span>
        ) : null}
        {m.apagada ? (
          <span className="text-texto-pequeno italic">Mensagem apagada</span>
        ) : editando ? (
          <form
            className="flex min-w-64 flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              editar.mutate(
                { id: m.id, texto },
                {
                  onSuccess: () => setEditando(false),
                  onError: (err) =>
                    toast.mostrar(mensagemParaUsuario(err, 'Não foi possível salvar.')),
                },
              );
            }}
          >
            <TextAreaField
              id={`editar-${m.id}`}
              label="Editar mensagem"
              rotuloOculto
              rows={3}
              maxLength={LIMITE_TEXTO}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
            <span className="flex justify-end gap-2">
              <Button variante="discreto" type="button" onClick={() => setEditando(false)}>
                Cancelar
              </Button>
              <Button type="submit" carregando={editar.isPending}>
                Salvar
              </Button>
            </span>
          </form>
        ) : (
          <>
            {m.texto ? (
              <p className="text-texto whitespace-pre-wrap break-words">{m.texto}</p>
            ) : null}
            {m.anexo ? (
              <button
                type="button"
                onClick={() => void abrirAnexo()}
                className="mt-1 inline-flex min-h-11 items-center gap-2 text-texto-pequeno font-medium text-petroleo-link underline underline-offset-2"
              >
                <Paperclip size={16} aria-hidden="true" />
                {m.anexo.nome}
                <span className="sr-only"> (abre em nova aba)</span>
              </button>
            ) : null}
          </>
        )}
      </div>
      <span className="mt-0.5 flex items-center gap-2 text-texto-meta text-tinta-suave">
        <Data valor={m.criada_em} formato="dataHora" />
        {m.editada_em && !m.apagada ? <span>(editada)</span> : null}
        {m.minha && !m.apagada && !editando ? (
          <>
            {m.texto ? (
              <button
                type="button"
                className="min-h-6 font-medium text-petroleo-link hover:underline"
                onClick={() => {
                  setTexto(m.texto);
                  setEditando(true);
                }}
              >
                Editar
              </button>
            ) : null}
            <button
              type="button"
              className="min-h-6 font-medium text-atrasado-texto hover:underline"
              onClick={onApagar}
            >
              Apagar
            </button>
          </>
        ) : null}
      </span>
    </li>
  );
}

function Escrever({ conversaId }: { conversaId: string }) {
  const toast = useToast();
  const enviar = useEnviarMensagem(conversaId);
  const [texto, setTexto] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const mandar = (e?: FormEvent) => {
    e?.preventDefault();
    if (!texto.trim() && !arquivo) return setErro('Escreva a mensagem.');
    setErro(null);
    enviar.mutate(
      { texto, arquivo },
      {
        onSuccess: () => {
          setTexto('');
          setArquivo(null);
        },
        onError: (err) => toast.mostrar(mensagemParaUsuario(err, 'Não foi possível enviar.')),
      },
    );
  };

  // Ctrl+Enter (ou Cmd+Enter) envia; Enter sozinho quebra a linha.
  const atalho = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) mandar();
  };

  return (
    <form onSubmit={mandar} className="flex flex-col gap-2 border-t border-linha p-4">
      <TextAreaField
        id="nova-mensagem"
        label="Mensagem"
        hint="Ctrl+Enter envia. Até 4.000 caracteres, sem formatação."
        rows={3}
        maxLength={LIMITE_TEXTO}
        value={texto}
        error={erro ?? undefined}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={atalho}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-controle border border-linha-forte px-4 text-texto-pequeno font-medium text-tinta hover:bg-gelo-2 focus-within:outline-2 focus-within:outline-foco">
            <Paperclip size={16} aria-hidden="true" className="pointer-events-none" />
            {arquivo ? 'Trocar anexo' : 'Anexar PDF ou imagem'}
            <input
              type="file"
              className="sr-only"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const escolhido = e.target.files?.[0] ?? null;
                e.target.value = '';
                if (!escolhido) return;
                try {
                  conferirAnexo(escolhido);
                  setArquivo(escolhido);
                } catch (err) {
                  toast.mostrar(mensagemParaUsuario(err, 'Arquivo não aceito.'));
                }
              }}
            />
          </label>
          {arquivo ? (
            <span className="flex min-w-0 items-center gap-1 text-texto-meta text-tinta-suave">
              <span className="truncate">{arquivo.name}</span>
              <button
                type="button"
                className="min-h-6 font-medium text-petroleo-link hover:underline"
                onClick={() => setArquivo(null)}
              >
                Tirar
              </button>
            </span>
          ) : null}
        </span>
        <Button type="submit" carregando={enviar.isPending}>
          Enviar
        </Button>
      </div>
    </form>
  );
}

function NovaConversa() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button
        variante="secundario"
        sobreFaixa
        icone={<Plus size={16} />}
        onClick={() => setAberto(true)}
      >
        Nova conversa
      </Button>
      {aberto ? <EscolherPessoa onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function EscolherPessoa({ onFechar }: { onFechar: () => void }) {
  const navigate = useNavigate();
  const contatos = useContatos();
  const iniciar = useIniciarConversa();
  const [escolha, setEscolha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const lista = contatos.data ?? [];
  const labs = [...new Map(lista.map((c) => [c.lab_id, c.lab_name])).entries()];

  const abrir = (e: FormEvent) => {
    e.preventDefault();
    const [labId, pessoaId] = escolha.split('|');
    if (!labId || !pessoaId) return setErro('Escolha a pessoa.');
    setErro(null);
    iniciar.mutate(
      { labId, pessoaId },
      {
        onSuccess: (id) => {
          onFechar();
          navigate(`/mensagens/${id}`);
        },
        onError: (err) => setErro(mensagemParaUsuario(err, 'Não foi possível abrir a conversa.')),
      },
    );
  };

  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo="Nova conversa"
      descricao="Só aparecem as pessoas com quem você pode conversar em cada laboratório."
    >
      <form onSubmit={abrir} className="flex flex-col gap-4">
        {contatos.isLoading ? (
          <Carregando rotulo="Carregando pessoas…" linhas={2} />
        ) : lista.length === 0 ? (
          <p className="text-texto-pequeno text-tinta-suave">
            Ninguém disponível para conversar agora.
          </p>
        ) : (
          <SelectField
            id="nova-conversa-pessoa"
            label="Com quem"
            value={escolha}
            onChange={(e) => setEscolha(e.target.value)}
          >
            <option value="">Escolha…</option>
            {labs.map(([labId, nome]) => (
              <optgroup key={labId} label={nome}>
                {lista
                  .filter((c) => c.lab_id === labId)
                  .map((c) => (
                    <option key={`${labId}|${c.user_id}`} value={`${labId}|${c.user_id}`}>
                      {c.full_name} · {c.papel}
                    </option>
                  ))}
              </optgroup>
            ))}
          </SelectField>
        )}
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <span className="flex justify-end gap-2">
          <Button variante="discreto" type="button" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={iniciar.isPending} disabled={lista.length === 0}>
            Abrir conversa
          </Button>
        </span>
      </form>
    </Dialog>
  );
}

function InterruptorDoLab({ labId, nome }: { labId: string; nome: string }) {
  const toast = useToast();
  const atual = useConversaEntrePesquisadores(labId);
  const definir = useDefinirConversaEntrePesquisadores(labId);
  return (
    <Switch
      id={`pares-${labId}`}
      label={`Pesquisadores conversam entre si em ${nome}`}
      hint="Desligado, as conversas entre pesquisadores ficam só para leitura."
      ligado={atual.data ?? false}
      disabled={atual.isLoading || definir.isPending}
      onChange={(ligado) =>
        definir.mutate(ligado, {
          onSuccess: () => {
            void atual.refetch();
            toast.mostrar(ligado ? 'Conversa entre pesquisadores ligada.' : 'Desligada.');
          },
          onError: (err) =>
            toast.mostrar(
              mensagemParaUsuario(
                err,
                'Não foi possível mudar. Confirme a verificação em duas etapas.',
              ),
            ),
        })
      }
    />
  );
}
