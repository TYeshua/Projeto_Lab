import { APP_NAME } from '../../lib/marca';

/** Texto seguro dentro de `content: "…"` no CSS. */
export function textoCss(texto: string): string {
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, ' ');
}

// Cinza de papel para cabeçalho e rodapé: o tema não alcança as margens da página.
const CINZA = '#4a5560';

/**
 * A4 com cabeçalho (o que é o documento) e rodapé (quando foi gerado e a página).
 * Funciona no Chrome e no Edge (caixas de margem do @page); nos demais, sai sem elas.
 */
export function estiloDeImpressao(cabecalho: string, geradoEm: string): string {
  const fonte = `font: 8pt 'IBM Plex Sans Variable', sans-serif; color: ${CINZA};`;
  return `
@page {
  size: A4;
  margin: 18mm 16mm 20mm;
  @top-left { content: "${textoCss(cabecalho)}"; ${fonte} }
  @bottom-left { content: "${textoCss(`${APP_NAME} · gerado em ${geradoEm}`)}"; ${fonte} }
  @bottom-right { content: "Página " counter(page) " de " counter(pages); ${fonte} }
}
@media print {
  html, body { background: #ffffff !important; }
  /* Tudo é rem: a escala menor faz a folha de resumo de um plano típico caber numa página. */
  html { font-size: 12.5px; }
  .relatorio-geral * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .relatorio-geral a { text-decoration: none; }
}`;
}
