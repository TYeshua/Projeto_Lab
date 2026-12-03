import { useEffect, useRef, useState } from 'react';
import { Button, IconButton } from '../../components';
import { ArrowLeft, ArrowRight } from '../../components/icones';
import { useClasseDeTela } from '../../components/useClasseDeTela';
import type { ReportEvidenceRow } from '../../types/domain';
import { createSignedEvidenceUrl } from './reportApi';

interface LoadedGalleryImage {
  id: string;
  storagePath: string;
  caption: string | null;
  url: string | null;
  error: string | null;
}

export interface ImageGalleryProps {
  evidences: readonly ReportEvidenceRow[];
  resolveUrl?: (storagePath: string) => Promise<string>;
}

/**
 * Galeria de imagens de evidência carregadas exclusivamente via URL assinada (1 hora),
 * com diálogo modal acessível (fecha com Esc, foco preso e devolvido ao botão de origem).
 */
export function ImageGallery({
  evidences,
  resolveUrl = createSignedEvidenceUrl,
}: ImageGalleryProps) {
  const imageEvidences = evidences.filter((e) => e.type === 'IMAGE' && Boolean(e.storage_path));
  const [items, setItems] = useState<LoadedGalleryImage[]>([]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  // No celular (em pé ou deitado) a imagem abre em tela cheia (Fase 1E, seção 6.5).
  const classe = useClasseDeTela();
  const telaCheia = classe === 'compacta' || classe === 'baixa';
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const keySignature = imageEvidences.map((e) => `${e.id}:${e.storage_path}`).join('|');

  useEffect(() => {
    if (imageEvidences.length === 0) {
      return;
    }

    let active = true;

    void Promise.all(
      imageEvidences.map(async (ev): Promise<LoadedGalleryImage> => {
        const path = ev.storage_path as string;
        try {
          const url = await resolveUrl(path);
          return { id: ev.id, storagePath: path, caption: ev.caption, url, error: null };
        } catch {
          return {
            id: ev.id,
            storagePath: path,
            caption: ev.caption,
            url: null,
            error:
              'Não foi possível carregar esta imagem. Recarregue a página para tentar de novo.',
          };
        }
      }),
    ).then((loaded) => {
      if (active) setItems(loaded);
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keySignature, resolveUrl]);

  useEffect(() => {
    if (activeIndex === null) return;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setActiveIndex(null);
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      triggerRef.current?.focus();
    };
  }, [activeIndex]);

  if (imageEvidences.length === 0) return null;

  const displayItems: LoadedGalleryImage[] =
    items.length === imageEvidences.length
      ? items
      : imageEvidences.map((ev) => ({
          id: ev.id,
          storagePath: ev.storage_path as string,
          caption: ev.caption,
          url: null,
          error: null,
        }));

  const activeItem = activeIndex !== null ? (displayItems[activeIndex] ?? null) : null;
  const anterior = () =>
    setActiveIndex((prev) =>
      prev === null ? 0 : (prev - 1 + displayItems.length) % displayItems.length,
    );
  const proxima = () =>
    setActiveIndex((prev) => (prev === null ? 0 : (prev + 1) % displayItems.length));

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {displayItems.map((item, index) => (
          <figure
            key={item.id}
            className="flex flex-col overflow-hidden rounded-painel border border-linha bg-gelo"
          >
            {item.url ? (
              <button
                type="button"
                onClick={(e) => {
                  triggerRef.current = e.currentTarget;
                  setActiveIndex(index);
                }}
                aria-label={
                  item.caption ? `Ampliar imagem: ${item.caption}` : `Ampliar imagem ${index + 1}`
                }
                className="group relative block aspect-4/3 w-full overflow-hidden bg-gelo-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foco"
              >
                <img
                  src={item.url}
                  alt={item.caption || `Evidência ${index + 1}`}
                  width={320}
                  height={240}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-(--duracao-rapida) group-hover:scale-[1.03]"
                />
              </button>
            ) : item.error ? (
              <div className="flex aspect-4/3 items-center justify-center p-3 text-center text-texto-meta text-atrasado-texto">
                {item.error}
              </div>
            ) : (
              <div className="flex aspect-4/3 items-center justify-center p-3 text-texto-meta text-tinta-suave">
                Carregando imagem…
              </div>
            )}
            {item.caption ? (
              <figcaption className="p-2 text-texto-meta text-tinta wrap-break-word">
                {item.caption}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {activeItem && activeItem.url ? (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center overscroll-contain ${
            telaCheia
              ? 'bg-faixa-escura pt-[var(--sa-topo)] pr-[var(--sa-direita)] pb-[var(--sa-base)] pl-[var(--sa-esquerda)]'
              : 'bg-tinta/80 p-4'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveIndex(null);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="galeria-modal-titulo"
            className={
              telaCheia
                ? 'flex h-full w-full flex-col text-sobre-petroleo'
                : 'flex max-h-[90dvh] w-full max-w-4xl flex-col gap-4 overflow-hidden rounded-painel bg-gelo-superficie p-4 shadow-flutuante sm:p-6'
            }
          >
            <div
              className={`flex items-center justify-between gap-2 ${
                telaCheia ? 'px-3 py-2' : 'flex-wrap border-b border-linha pb-3'
              }`}
            >
              <h2
                id="galeria-modal-titulo"
                className={`min-w-0 truncate text-texto font-bold ${telaCheia ? 'text-sobre-petroleo' : 'text-tinta'}`}
              >
                {activeItem.caption ||
                  `Evidência ${(activeIndex ?? 0) + 1} de ${displayItems.length}`}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {displayItems.length > 1 && !telaCheia ? (
                  <>
                    <Button variante="secundario" onClick={anterior}>
                      Anterior
                    </Button>
                    <Button variante="secundario" onClick={proxima}>
                      Próxima
                    </Button>
                  </>
                ) : null}
                <Button
                  ref={closeButtonRef}
                  variante={telaCheia ? 'secundario' : 'principal'}
                  sobreFaixa={telaCheia}
                  onClick={() => setActiveIndex(null)}
                >
                  Fechar
                </Button>
              </div>
            </div>
            <div
              className={`relative flex min-h-0 flex-1 items-center justify-center ${
                telaCheia ? '' : 'overflow-auto bg-gelo p-2'
              }`}
            >
              <img
                src={activeItem.url}
                alt={activeItem.caption || `Evidência ${(activeIndex ?? 0) + 1}`}
                className={
                  telaCheia
                    ? 'max-h-full max-w-full touch-pinch-zoom object-contain'
                    : 'max-h-[70dvh] w-auto max-w-full rounded-controle object-contain'
                }
              />
              {telaCheia && displayItems.length > 1 ? (
                <>
                  <IconButton
                    rotulo="Anterior"
                    icone={<ArrowLeft size={22} />}
                    onClick={anterior}
                    className="absolute top-1/2 left-2 -translate-y-1/2 bg-faixa-escura/70 text-sobre-petroleo! hover:bg-faixa-escura focus-visible:outline-pessego"
                  />
                  <IconButton
                    rotulo="Próxima"
                    icone={<ArrowRight size={22} />}
                    onClick={proxima}
                    className="absolute top-1/2 right-2 -translate-y-1/2 bg-faixa-escura/70 text-sobre-petroleo! hover:bg-faixa-escura focus-visible:outline-pessego"
                  />
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
