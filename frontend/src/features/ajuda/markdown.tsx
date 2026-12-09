import { Fragment, type ReactNode } from 'react';
import { TAMANHO_DAS_IMAGENS } from './manuais/imagens';

/**
 * Leitor do pequeno Markdown dos manuais (o texto é nosso, versionado no app): títulos ## e ###,
 * parágrafos, listas (numeradas e com marcador, com um nível de sublista recuado 4 espaços),
 * tabelas, **negrito**, *itálico* e imagens. Uma imagem seguida de uma linha em itálico vira
 * figura com legenda. Gera elementos React, nunca HTML cru.
 */

export interface SecaoDoManual {
  id: string;
  titulo: string;
}

export function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** **negrito** e *itálico* dentro de uma linha. */
function emLinha(texto: string, chave: string): ReactNode[] {
  const partes: ReactNode[] = [];
  // *itálico* e _itálico_ (o Prettier reescreve o primeiro no segundo).
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|(?<!\w)_(.+?)_(?!\w)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    if (m[1] !== undefined)
      partes.push(
        <strong key={`${chave}-${i++}`} className="font-semibold text-tinta">
          {m[1]}
        </strong>,
      );
    else partes.push(<em key={`${chave}-${i++}`}>{m[2] ?? m[3]}</em>);
    ultimo = re.lastIndex;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

const IMAGEM = /^!\[(.*)\]\((\/manuais\/[\w.-]+)\)$/;
const LEGENDA = /^[*_](.+)[*_]$/;
const ITEM = /^(\s*)(\d+\.|-)\s+(.*)$/;

interface Item {
  texto: string;
  filhos: Item[];
}

function Lista({ itens, ordenada, chave }: { itens: Item[]; ordenada: boolean; chave: string }) {
  const Tag = ordenada ? 'ol' : 'ul';
  return (
    <Tag className={`flex flex-col gap-1.5 pl-6 ${ordenada ? 'list-decimal' : 'list-disc'}`}>
      {itens.map((it, i) => (
        <li key={`${chave}-${i}`} className="pl-1">
          {emLinha(it.texto, `${chave}-${i}`)}
          {it.filhos.length ? (
            <div className="mt-1.5">
              <Lista itens={it.filhos} ordenada={false} chave={`${chave}-${i}-f`} />
            </div>
          ) : null}
        </li>
      ))}
    </Tag>
  );
}

function Figura({ alt, src, legenda }: { alt: string; src: string; legenda?: string }) {
  const nome = src.split('/').pop() ?? '';
  const [largura, altura] = TAMANHO_DAS_IMAGENS[nome] ?? [1280, 860];
  const celular = largura < 700;
  return (
    <figure className="flex flex-col gap-2">
      <img
        src={src}
        alt={alt}
        width={largura}
        height={altura}
        loading="lazy"
        decoding="async"
        className={`h-auto rounded-painel border border-linha bg-gelo-superficie ${celular ? 'w-full max-w-xs' : 'w-full'}`}
      />
      {legenda ? (
        <figcaption className="text-texto-pequeno text-tinta-suave">
          {emLinha(legenda, src)}
        </figcaption>
      ) : null}
    </figure>
  );
}

function Tabela({ linhas, chave }: { linhas: string[]; chave: string }) {
  const celulas = (l: string) =>
    l
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
  const [cabeca = [], , ...corpo] = linhas.map(celulas);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-texto-pequeno">
        <thead>
          <tr>
            {cabeca.map((c, i) => (
              <th
                key={i}
                scope="col"
                className="border-b border-linha-forte px-3 py-2 text-left font-semibold text-tinta"
              >
                {emLinha(c, `${chave}-h${i}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {corpo.map((linha, i) => (
            <tr key={i} className="align-top">
              {linha.map((c, j) => (
                <td key={j} className="border-b border-linha px-3 py-2 text-tinta">
                  {emLinha(c, `${chave}-${i}-${j}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Lê o manual e devolve os blocos e as seções (os títulos ##) para o sumário. */
export function lerManual(texto: string): { blocos: ReactNode; secoes: SecaoDoManual[] } {
  const linhas = texto.replace(/\r\n/g, '\n').split('\n');
  const blocos: ReactNode[] = [];
  const secoes: SecaoDoManual[] = [];
  let i = 0;
  let n = 0;
  const chave = () => `b${n++}`;

  while (i < linhas.length) {
    const linha = linhas[i] ?? '';
    if (!linha.trim()) {
      i++;
      continue;
    }
    if (linha.startsWith('## ')) {
      const titulo = linha.slice(3).trim();
      const id = slug(titulo);
      secoes.push({ id, titulo });
      blocos.push(
        <h2
          key={chave()}
          id={id}
          className="mt-6 scroll-mt-20 border-t border-linha pt-8 font-serif text-titulo-secao font-semibold text-balance text-tinta"
        >
          {titulo}
        </h2>,
      );
      i++;
      continue;
    }
    if (linha.startsWith('### ')) {
      const titulo = linha.slice(4).trim();
      blocos.push(
        <h3
          key={chave()}
          id={slug(titulo)}
          className="mt-2 scroll-mt-20 text-texto font-bold text-tinta"
        >
          {titulo}
        </h3>,
      );
      i++;
      continue;
    }
    const img = IMAGEM.exec(linha.trim());
    if (img) {
      const proxima = (linhas[i + 1] ?? '').trim();
      const leg = LEGENDA.exec(proxima);
      blocos.push(
        <Figura
          key={chave()}
          alt={img[1] ?? ''}
          src={img[2] ?? ''}
          legenda={leg ? leg[1] : undefined}
        />,
      );
      i += leg ? 2 : 1;
      continue;
    }
    if (linha.startsWith('|')) {
      const tabela: string[] = [];
      while (i < linhas.length && (linhas[i] ?? '').startsWith('|')) tabela.push(linhas[i++] ?? '');
      blocos.push(<Tabela key={chave()} linhas={tabela} chave={`t${n}`} />);
      continue;
    }
    const item = ITEM.exec(linha);
    if (item && !(item[1] ?? '').length) {
      const ordenada = /\d/.test(item[2] ?? '');
      const itens: Item[] = [];
      while (i < linhas.length) {
        const m = ITEM.exec(linhas[i] ?? '');
        if (!m) break;
        const recuo = (m[1] ?? '').length;
        if (recuo === 0) itens.push({ texto: m[3] ?? '', filhos: [] });
        else itens.at(-1)?.filhos.push({ texto: m[3] ?? '', filhos: [] });
        i++;
      }
      blocos.push(<Lista key={chave()} itens={itens} ordenada={ordenada} chave={`l${n}`} />);
      continue;
    }
    // Parágrafo: linhas seguidas até uma linha em branco ou outro bloco.
    const paragrafo: string[] = [];
    while (i < linhas.length) {
      const l = linhas[i] ?? '';
      if (
        !l.trim() ||
        l.startsWith('#') ||
        l.startsWith('|') ||
        IMAGEM.test(l.trim()) ||
        ITEM.test(l)
      )
        break;
      paragrafo.push(l.trim());
      i++;
    }
    const k = chave();
    blocos.push(
      <p key={k} className="text-pretty">
        {emLinha(paragrafo.join(' '), k)}
      </p>,
    );
  }
  return { blocos: <Fragment>{blocos}</Fragment>, secoes };
}
