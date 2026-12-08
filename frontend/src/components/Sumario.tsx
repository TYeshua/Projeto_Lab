import { useEffect, useState, type MouseEvent } from 'react';
import { movimentoReduzido } from '../lib/movimento';

export interface ItemDoSumario {
  /** id do elemento da página (o título da seção). */
  id: string;
  rotulo: string;
}

export interface GrupoDoSumario {
  rotulo: string;
  itens: ItemDoSumario[];
}

// Geometria dos galhos (px): altura da linha, x do tronco, raio da curva e onde o texto começa.
const LINHA = 32;
const RESPIRO = 4;
const TRONCO = 7;
const RAIO = 8;
const RECUO = 26;
const FIM = RECUO - 6;

const meio = (k: number) => RESPIRO + k * LINHA + LINHA / 2;
const galho = (k: number) =>
  `M ${TRONCO} ${meio(k) - RAIO} A ${RAIO} ${RAIO} 0 0 0 ${TRONCO + RAIO} ${meio(k)} H ${FIM}`;
const caminho = (k: number) =>
  `M ${TRONCO} 0 V ${meio(k) - RAIO} A ${RAIO} ${RAIO} 0 0 0 ${TRONCO + RAIO} ${meio(k)} H ${FIM}`;
const comprimento = (k: number) => meio(k) - RAIO + (Math.PI * RAIO) / 2 + (FIM - TRONCO - RAIO);

/**
 * Sumário "nesta página" em galhos (o BranchedMenu): cada grupo tem um tronco e um galho
 * curvo por seção; a seção em que a leitura está ganha um traço que corre do topo do tronco
 * até o galho dela, e o traço acompanha a rolagem. Só mostra as seções que existem na página.
 * Clicar rola até a seção e põe o foco no título dela.
 */
export function Sumario({
  grupos,
  rotulo = 'Nesta página',
}: {
  grupos: GrupoDoSumario[];
  rotulo?: string;
}) {
  const chave = grupos.flatMap((g) => g.itens.map((i) => i.id)).join('|');
  const [presentes, setPresentes] = useState<Set<string>>(new Set());
  const [ativo, setAtivo] = useState<string | null>(null);

  // Quais seções existem (e têm conteúdo). Seções chegam depois (dados carregando), então a
  // conferência se repete quando a página muda de tamanho.
  useEffect(() => {
    const ids = chave.split('|').filter(Boolean);
    let ultima = '';
    const conferir = () => {
      const agora = ids.filter((id) => (document.getElementById(id)?.offsetHeight ?? 0) > 0);
      if (agora.join('|') === ultima) return;
      ultima = agora.join('|');
      setPresentes(new Set(agora));
    };
    conferir();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(conferir);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, [chave]);

  // Qual está sendo lida: a primeira seção dentro da faixa de leitura (no topo da página, antes
  // de qualquer rolagem, a primeira seção).
  const chavePresentes = [...presentes].join('|');
  useEffect(() => {
    const ids = chavePresentes.split('|').filter(Boolean);
    if (typeof IntersectionObserver === 'undefined' || ids.length === 0) return;
    const visiveis = new Set<string>();
    const io = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) visiveis.add(e.target.id);
          else visiveis.delete(e.target.id);
        }
        const primeiro = ids.find((id) => visiveis.has(id));
        if (primeiro) setAtivo(primeiro);
      },
      // A faixa de leitura: do primeiro quinto até um terço da tela.
      { rootMargin: '-20% 0px -66% 0px' },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [chavePresentes]);

  const lida = ativo && presentes.has(ativo) ? ativo : ([...presentes][0] ?? null);

  const ir = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    const alvo = document.getElementById(id);
    if (!alvo) return;
    e.preventDefault();
    if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
    alvo.scrollIntoView({ behavior: movimentoReduzido() ? 'auto' : 'smooth', block: 'start' });
    alvo.focus({ preventScroll: true });
    setAtivo(id);
  };

  const visiveis = grupos
    .map((g) => ({ ...g, itens: g.itens.filter((i) => presentes.has(i.id)) }))
    .filter((g) => g.itens.length > 0);
  if (visiveis.length === 0) return null;

  return (
    <nav aria-label={rotulo} className="flex flex-col gap-4 text-texto-pequeno">
      <p className="text-texto-meta font-medium text-tinta-suave">{rotulo}</p>
      {visiveis.map((g) => {
        const temAtivo = g.itens.some((i) => i.id === lida);
        const altura = RESPIRO * 2 + g.itens.length * LINHA;
        return (
          <div key={g.rotulo} className="flex flex-col">
            <p
              className={`pb-1 font-medium transition-colors duration-[var(--duracao-media)] ${
                temAtivo ? 'text-tinta' : 'text-tinta-suave'
              }`}
            >
              {g.rotulo}
            </p>
            <div className="relative" style={{ height: altura }}>
              <svg
                aria-hidden="true"
                width={RECUO}
                height={altura}
                className="pointer-events-none absolute top-0 left-0 overflow-visible"
              >
                <g className="fill-none stroke-linha-forte" strokeWidth={1.5} strokeLinecap="round">
                  <path d={`M ${TRONCO} 0 V ${meio(g.itens.length - 1) - RAIO}`} />
                  {g.itens.map((item, k) => (
                    <path key={item.id} d={galho(k)} />
                  ))}
                </g>
                {/* O traço da seção ativa corre do topo do tronco até o galho dela. */}
                <g className="fill-none stroke-petroleo" strokeWidth={1.5} strokeLinecap="round">
                  {g.itens.map((item, k) => (
                    <path
                      key={item.id}
                      d={caminho(k)}
                      strokeDasharray={comprimento(k)}
                      strokeDashoffset={item.id === lida ? 0 : comprimento(k)}
                      className="transition-[stroke-dashoffset] duration-[400ms] ease-saida"
                    />
                  ))}
                </g>
              </svg>
              <ul className="flex flex-col py-1" style={{ paddingLeft: RECUO }}>
                {g.itens.map((item) => {
                  const atual = item.id === lida;
                  return (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        onClick={(e) => ir(e, item.id)}
                        aria-current={atual ? 'location' : undefined}
                        className={`block h-8 truncate rounded-controle px-1.5 leading-8 transition-colors duration-[var(--duracao-media)] focus-visible:outline-foco ${
                          atual ? 'font-medium text-tinta' : 'text-tinta-suave hover:text-tinta'
                        }`}
                      >
                        {item.rotulo}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
