// Fase 2B (H7): escolha da paleta (pessoal ou do laboratório), com amostras das três cores,
// "Sugerir paleta a partir da imagem" e o ajuste fino das três cores.
import { useState } from 'react';
import { Aviso, Button } from '../../components';
import { Sparkle } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import {
  PALETAS,
  PALETA_PADRAO,
  coresDaEscolha,
  type CoresDaPaleta,
  type EscolhaDePaleta,
} from '../../lib/paletas';
import { sugerirPaletaDaImagem, type Sugestao } from './sugerirPaleta';

type Opcao = {
  chave: string;
  nome: string;
  cores: CoresDaPaleta | null;
  escolha: EscolhaDePaleta | null;
};

function Amostras({ cores }: { cores: CoresDaPaleta | null }) {
  if (!cores) return null;
  return (
    <span aria-hidden="true" className="flex overflow-hidden rounded-selo border border-linha">
      <span className="h-6 w-8" style={{ background: cores.base }} />
      <span className="h-6 w-8" style={{ background: cores.principal }} />
      <span className="h-6 w-4" style={{ background: cores.destaque }} />
    </span>
  );
}

const chaveDe = (e: EscolhaDePaleta | null): string =>
  !e ? PALETA_PADRAO : e.tipo === 'pronta' ? e.id : e.tipo;

export function EscolherPaleta({
  nome,
  valor,
  onMudar,
  paletaDoLaboratorio,
  rotuloSugerir,
  imagemParaSugerir,
}: {
  /** Nome do grupo de rádio (único na página). */
  nome: string;
  valor: EscolhaDePaleta | null;
  onMudar: (e: EscolhaDePaleta | null) => void;
  /** Só na escolha pessoal: a paleta do laboratório, se houver. */
  paletaDoLaboratorio?: EscolhaDePaleta | null;
  rotuloSugerir: string;
  /** Imagem de onde sugerir (foto ou logo); null quando não há. */
  imagemParaSugerir: (() => Promise<Blob>) | null;
}) {
  const [sugestao, setSugestao] = useState<Sugestao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sugerindo, setSugerindo] = useState(false);
  const [ajustando, setAjustando] = useState(false);

  const opcoes: Opcao[] = PALETAS.map((p) => ({
    chave: p.id,
    nome: p.id === PALETA_PADRAO ? `${p.nome} (padrão)` : p.nome,
    cores: p,
    escolha: p.id === PALETA_PADRAO ? null : { tipo: 'pronta', id: p.id },
  }));
  if (paletaDoLaboratorio !== undefined && paletaDoLaboratorio !== null) {
    opcoes.push({
      chave: 'laboratorio',
      nome: 'Paleta do laboratório',
      cores: coresDaEscolha(paletaDoLaboratorio),
      escolha: { tipo: 'laboratorio' },
    });
  }
  if (valor?.tipo === 'propria') {
    opcoes.push({ chave: 'propria', nome: 'Própria', cores: valor, escolha: valor });
  }
  const atual = chaveDe(valor);

  const sugerir = async () => {
    if (!imagemParaSugerir) return;
    setErro(null);
    setSugerindo(true);
    try {
      setSugestao(await sugerirPaletaDaImagem(await imagemParaSugerir()));
    } catch (e) {
      setErro(mensagemParaUsuario(e, 'Não foi possível ler a imagem.'));
    } finally {
      setSugerindo(false);
    }
  };

  const propria = valor?.tipo === 'propria' ? valor : null;

  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-2 text-texto-pequeno font-medium text-tinta">Paleta</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {opcoes.map((o) => (
            <label
              key={o.chave}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-controle border px-3 py-2 focus-within:outline-2 focus-within:outline-foco ${
                atual === o.chave
                  ? 'border-petroleo bg-petroleo-tint'
                  : 'border-linha hover:bg-gelo-2'
              }`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name={nome}
                  value={o.chave}
                  checked={atual === o.chave}
                  onChange={() => onMudar(o.escolha)}
                  className="accent-petroleo"
                />
                <span className="text-texto-pequeno text-tinta">{o.nome}</span>
              </span>
              <Amostras cores={o.cores} />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <Button
          variante="secundario"
          icone={<Sparkle size={16} />}
          carregando={sugerindo}
          disabled={!imagemParaSugerir}
          onClick={() => void sugerir()}
        >
          {rotuloSugerir}
        </Button>
        {propria ? (
          <Button variante="discreto" onClick={() => setAjustando((v) => !v)}>
            {ajustando ? 'Fechar o ajuste' : 'Ajustar as cores'}
          </Button>
        ) : null}
      </div>
      {!imagemParaSugerir ? (
        <p className="text-texto-meta text-tinta-suave">
          Envie a imagem primeiro para pedir uma sugestão.
        </p>
      ) : null}
      {erro ? <Aviso tom="erro">{erro}</Aviso> : null}

      {sugestao?.ok ? (
        <div
          className="flex flex-col gap-3 rounded-controle border border-linha p-3"
          aria-live="polite"
        >
          <span className="flex items-center gap-3 text-texto-pequeno text-tinta">
            <Amostras cores={sugestao.cores} />
            Sugestão a partir da imagem
          </span>
          <span className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                onMudar({ tipo: 'propria', ...sugestao.cores });
                setSugestao(null);
              }}
            >
              Usar esta paleta
            </Button>
            <Button
              variante="secundario"
              onClick={() => {
                onMudar({ tipo: 'propria', ...sugestao.cores });
                setSugestao(null);
                setAjustando(true);
              }}
            >
              Ajustar
            </Button>
            <Button variante="discreto" onClick={() => setSugestao(null)}>
              Descartar
            </Button>
          </span>
        </div>
      ) : sugestao && !sugestao.ok ? (
        <Aviso tom="info">
          A imagem não tem cor aproveitável (parece em tons de cinza). A paleta pronta mais próxima
          é <strong>{sugestao.proxima.nome}</strong>.{' '}
          <button
            type="button"
            className="font-medium text-petroleo-link underline underline-offset-2"
            onClick={() => {
              onMudar({ tipo: 'pronta', id: sugestao.proxima.id });
              setSugestao(null);
            }}
          >
            Usar {sugestao.proxima.nome}
          </button>
        </Aviso>
      ) : null}

      {ajustando && propria ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {(['base', 'principal', 'destaque'] as const).map((campo) => (
            <label key={campo} className="flex items-center gap-2 text-texto-pequeno text-tinta">
              <input
                type="color"
                value={propria[campo].toLowerCase()}
                onChange={(e) => onMudar({ ...propria, [campo]: e.target.value })}
                className="h-11 w-14 cursor-pointer rounded-controle border border-linha-forte bg-gelo-superficie"
              />
              {campo === 'base'
                ? 'Base (60%)'
                : campo === 'principal'
                  ? 'Principal (30%)'
                  : 'Destaque (10%)'}
            </label>
          ))}
          <p className="text-texto-meta text-tinta-suave sm:col-span-3">
            O app ajusta a luminosidade para manter o texto legível nos temas claro e escuro.
          </p>
        </div>
      ) : null}
    </div>
  );
}
