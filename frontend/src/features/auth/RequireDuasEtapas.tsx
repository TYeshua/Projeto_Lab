import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Aviso, Carregando, Data, Pagina } from '../../components';
import { decidirDuasEtapas, ROTULO_MOTIVO } from '../../lib/duasEtapas';
import { CadastroDuasEtapas } from './CadastroDuasEtapas';
import { useSituacaoDuasEtapas } from './duasEtapasApi';

/**
 * Fase 2A (A4): coordenação, vice e (depois da carência) administração da plataforma só entram
 * com a verificação em duas etapas ativa. O banco já nega a gestão sem aal2; esta guarda mostra
 * o cadastro em vez de telas vazias. Se a consulta falhar, segue: o banco continua negando.
 */
export function RequireDuasEtapas({ children }: { children: ReactNode }) {
  const situacao = useSituacaoDuasEtapas();
  const { pathname } = useLocation();
  // Do início do cadastro até "Concluir": os códigos de recuperação ficam na tela mesmo depois
  // de a situação passar a mostrar o fator ativo.
  const [emCadastro, setEmCadastro] = useState(false);

  if (situacao.isLoading) {
    return <Carregando forma="pagina" rotulo="Verificando a segurança da conta…" />;
  }

  const decisao = decidirDuasEtapas(situacao.data);

  if (decisao.tipo === 'exigir-cadastro' || emCadastro) {
    const motivos = (situacao.data?.reasons ?? []).map((m) => ROTULO_MOTIVO[m]).join(' e ');
    return (
      <Pagina
        titulo="Ative a verificação em duas etapas"
        largura="estreita"
        contexto={`Quem tem papel de ${motivos} precisa confirmar a entrada com um código do celular, além da senha.`}
      >
        <p className="medida mb-6 text-texto text-tinta">
          Assim, uma senha vazada não basta para abrir os planos, relatórios e dados dos membros do
          laboratório. O cadastro leva cerca de 2 minutos.
        </p>
        <CadastroDuasEtapas
          rotuloIniciar="Começar o cadastro"
          onIniciar={() => setEmCadastro(true)}
          onConcluir={() => {
            setEmCadastro(false);
            void situacao.refetch();
          }}
        />
      </Pagina>
    );
  }

  if (decisao.tipo === 'lembrar' && !pathname.startsWith('/perfil')) {
    return (
      <>
        <div className="px-pagina pt-4">
          <Aviso tom="atencao" titulo="Ative a verificação em duas etapas.">
            Até <Data valor={decisao.ate} />, o painel da plataforma abre só com a senha. Depois,
            exige o código do aplicativo.{' '}
            <Link
              to="/perfil#seguranca"
              className="font-medium text-petroleo-link underline underline-offset-2"
            >
              Ativar agora
            </Link>
          </Aviso>
        </div>
        {children}
      </>
    );
  }

  return <>{children}</>;
}
