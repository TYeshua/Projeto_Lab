// Fase 2A (IA-2): /oauth/consentir — o "authorization path" do servidor OAuth 2.1 do Supabase.
// O assistente (Claude, ChatGPT…) manda a pessoa para cá; ela vê quem pede, o que o assistente
// poderá ler, onde ele não verá nada (laboratórios desligados) e decide. Carregada com lazy.
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Aviso, Button, Carregando, ErrorState, Logo, usePageTitle } from '../../components';
import { Check, X } from '../../components/icones';
import { decidirConsentimento, dominioDoRetorno, retornoSeguro } from '../../lib/assistente';
import { mensagemParaUsuario } from '../../lib/db';
import { useSituacaoDuasEtapas } from '../auth/duasEtapasApi';
import { useAutorizacao, useDecidirAutorizacao, useLabsDoAssistente } from './assistenteApi';

const PODE = [
  'Ver seu nome, nível e laboratórios.',
  'Ver suas demandas, tarefas, agenda, avisos e notificações.',
  'Procurar pessoas que você já vê no lab-manager (só o nome, o nível e o laboratório).',
  'Para quem orienta, revisa ou coordena: o andamento dos planos acompanhados e os relatórios esperando revisão.',
  'Com a sua confirmação, a cada vez: marcar e cancelar as suas reuniões, criar demandas e mudar a situação de demandas e tarefas, como você faria no app.',
];

const NAO_PODE = [
  'Aprovar, devolver ou enviar relatórios e planos.',
  'Fazer qualquer mudança sem mostrar um resumo e esperar o seu "sim".',
  'Mudar membros, convites, papéis ou excluir qualquer coisa.',
  'Ver e-mail, telefone, fotos ou Lattes de outras pessoas, nem valores de bolsa.',
];

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-start justify-center bg-gelo px-pagina py-10">
      <div className="w-full max-w-[560px] rounded-painel border border-linha bg-gelo-superficie p-6 sm:p-8">
        <div className="mb-6">
          <Logo sobre="gelo" />
        </div>
        {children}
      </div>
    </main>
  );
}

function irPara(url: string) {
  if (retornoSeguro(url)) window.location.assign(url);
}

export function ConsentimentoPage() {
  usePageTitle('Autorizar assistente');
  const [params] = useSearchParams();
  const location = useLocation();
  const id = params.get('authorization_id');
  const situacao = useSituacaoDuasEtapas();
  const autorizacao = useAutorizacao(id);
  const labs = useLabsDoAssistente();
  const decidir = useDecidirAutorizacao(
    id ?? '',
    autorizacao.data?.tipo === 'pedir' ? autorizacao.data.clienteId : null,
  );

  if (!id) {
    return (
      <Moldura>
        <ErrorState
          titulo="Pedido de autorização incompleto"
          orientacao="Volte ao assistente e conecte o lab-manager de novo."
        />
      </Moldura>
    );
  }
  if (situacao.isLoading || autorizacao.isLoading) {
    return (
      <Moldura>
        <Carregando rotulo="Carregando o pedido de autorização…" />
      </Moldura>
    );
  }

  const seguranca = decidirConsentimento(situacao.data);
  if (seguranca.tipo !== 'pode') {
    return (
      <Moldura>
        <h1 className="text-titulo-secao font-semibold text-tinta">
          Antes, a verificação em duas etapas
        </h1>
        <p className="mt-3 text-texto text-tinta">
          Seu papel no laboratório exige a verificação em duas etapas para autorizar um assistente
          de IA. Assim o assistente recebe um acesso tão protegido quanto o seu.
        </p>
        <div className="mt-6">
          {seguranca.tipo === 'ativar-2fa' ? (
            <Link
              to="/perfil#seguranca"
              className="font-medium text-petroleo-link underline underline-offset-2"
            >
              Ativar a verificação em duas etapas
            </Link>
          ) : (
            <Link
              to="/entrar/verificacao"
              state={{ from: `${location.pathname}${location.search}`, confirmar: true }}
              className="font-medium text-petroleo-link underline underline-offset-2"
            >
              Confirmar com o código do aplicativo
            </Link>
          )}
        </div>
      </Moldura>
    );
  }

  if (autorizacao.isError) {
    return (
      <Moldura>
        <ErrorState
          titulo="Não foi possível abrir o pedido"
          erro={autorizacao.error}
          orientacao={mensagemParaUsuario(
            autorizacao.error,
            'Volte ao assistente e conecte o lab-manager de novo.',
          )}
        />
      </Moldura>
    );
  }

  const dados = autorizacao.data!;
  if (dados.tipo === 'redirecionar') {
    irPara(dados.url);
    return (
      <Moldura>
        <Carregando rotulo="Você já autorizou este assistente. Voltando…" />
      </Moldura>
    );
  }

  const desligados = (labs.data ?? []).filter((l) => !l.permitido);
  const ligados = (labs.data ?? []).filter((l) => l.permitido);

  const responder = (permitir: boolean) =>
    decidir.mutate(permitir, { onSuccess: (url) => irPara(url) });

  return (
    <Moldura>
      <h1 className="text-titulo-secao font-semibold text-tinta">
        <span className="dado">{dados.app}</span> quer acessar o lab-manager como você
      </h1>
      <p className="mt-2 text-texto-pequeno text-tinta-suave">
        Depois da decisão, você volta para{' '}
        <span className="dado">{dominioDoRetorno(dados.retorno)}</span>.
      </p>

      <h2 className="mt-6 text-texto font-semibold text-tinta">O assistente poderá</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {PODE.map((t) => (
          <li key={t} className="flex gap-2 text-texto text-tinta">
            <Check size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-petroleo" />
            {t}
          </li>
        ))}
      </ul>
      <h2 className="mt-5 text-texto font-semibold text-tinta">O assistente não poderá</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {NAO_PODE.map((t) => (
          <li key={t} className="flex gap-2 text-texto text-tinta">
            <X size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-atrasado-texto" />
            {t}
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-col gap-3">
        {labs.isSuccess && ligados.length === 0 ? (
          <Aviso tom="atencao" titulo="O assistente não verá nada por enquanto.">
            Nenhum dos seus laboratórios liberou assistentes de IA. Peça à coordenação para ligar.
          </Aviso>
        ) : null}
        {desligados.length > 0 && ligados.length > 0 ? (
          <Aviso tom="info" titulo="Laboratórios em que o assistente não verá nada">
            {desligados.map((l) => l.nome).join(', ')}. Peça à coordenação para ligar.
          </Aviso>
        ) : null}
        <Aviso tom="info">
          O que o assistente ler passa a seguir também os termos da empresa da IA. Planos gratuitos
          dessas IAs podem usar conversas para treinar modelos. Você pode revogar o acesso em Meu
          perfil → Assistentes de IA.
        </Aviso>
        {decidir.isError ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(decidir.error, 'Não foi possível registrar a decisão.')}
          </Aviso>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          variante="principal"
          carregando={decidir.isPending && decidir.variables === true}
          disabled={decidir.isPending}
          onClick={() => responder(true)}
        >
          Permitir
        </Button>
        <Button
          variante="secundario"
          carregando={decidir.isPending && decidir.variables === false}
          disabled={decidir.isPending}
          onClick={() => responder(false)}
        >
          Recusar
        </Button>
      </div>
    </Moldura>
  );
}
