// Modo teste (T3): Meu perfil → Modo teste. Liga um laboratório de teste com a Coordenação de teste
// e a Bolsista de teste (contas reais no banco, apagadas no prazo), troca entre elas e apaga.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Aviso,
  Button,
  Confirmacao,
  Section,
  SelectField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { Ajuda } from '../ajuda/Ajuda';
import {
  PRAZOS,
  SAIR_DO_MODO_TESTE,
  useApagarModoTeste,
  useLigarModoTeste,
  useManterMais7Dias,
  useMeuTeste,
  useMudarPrazo,
  useRecriarModoTeste,
} from './modoTesteApi';
import { useQuemVejo } from './sessoesDeTeste';
import { GuiaDoModoTeste } from './GuiaDoModoTeste';
import { PedirSenha, useTrocarDeConta } from './VerComo';

const dataLonga = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function ModoTesteSection() {
  const toast = useToast();
  const quem = useQuemVejo();
  const teste = useMeuTeste();
  const ligar = useLigarModoTeste();
  const recriar = useRecriarModoTeste();
  const apagar = useApagarModoTeste();
  const prazo = useMudarPrazo();
  const manter = useManterMais7Dias();
  const { trocar, trocando, janela } = useTrocarDeConta();
  const [dias, setDias] = useState(7);
  const [pedindo, setPedindo] = useState<'ligar' | 'recriar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const t = teste.data;
  // O aviso de vencimento leva a /perfil#modo-teste: desce até aqui.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#modo-teste' && !teste.isLoading) {
      document.getElementById('modo-teste')?.scrollIntoView({ block: 'start' });
    }
  }, [hash, teste.isLoading]);

  const ajuda = <Ajuda chave="modo-teste" nome="Modo teste" />;
  const descricao =
    'Um laboratório de teste com duas contas prontas, a Coordenação de teste e a Bolsista de teste, para experimentar o app sem criar contas. Tudo é real e fica salvo até o prazo; depois é apagado sozinho. Se sair do modo teste antes, os dados são apagados na hora, e você pode ligar de novo normalmente quando quiser.';

  // Numa persona de teste, a seção só explica como voltar.
  if (quem !== 'eu' || (t && t.eu_sou !== 'dona')) {
    return (
      <Section id="modo-teste" titulo="Modo teste" descricao={descricao} ajuda={ajuda}>
        <Aviso tom="info">
          Você está numa conta de teste. Para mudar o prazo ou recriar, volte para a sua conta pelo
          botão “Voltar para minha conta”, no topo. Para encerrar, use “Sair do modo teste”, também
          no topo: os dados de teste são apagados e você pode ligar de novo quando quiser.
        </Aviso>
        <div className="mt-4">
          <GuiaDoModoTeste />
        </div>
      </Section>
    );
  }

  const confirmarSenha = (senha: string) => {
    setErro(null);
    const mutacao = pedindo === 'recriar' ? recriar : ligar;
    mutacao.mutate(
      { senha, dias },
      {
        onSuccess: () => {
          setPedindo(null);
          toast.mostrar(
            pedindo === 'recriar' ? 'Laboratório de teste recriado.' : 'Modo teste ligado.',
          );
        },
        onError: (e) => setErro(mensagemParaUsuario(e, 'Não foi possível concluir.')),
      },
    );
  };

  return (
    <Section id="modo-teste" titulo="Modo teste" descricao={descricao} ajuda={ajuda}>
      <div className="flex flex-col gap-4">
        {!t ? (
          <>
            <SelectField
              id="modo-teste-prazo"
              label="Apagar tudo depois de"
              value={String(dias)}
              onChange={(e) => setDias(Number(e.target.value))}
            >
              {PRAZOS.map((d) => (
                <option key={d} value={d}>
                  {d} dias
                </option>
              ))}
            </SelectField>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setPedindo('ligar')}>Ligar o modo teste</Button>
              <GuiaDoModoTeste />
            </div>
          </>
        ) : (
          <>
            <p className="text-texto text-tinta">
              <strong>{t.lab_nome}</strong>. Os dados serão apagados em{' '}
              <strong>{dataLonga(t.apaga_em)}</strong>.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <SelectField
                id="modo-teste-prazo"
                label="Prazo, contado da criação"
                value={String(t.retencao_dias)}
                onChange={(e) =>
                  prazo.mutate(Number(e.target.value), {
                    onSuccess: () => toast.mostrar('Prazo mudado.'),
                    onError: (er) =>
                      toast.mostrar(mensagemParaUsuario(er, 'Não foi possível mudar.')),
                  })
                }
              >
                {PRAZOS.map((d) => (
                  <option key={d} value={d}>
                    {d} dias
                  </option>
                ))}
              </SelectField>
              <Button
                variante="secundario"
                carregando={manter.isPending}
                onClick={() =>
                  manter.mutate(undefined, {
                    onSuccess: () => toast.mostrar('Mais 7 dias.'),
                    onError: (er) => toast.mostrar(mensagemParaUsuario(er, 'Não foi possível.')),
                  })
                }
              >
                Manter por mais 7 dias
              </Button>
            </div>
            <p className="text-texto-meta text-tinta-suave">
              O prazo máximo é {dataLonga(t.prazo_maximo)} (60 dias desde a criação).
            </p>
            <div className="flex flex-wrap gap-2">
              <Button carregando={trocando} onClick={() => void trocar('coordenacao')}>
                Entrar como Coordenação de teste
              </Button>
              <Button
                variante="secundario"
                carregando={trocando}
                onClick={() => void trocar('bolsista')}
              >
                Entrar como Bolsista de teste
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-linha pt-4">
              <GuiaDoModoTeste />
              <Button variante="secundario" onClick={() => setPedindo('recriar')}>
                Recriar do zero
              </Button>
              <Button
                variante="perigo"
                onClick={() =>
                  setConfirmacao({
                    ...SAIR_DO_MODO_TESTE,
                    perigo: true,
                    acao: async () => {
                      await apagar.mutateAsync();
                      toast.mostrar(SAIR_DO_MODO_TESTE.aviso);
                    },
                  })
                }
              >
                Sair do modo teste
              </Button>
            </div>
          </>
        )}
      </div>
      {pedindo ? (
        <PedirSenha
          titulo={pedindo === 'recriar' ? 'Recriar do zero' : 'Ligar o modo teste'}
          descricao={
            pedindo === 'recriar'
              ? 'O laboratório de teste atual é apagado e um novo é criado. Digite a senha do Modo teste.'
              : 'Digite a senha do Modo teste. Montar o laboratório leva alguns segundos.'
          }
          rotulo={pedindo === 'recriar' ? 'Recriar' : 'Ligar'}
          carregando={ligar.isPending || recriar.isPending}
          erro={erro}
          onConfirmar={confirmarSenha}
          onFechar={() => {
            setPedindo(null);
            setErro(null);
          }}
        />
      ) : null}
      {janela}
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </Section>
  );
}
