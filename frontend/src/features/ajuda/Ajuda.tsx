// Fase 2B (H8): botão "?" ao lado do título de uma parte do app. Abre um painel curto (o que é,
// como usar e "Ver no manual"); no celular, como folha que sobe de baixo. Os textos ficam em
// textosDeAjuda.ts e só são carregados quando alguém abre. Não confundir com components/dica.ts,
// que é só o nome dos ícones.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Carregando, Dialog } from '../../components';
import { usePapeis } from '../../shell/navegacao';
import type { TextoDeAjuda } from './textosDeAjuda';
import { slug } from '../../lib/slug';

export function Ajuda({
  chave,
  nome,
  sobreFaixa = false,
}: {
  /** Chave em textosDeAjuda.ts. */
  chave: string;
  /** Nome da parte, para o rótulo "Ajuda: <nome>" e o título do painel. */
  nome: string;
  /** No cabeçalho escuro da página. */
  sobreFaixa?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Ajuda: ${nome}`}
        aria-haspopup="dialog"
        onClick={() => setAberto(true)}
        className={`inline-flex size-8 shrink-0 items-center justify-center rounded-pilula border text-texto-pequeno font-semibold align-middle focus-visible:outline-2 focus-visible:outline-offset-2 print:hidden ${
          sobreFaixa
            ? 'border-sobre-petroleo-suave text-sobre-petroleo hover:bg-sobre-petroleo/10 focus-visible:outline-pessego'
            : 'border-linha-forte text-tinta-suave hover:bg-gelo-2 hover:text-tinta focus-visible:outline-foco'
        }`}
      >
        <span aria-hidden="true">?</span>
      </button>
      {aberto ? <Painel chave={chave} nome={nome} onFechar={() => setAberto(false)} /> : null}
    </>
  );
}

function Painel({ chave, nome, onFechar }: { chave: string; nome: string; onFechar: () => void }) {
  const papeis = usePapeis();
  const [texto, setTexto] = useState<TextoDeAjuda | null | undefined>(undefined);
  const coordena = papeis.coordena || papeis.supervisiona;

  useEffect(() => {
    let vivo = true;
    void import('./textosDeAjuda').then((m) => {
      if (vivo) setTexto(m.textoPara(chave, coordena));
    });
    return () => {
      vivo = false;
    };
  }, [chave, coordena]);

  return (
    <Dialog aberto onFechar={onFechar} titulo={nome} largura="estreita" folha>
      {texto === undefined ? (
        <Carregando rotulo="Carregando a ajuda…" linhas={3} />
      ) : texto === null ? (
        <p className="text-texto text-tinta-suave">Ainda não há ajuda para esta parte.</p>
      ) : (
        <div className="flex flex-col gap-4 text-texto text-tinta">
          <section>
            <h3 className="text-texto-pequeno font-semibold text-tinta-suave">O que é</h3>
            <p className="mt-1">{texto.oQueE}</p>
          </section>
          <section>
            <h3 className="text-texto-pequeno font-semibold text-tinta-suave">Como usar</h3>
            <ol className="mt-1 flex list-decimal flex-col gap-1 pl-5">
              {texto.comoUsar.map((passo) => (
                <li key={passo}>{passo}</li>
              ))}
            </ol>
          </section>
          <Link
            to={`/ajuda?manual=${texto.manual.id}#${slug(texto.manual.secao)}`}
            onClick={onFechar}
            className="inline-flex min-h-11 items-center self-start font-medium text-petroleo-link underline underline-offset-2"
          >
            Ver no manual
          </Link>
        </div>
      )}
    </Dialog>
  );
}

/** Marca uma chave de ajuda usada fora do JSX (o teste confere que ela existe nos textos). */
export const chaveDeAjuda = (chave: string) => chave;
