import { useEffect, useMemo } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Logo, Pagina, Tabs } from '../../components';
import { classesDeBotao } from '../../components/estilos';
import { DownloadSimple } from '../../components/icones';
import { usePapeis } from '../../shell/navegacao';
import { useAuth } from '../auth/AuthContext';
import { lerManual } from './markdown';
import textoBolsista from './manuais/bolsista.md?raw';
import textoCoordenacao from './manuais/coordenacao.md?raw';

type IdDoManual = 'bolsista' | 'coordenacao';

const MANUAIS: Record<IdDoManual, { titulo: string; aba: string; texto: string; pdf: string }> = {
  bolsista: {
    titulo: 'Manual do bolsista',
    aba: 'Bolsista',
    texto: textoBolsista,
    pdf: '/manuais/manual-do-bolsista.pdf',
  },
  coordenacao: {
    titulo: 'Manual da coordenação do laboratório',
    aba: 'Coordenação',
    texto: textoCoordenacao,
    pdf: '/manuais/manual-da-coordenacao.pdf',
  },
};

/**
 * Ajuda: os dois manuais (bolsista e coordenação) para ler no app ou baixar em PDF. Abre sem
 * login, para quem ainda vai criar a conta pelo convite; com a sessão aberta, fica dentro do app.
 * `?manual=` escolhe o manual (e fica no link copiado); sem ele, abre o do papel da pessoa.
 */
export function AjudaPage() {
  const { user } = useAuth();
  const papeis = usePapeis();
  const [busca, setBusca] = useSearchParams();
  const escolhido = busca.get('manual');
  const doPapel: IdDoManual = papeis.coordena || papeis.supervisiona ? 'coordenacao' : 'bolsista';
  const id: IdDoManual =
    escolhido === 'bolsista' || escolhido === 'coordenacao' ? escolhido : doPapel;
  const manual = MANUAIS[id];
  const { blocos, secoes } = useMemo(() => lerManual(manual.texto), [manual.texto]);
  // Com sessão, espera saber o papel antes de escolher o manual: sem isso, a coordenação via o
  // manual do bolsista por um instante e a página trocava inteira.
  const esperandoPapel = Boolean(user) && !escolhido && papeis.carregando;
  // Fase 2B (H8): "Ver no manual" chega com #seção; rola até ela quando o manual aparece.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash || esperandoPapel) return;
    const alvo = document.getElementById(decodeURIComponent(hash.slice(1)));
    alvo?.scrollIntoView({ block: 'start' });
  }, [hash, esperandoPapel, id]);

  return (
    <>
      {user ? null : (
        <div className="flex h-14 items-center justify-between bg-faixa-escura px-4 text-sobre-petroleo print:hidden lg:px-8">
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
        titulo="Ajuda"
        tituloDaAba={manual.titulo}
        contexto="Manuais de uso do lab-manager, passo a passo e com as telas do app."
        atalhos={
          <a
            href={manual.pdf}
            download
            className={classesDeBotao({
              variante: 'secundario',
              sobreFaixa: true,
              className: 'print:hidden',
            })}
          >
            <DownloadSimple size={16} aria-hidden="true" />
            Baixar PDF
          </a>
        }
      >
        {esperandoPapel ? null : (
          <Tabs
            rotulo="Manuais"
            idBase="manual"
            ativa={id}
            onMudar={(novo) => setBusca({ manual: novo }, { replace: true })}
            abas={[
              { id: 'bolsista', rotulo: MANUAIS.bolsista.aba },
              { id: 'coordenacao', rotulo: MANUAIS.coordenacao.aba },
            ]}
          >
            <div className="mt-6 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
              <nav
                aria-label="Sumário do manual"
                className="mb-8 print:hidden lg:sticky lg:top-8 lg:mb-0 lg:self-start"
              >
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
              <article className="medida flex flex-col gap-4 text-texto leading-relaxed text-tinta">
                <h2 className="font-serif text-titulo-pagina font-semibold text-balance text-tinta">
                  {manual.titulo}
                </h2>
                {blocos}
              </article>
            </div>
          </Tabs>
        )}
      </Pagina>
    </>
  );
}
