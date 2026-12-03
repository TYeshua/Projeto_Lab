import { useEffect, useState } from 'react';
import { Button } from '../../components';
import { DownloadSimple } from '../../components/icones';

/**
 * A3: gera o QR code SVG no navegador com a uqr carregada sob demanda, com botão para baixar.
 * O QR fica grande (até 16 rem) para ser projetado numa sala ou lido de longe.
 */
export function InviteQrCode({ url, code }: { url: string; code: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let ativo = true;
    void import('uqr')
      .then(({ renderSVG }) => {
        if (ativo) setSvg(renderSVG(url, { border: 2 }));
      })
      .catch(() => {
        if (ativo) setFalhou(true);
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

  if (falhou) {
    return (
      <p className="text-texto-meta text-tinta-suave">
        Não foi possível gerar o QR code agora. O link acima funciona do mesmo jeito.
      </p>
    );
  }
  if (!svg) {
    return (
      <div
        aria-hidden="true"
        className="aspect-square w-full max-w-64 animate-pulse rounded-painel bg-gelo-2"
      />
    );
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <div
        role="img"
        aria-label={`QR code do convite ${code}`}
        className="aspect-square w-full max-w-64 overflow-hidden rounded-painel border border-linha bg-papel p-3 [&_svg]:h-full [&_svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-texto-meta text-tinta-suave">
        Projete ou imprima para cadastrar uma turma pelo celular.
      </p>
      <Button variante="secundario" icone={<DownloadSimple size={16} />} onClick={baixarSvg}>
        Baixar QR code
      </Button>
    </div>
  );
}
