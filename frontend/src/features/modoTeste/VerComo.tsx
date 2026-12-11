// Modo teste (T3): o seletor "Ver como" e a faixa fixa de quando se está numa persona de teste.
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Aviso,
  Button,
  Confirmacao,
  Dialog,
  TextField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { supabase } from '../../lib/supabase';
import { Ajuda } from '../ajuda/Ajuda';
import {
  SAIR_DO_MODO_TESTE,
  pedirSessaoDaPersona,
  useApagarModoTeste,
  useMeuTeste,
} from './modoTesteApi';
import {
  PrecisaDaSenha,
  ROTULO_QUEM,
  quemVejo,
  useQuemVejo,
  verComo,
  voltarParaEu,
  type QuemVejo,
} from './sessoesDeTeste';

const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Janela que pede a senha do Modo teste. */
export function PedirSenha({
  titulo,
  descricao,
  rotulo,
  carregando,
  erro,
  onConfirmar,
  onFechar,
}: {
  titulo: string;
  descricao: string;
  rotulo: string;
  carregando: boolean;
  erro: string | null;
  onConfirmar: (senha: string) => void;
  onFechar: () => void;
}) {
  const [senha, setSenha] = useState('');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (senha) onConfirmar(senha);
  };
  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo={titulo}
      descricao={descricao}
      largura="estreita"
      folha
    >
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <TextField
          id="senha-modo-teste"
          label="Senha do Modo teste"
          type="password"
          autoComplete="off"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
        <span className="flex justify-end gap-2">
          <Button variante="discreto" type="button" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={carregando} disabled={!senha}>
            {rotulo}
          </Button>
        </span>
      </form>
    </Dialog>
  );
}

/** Troca de conta, com a janela da senha quando a função precisa dela. */
export function useTrocarDeConta() {
  const navigate = useNavigate();
  const toast = useToast();
  const [pedindo, setPedindo] = useState<QuemVejo | null>(null);
  const [trocando, setTrocando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const trocar = async (alvo: QuemVejo, senha?: string) => {
    if (!supabase) return;
    setTrocando(true);
    setErro(null);
    try {
      await verComo(supabase, alvo, pedirSessaoDaPersona, senha);
      setPedindo(null);
      navigate('/');
      toast.mostrar(
        alvo === 'eu' ? 'De volta à sua conta.' : `Agora você vê como ${ROTULO_QUEM[alvo]}.`,
      );
    } catch (e) {
      if (e instanceof PrecisaDaSenha) setPedindo(alvo);
      else if (senha) setErro(mensagemParaUsuario(e, 'Não foi possível entrar na conta de teste.'));
      else toast.mostrar(mensagemParaUsuario(e, 'Não foi possível trocar de conta.'));
    } finally {
      setTrocando(false);
    }
  };

  const janela = pedindo ? (
    <PedirSenha
      titulo={`Entrar como ${ROTULO_QUEM[pedindo]}`}
      descricao="Digite a senha do Modo teste. Ela fica só nesta aba enquanto você estiver nela."
      rotulo="Entrar"
      carregando={trocando}
      erro={erro}
      onConfirmar={(s) => void trocar(pedindo, s)}
      onFechar={() => {
        setPedindo(null);
        setErro(null);
      }}
    />
  ) : null;

  return { trocar, trocando, janela };
}

/** Barra do Modo teste no topo do conteúdo: só aparece para quem tem um teste ligado. */
export function BarraDoModoTeste() {
  const quem = useQuemVejo();
  const teste = useMeuTeste();
  const { trocar, trocando, janela } = useTrocarDeConta();
  const apagar = useApagarModoTeste();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);

  // Sair do modo teste: volta para a conta real (só a dona apaga) e apaga o laboratório de teste.
  const pedirSaida = () =>
    setConfirmacao({
      ...SAIR_DO_MODO_TESTE,
      perigo: true,
      acao: async () => {
        if (supabase && quemVejo() !== 'eu') await voltarParaEu(supabase);
        await apagar.mutateAsync();
        navigate('/');
        toast.mostrar(SAIR_DO_MODO_TESTE.aviso);
      },
    });

  // O teste foi apagado (ou venceu) enquanto se estava numa persona: volta para a conta real.
  const sumiu = quem !== 'eu' && (teste.isError || (teste.isSuccess && !teste.data));
  useEffect(() => {
    if (sumiu && supabase) void voltarParaEu(supabase).catch(() => undefined);
  }, [sumiu]);

  if (!teste.data && quem === 'eu') return null;
  const naPersona = quem !== 'eu';
  return (
    <div
      role="region"
      aria-label="Barra do Modo teste"
      className={`sticky top-0 z-30 border-b px-pagina py-2 print:hidden ${
        naPersona ? 'border-pessego bg-pessego-tint' : 'border-linha bg-gelo-superficie'
      }`}
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 text-texto-pequeno text-tinta">
          {naPersona ? (
            <>
              Você está no <strong>Modo teste</strong> como <strong>{ROTULO_QUEM[quem]}</strong>.
              {teste.data ? ` Os dados serão apagados em ${dataCurta(teste.data.apaga_em)}.` : ''}
            </>
          ) : (
            <>
              <strong>Modo teste</strong> ligado: {teste.data?.lab_nome}.
            </>
          )}
        </p>
        <label className="flex items-center gap-2 text-texto-pequeno text-tinta">
          Ver como
          <select
            value={quem}
            disabled={trocando}
            onChange={(e) => void trocar(e.target.value as QuemVejo)}
            className="min-h-11 cursor-pointer rounded-controle border border-linha-forte bg-gelo-superficie px-3 text-texto-pequeno text-tinta focus-visible:outline-2 focus-visible:outline-foco"
          >
            {(['eu', 'coordenacao', 'bolsista'] as const).map((q) => (
              <option key={q} value={q}>
                {ROTULO_QUEM[q]}
              </option>
            ))}
          </select>
        </label>
        {naPersona ? (
          <Button variante="secundario" carregando={trocando} onClick={() => void trocar('eu')}>
            Voltar para minha conta
          </Button>
        ) : null}
        <Button variante="perigo" onClick={pedirSaida}>
          Sair do modo teste
        </Button>
        <Ajuda chave="modo-teste" nome="Modo teste" />
      </div>
      {janela}
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </div>
  );
}
