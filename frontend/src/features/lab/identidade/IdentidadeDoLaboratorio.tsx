// Fase 2B (H6): coordenação e vice trocam o logo e o banner do laboratório. A imagem é
// recortada no navegador (arrastar, zoom ou setas do teclado) e convertida para WebP antes de
// ir ao Storage.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Aviso, Button, Dialog, Section, useToast } from '../../../components';
import { Camera } from '../../../components/icones';
import { mensagemParaUsuario } from '../../../lib/db';
import {
  gerarWebp,
  useIdentidadeDoLab,
  useRemoverImagemDoLab,
  useTrocarImagemDoLab,
} from './identidadeApi';
import { BannerDoLab } from './MarcaDoLab';
import {
  ENQUADRAMENTO_INICIAL,
  PROPORCAO,
  ZOOM_MAXIMO,
  estiloDaPrevia,
  mover,
  type Enquadramento,
  type TipoDeImagem,
} from './recorte';

const ROTULO: Record<TipoDeImagem, string> = { logo: 'logo', banner: 'banner' };
const ACEITOS = 'image/jpeg,image/png,image/webp';

/** Banner do laboratório no topo da página (todos que abrem a página veem). */
export function CabecalhoDoLaboratorio({ labId }: { labId: string }) {
  const identidade = useIdentidadeDoLab(labId);
  if (!identidade.data) return null;
  return <BannerDoLab lab={identidade.data} />;
}

/** Seção da coordenação: trocar e tirar o logo e o banner. */
export function IdentidadeDoLaboratorio({ labId }: { labId: string }) {
  const identidade = useIdentidadeDoLab(labId);
  const l = identidade.data;
  return (
    <Section
      titulo="Logo e banner"
      descricao="Aparecem no topo desta página, no seletor de laboratório, no convite, no relatório geral e nos e-mails. O logo é quadrado e aparece redondo; o banner tem formato 4:1 (por exemplo, 1584 × 396)."
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        <TrocarImagem labId={labId} tipo="logo" tem={Boolean(l?.logo_path)} />
        <TrocarImagem labId={labId} tipo="banner" tem={Boolean(l?.banner_path)} />
      </div>
    </Section>
  );
}

function TrocarImagem({ labId, tipo, tem }: { labId: string; tipo: TipoDeImagem; tem: boolean }) {
  const toast = useToast();
  const remover = useRemoverImagemDoLab(labId, tipo);
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variante="secundario"
        icone={<Camera size={16} />}
        onClick={() => entrada.current?.click()}
      >
        {tem ? `Trocar ${ROTULO[tipo]}` : `Enviar ${ROTULO[tipo]}`}
      </Button>
      {tem ? (
        <Button
          variante="discreto"
          carregando={remover.isPending}
          onClick={() =>
            remover.mutate(undefined, {
              onSuccess: () =>
                toast.mostrar(tipo === 'logo' ? 'Logo removido.' : 'Banner removido.'),
              onError: (e) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível remover.')),
            })
          }
        >
          Remover {ROTULO[tipo]}
        </Button>
      ) : null}
      <input
        ref={entrada}
        type="file"
        accept={ACEITOS}
        className="sr-only"
        tabIndex={-1}
        aria-label={`Escolher a imagem do ${ROTULO[tipo]}`}
        onChange={(e) => {
          const escolhido = e.target.files?.[0] ?? null;
          e.target.value = '';
          if (!escolhido) return;
          if (!ACEITOS.split(',').includes(escolhido.type)) {
            toast.mostrar('Escolha uma imagem JPG, PNG ou WebP.');
            return;
          }
          setArquivo(escolhido);
        }}
      />
      {arquivo ? (
        <Recortar labId={labId} tipo={tipo} arquivo={arquivo} onFechar={() => setArquivo(null)} />
      ) : null}
    </div>
  );
}

function Recortar({
  labId,
  tipo,
  arquivo,
  onFechar,
}: {
  labId: string;
  tipo: TipoDeImagem;
  arquivo: File;
  onFechar: () => void;
}) {
  const toast = useToast();
  const trocar = useTrocarImagemDoLab(labId, tipo);
  const proporcao = PROPORCAO[tipo];
  const [url, setUrl] = useState<string | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [e, setE] = useState<Enquadramento>(ENQUADRAMENTO_INICIAL);
  const [largura, setLargura] = useState(0);
  const moldura = useRef<HTMLDivElement>(null);
  const arraste = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(arquivo);
    const i = new Image();
    i.onload = () => {
      setUrl(u);
      setImg(i);
    };
    i.onerror = () => setErro('Não foi possível abrir esta imagem. Tente outra.');
    i.src = u;
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);

  useEffect(() => {
    const el = moldura.current;
    if (!el) return;
    const medir = () => setLargura(el.getBoundingClientRect().width);
    medir();
    const obs = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    obs?.observe(el);
    return () => obs?.disconnect();
  }, [img]);

  const andar = (dx: number, dy: number) => {
    if (!img) return;
    setE((atual) => mover(atual, dx, dy, largura, img.naturalWidth, img.naturalHeight, proporcao));
  };

  const teclas = (ev: KeyboardEvent<HTMLDivElement>) => {
    const passo = ev.shiftKey ? 40 : 10;
    const mapa: Record<string, [number, number]> = {
      ArrowLeft: [passo, 0],
      ArrowRight: [-passo, 0],
      ArrowUp: [0, passo],
      ArrowDown: [0, -passo],
    };
    const d = mapa[ev.key];
    if (!d) return;
    ev.preventDefault();
    andar(d[0], d[1]);
  };

  const salvar = async () => {
    if (!img) return;
    try {
      const webp = await gerarWebp(img, tipo, e);
      await trocar.mutateAsync(webp);
      toast.mostrar(tipo === 'logo' ? 'Logo atualizado.' : 'Banner atualizado.');
      onFechar();
    } catch (err) {
      setErro(mensagemParaUsuario(err, 'Não foi possível salvar a imagem. Tente de novo.'));
    }
  };

  const previa =
    img && largura > 0
      ? estiloDaPrevia(img.naturalWidth, img.naturalHeight, proporcao, e, largura)
      : null;

  return (
    <Dialog
      aberto
      onFechar={onFechar}
      titulo={tipo === 'logo' ? 'Ajustar o logo' : 'Ajustar o banner'}
      descricao="Arraste a imagem ou use as setas do teclado para posicionar. O zoom aproxima."
      largura={tipo === 'banner' ? 'larga' : 'media'}
      rodape={
        <span className="flex justify-end gap-2">
          <Button variante="discreto" onClick={onFechar}>
            Cancelar
          </Button>
          <Button carregando={trocar.isPending} disabled={!img} onClick={() => void salvar()}>
            Salvar {ROTULO[tipo]}
          </Button>
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          ref={moldura}
          role="group"
          tabIndex={0}
          aria-label={`Recorte do ${ROTULO[tipo]}. Use as setas para mover a imagem.`}
          onKeyDown={teclas}
          onPointerDown={(ev: PointerEvent<HTMLDivElement>) => {
            ev.currentTarget.setPointerCapture?.(ev.pointerId);
            arraste.current = { x: ev.clientX, y: ev.clientY };
          }}
          onPointerMove={(ev) => {
            if (!arraste.current) return;
            andar(ev.clientX - arraste.current.x, ev.clientY - arraste.current.y);
            arraste.current = { x: ev.clientX, y: ev.clientY };
          }}
          onPointerUp={() => (arraste.current = null)}
          onPointerCancel={() => (arraste.current = null)}
          className={`relative w-full cursor-grab touch-none overflow-hidden rounded-controle bg-gelo-3 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco active:cursor-grabbing ${
            tipo === 'logo' ? 'mx-auto aspect-square max-w-72' : 'aspect-[4/1]'
          }`}
        >
          {url && previa ? (
            <img
              src={url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                width: previa.largura,
                height: previa.altura,
                left: previa.esquerda,
                top: previa.topo,
              }}
            />
          ) : null}
          {tipo === 'logo' ? (
            // O logo aparece redondo: o círculo mostra o que fica visível.
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-pilula ring-[999px] ring-tinta/40"
            />
          ) : null}
        </div>
        <label className="flex items-center gap-3 text-texto-pequeno font-medium text-tinta">
          Zoom
          <input
            type="range"
            min={1}
            max={ZOOM_MAXIMO}
            step={0.01}
            value={e.zoom}
            onChange={(ev) => setE((atual) => ({ ...atual, zoom: Number(ev.target.value) }))}
            className="min-h-11 flex-1 accent-petroleo"
          />
        </label>
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      </div>
    </Dialog>
  );
}
