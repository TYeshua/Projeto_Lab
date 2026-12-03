import {
  dataIsoNoFuso,
  formatarData,
  formatarDataExtensa,
  formatarDataHora,
  formatarRelativo,
} from '../lib/formatos';

interface DataProps {
  valor: string | null | undefined;
  /** Fuso do laboratório (padrão: Belém). */
  fuso?: string;
  /** "data" (12 nov.), "dataHora" (12 nov., 14:32) ou "relativa" (há 3 dias). */
  formato?: 'data' | 'dataHora' | 'relativa';
  agora?: Date;
  className?: string;
}

/**
 * Data sempre dentro de <time datetime>, em Plex Mono com algarismos tabulares e a data
 * completa no title (seção 4.6). Datas relativas nunca aparecem soltas.
 */
export function Data({ valor, fuso, formato = 'data', agora, className = '' }: DataProps) {
  if (!valor) return <span className={className}>—</span>;
  const opcoes = { timeZone: fuso, agora };
  const texto =
    formato === 'relativa'
      ? formatarRelativo(valor, agora)
      : formato === 'dataHora'
        ? formatarDataHora(valor, opcoes)
        : formatarData(valor, opcoes);
  const iso = valor.length === 10 ? valor : dataIsoNoFuso(valor, fuso);
  return (
    <time
      dateTime={valor.length === 10 ? iso : valor}
      title={formatarDataExtensa(valor, fuso)}
      className={`dado ${className}`}
    >
      {texto}
    </time>
  );
}
