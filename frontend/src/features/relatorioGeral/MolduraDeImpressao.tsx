import { useEffect, useState, type ReactNode } from 'react';
import { Button, LinkButton, TextField, usePageTitle } from '../../components';
import { ArrowLeft, DownloadSimple } from '../../components/icones';
import { dataCurta } from '../../lib/relatorioGeral';
import { estiloDeImpressao } from './impressao';
import { Ajuda } from '../ajuda/Ajuda';

function DataFinal({
  ate,
  minimo,
  onMudarAte,
}: {
  ate: string;
  minimo?: string | null;
  onMudarAte: (data: string) => void;
}) {
  const [data, setData] = useState(ate);
  return (
    <form
      className="ml-auto flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (data) onMudarAte(data);
      }}
    >
      <TextField
        id="relatorio-ate"
        type="date"
        label="Até"
        value={data}
        min={minimo ?? undefined}
        onChange={(e) => setData(e.target.value)}
      />
      <Button variante="secundario" type="submit" disabled={!data || data === ate}>
        Atualizar
      </Button>
    </form>
  );
}

/**
 * Página de documento, sem o shell: barra de ferramentas na tela (some na impressão), escolha
 * da data final e o botão de imprimir ou salvar em PDF. Na impressão o tema fica claro.
 */
export function MolduraDeImpressao({
  titulo,
  cabecalho,
  voltarPara,
  rotuloVoltar,
  ate,
  minimo,
  onMudarAte,
  pronto,
  children,
}: {
  titulo: string;
  cabecalho: string;
  voltarPara: string;
  rotuloVoltar: string;
  ate: string;
  minimo?: string | null;
  onMudarAte: (data: string) => void;
  pronto: boolean;
  children: ReactNode;
}) {
  usePageTitle(titulo);

  // Papel é claro: o tema escuro vale só para a tela.
  useEffect(() => {
    const raiz = document.documentElement;
    let anterior: string | undefined;
    const antes = () => {
      anterior = raiz.dataset.tema;
      raiz.dataset.tema = 'claro';
    };
    const depois = () => {
      if (anterior === undefined) delete raiz.dataset.tema;
      else raiz.dataset.tema = anterior;
    };
    window.addEventListener('beforeprint', antes);
    window.addEventListener('afterprint', depois);
    return () => {
      window.removeEventListener('beforeprint', antes);
      window.removeEventListener('afterprint', depois);
    };
  }, []);

  const hoje = new Date();
  const geradoEm = dataCurta(
    `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`,
  );

  return (
    <>
      <style>{estiloDeImpressao(cabecalho, geradoEm)}</style>
      <div className="border-b border-linha bg-gelo-superficie print:hidden">
        <div className="px-pagina mx-auto flex max-w-4xl flex-wrap items-end gap-3 py-3">
          <LinkButton variante="discreto" to={voltarPara} icone={<ArrowLeft size={18} />}>
            {rotuloVoltar}
          </LinkButton>
          {/* A chave recria o campo quando a data aplicada muda (ex.: o banco preencheu hoje). */}
          <DataFinal key={ate} ate={ate} minimo={minimo} onMudarAte={onMudarAte} />
          <Button
            variante="principal"
            icone={<DownloadSimple size={18} />}
            disabled={!pronto}
            onClick={() => window.print()}
          >
            Imprimir ou salvar PDF
          </Button>
          <Ajuda chave="relatorio-geral" nome="Relatório geral" />
        </div>
      </div>
      <main className="px-pagina mx-auto w-full max-w-4xl py-6 print:max-w-none print:p-0">
        {children}
      </main>
    </>
  );
}
