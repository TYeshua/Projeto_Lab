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
    <main className="flex min-w-0 flex-1 flex-col">
      {semCabecalho ? null : <PageHeader largura={largura} {...cabecalho} />}
      <div
        className={`animacao-pagina mx-auto w-full ${LARGURA[largura]} flex-1 px-pagina pt-6 pb-16 lg:pt-8`}
      >
        {children}
      </div>
      {rodape}
    </main>
  );
}
