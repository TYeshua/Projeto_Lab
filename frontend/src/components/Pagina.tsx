import type { ReactNode } from 'react';
import { LARGURA } from './estilos';
import { PageHeader, type PageHeaderProps } from './PageHeader';

/**
 * Página do app: faixa do cabeçalho + conteúdo com margem de 16 px (celular) e 32 px (desktop),
 * no máximo 1200 px, ou 760 px nas telas de formulário e leitura.
 */
export function Pagina({
  children,
  largura = 'larga',
  semCabecalho = false,
  rodape,
  ...cabecalho
}: PageHeaderProps & {
  children: ReactNode;
  semCabecalho?: boolean;
  /** Barra de ação fixa embaixo (ex.: "Enviar relatório"). */
  rodape?: ReactNode;
}) {
  return (
    <main id="conteudo" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      {semCabecalho ? null : <PageHeader largura={largura} {...cabecalho} />}
      <div className={`mx-auto w-full ${LARGURA[largura]} flex-1 px-4 pt-6 pb-16 lg:px-8 lg:pt-8`}>
        {children}
      </div>
      {rodape}
    </main>
  );
}
