import { formatarHora } from '../lib/formatos';

export type EstadoSalvamento = 'ocioso' | 'salvando' | 'salvo' | 'local' | 'erro';

/**
 * Estado do salvamento automático ("Rascunho salvo às 14:32"). O texto só muda quando o
 * estado muda, então o leitor de tela anuncia cada salvamento uma vez (sem contador).
 */
export function LiveStatus({
  estado,
  salvoEm,
  sobreFaixa = false,
  rotulo = 'Rascunho',
}: {
  estado: EstadoSalvamento;
  salvoEm?: Date | string | null;
  sobreFaixa?: boolean;
  /** "Rascunho" (relatório) ou "Plano" (editor). */
  rotulo?: string;
}) {
  const hora = salvoEm ? formatarHora(salvoEm instanceof Date ? salvoEm : new Date(salvoEm)) : null;
  const texto = {
    ocioso: '',
    salvando: 'Salvando…',
    salvo: hora ? `${rotulo} salvo às ${hora}` : `${rotulo} salvo`,
    local: 'Salvo neste aparelho; envia quando a conexão voltar',
    erro: 'Não foi possível salvar. Tentando de novo…',
  }[estado];
  const cor = sobreFaixa
    ? 'text-sobre-petroleo-suave'
    : estado === 'erro'
      ? 'text-atrasado-texto'
      : 'text-tinta-suave';
  return (
    // Ocupa uma linha mesmo vazio: o primeiro "Salvando…" não empurra o que vem embaixo.
    <p role="status" aria-live="polite" className={`min-h-lh text-texto-meta ${cor}`}>
      {texto}
    </p>
  );
}
