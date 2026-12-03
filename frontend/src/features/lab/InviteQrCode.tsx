import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';

/**
 * A3: gera QR code SVG no navegador usando uqr carregada sob demanda, com botão para baixar.
 */
export function InviteQrCode({ url, code }: { url: string; code: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    void import('uqr')
      .then(({ renderSVG }) => {
        if (!ativo) return;
        const markup = renderSVG(url, { border: 2 });
        setSvg(markup);
      })
      .catch((e: unknown) => {
        if (ativo) setErro(e instanceof Error ? e.message : 'Falha ao gerar QR code.');
      });
    return () => {
      ativo = false;
    };
  }, [url]);

  function baixarSvg() {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `convite-${code}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  }

  if (erro) return <p className="text-texto-meta text-atrasado-texto">{erro}</p>;
  if (!svg) return <p className="text-texto-meta text-tinta-suave">Gerando QR code…</p>;

  return (
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <div
        role="img"
        aria-label={`QR code do convite ${code}`}
        className="h-36 w-36 shrink-0 overflow-hidden rounded-controle border border-linha bg-gelo-superficie p-2 [&_svg]:h-full [&_svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className="flex flex-col items-start gap-2">
        <p className="text-texto-meta text-tinta-suave">
          Projete ou imprima o QR code para cadastrar uma turma pelo celular.
        </p>
        <Button variant="secondary" onClick={baixarSvg}>
          Baixar QR code
        </Button>
      </div>
    </div>
  );
}
