import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo, Pagina, Panel } from '../../components';
import { useAuth } from '../auth/AuthContext';
import { CURRENT_TERMS_VERSION } from './termsConfig';

export interface SecaoDoDocumento {
  id: string;
  titulo: string;
  conteudo: ReactNode;
}

const LINK = 'font-medium text-petroleo-link underline underline-offset-2';

export function LinkDoDocumento({ para, children }: { para: string; children: ReactNode }) {
  return (
    <Link to={para} className={LINK}>
      {children}
    </Link>
  );
}

/**
 * Leitura de documento (termos e privacidade): títulos em Serif, no máximo 68 caracteres por
 * linha, sumário fixo à esquerda no desktop e a versão em Mono. Sem sessão, uma barra
 * simples com a marca e o caminho para entrar.
 */
export function DocumentoLegal({ titulo, secoes }: { titulo: string; secoes: SecaoDoDocumento[] }) {
  const { user } = useAuth();
  return (
    <>
      {user ? null : (
        <div className="flex h-14 items-center justify-between bg-faixa-escura px-4 text-sobre-petroleo lg:px-8">
          <Link
            to="/entrar"
            aria-label="lab-manager, ir para a entrada"
            className="rounded-controle focus-visible:outline-pessego"
          >
            <Logo />
          </Link>
          <Link
            to="/entrar"
            className="rounded-controle px-3 py-2 text-texto-pequeno font-medium hover:underline focus-visible:outline-pessego"
          >
            Entrar
          </Link>
        </div>
      )}
      <Pagina
        titulo={titulo}
        contexto={
          <>
            versão <span className="dado text-sobre-petroleo">{CURRENT_TERMS_VERSION}</span>
          </>
        }
      >
        <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
          <nav aria-label="Sumário" className="mb-8 lg:sticky lg:top-8 lg:mb-0 lg:self-start">
            <h2 className="mb-2 text-texto-pequeno font-semibold text-tinta">Sumário</h2>
            <ol className="flex flex-col gap-1 border-l border-linha text-texto-pequeno">
              {secoes.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="-ml-px block border-l-2 border-transparent py-1 pl-3 text-tinta-suave hover:border-petroleo hover:text-tinta"
                  >
                    {s.titulo}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="medida">
            <Panel as="div" className="mb-8 text-texto-pequeno text-tinta-suave">
              <p>Modelo inicial, a ser revisado pela coordenação do laboratório.</p>
            </Panel>
            <div className="flex flex-col gap-8 text-texto leading-relaxed text-tinta">
              {secoes.map((s) => (
                <section
                  key={s.id}
                  id={s.id}
                  aria-labelledby={`${s.id}-titulo`}
                  className="scroll-mt-20"
                >
                  <h2
                    id={`${s.id}-titulo`}
                    className="font-serif text-titulo-secao font-semibold text-tinta"
                  >
                    {s.titulo}
                  </h2>
                  <div className="mt-2 flex flex-col gap-3">{s.conteudo}</div>
                </section>
              ))}
            </div>
          </div>
        </div>
      </Pagina>
    </>
  );
}
