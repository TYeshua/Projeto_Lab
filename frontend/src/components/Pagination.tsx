import { formatarNumero } from '../lib/formatos';
import { Button } from './Button';
import { ArrowLeft, ArrowRight } from './icones';

/** "Mostrando 1–50 de 132", com Anterior e Próxima; o número da página em Mono. */
export function Pagination({
  total,
  limite,
  deslocamento,
  onMudar,
  rotulo = 'Paginação',
}: {
  total: number;
  limite: number;
  deslocamento: number;
  onMudar: (novoDeslocamento: number) => void;
  rotulo?: string;
}) {
  if (total === 0) return null;
  const inicio = deslocamento + 1;
  const fim = Math.min(deslocamento + limite, total);
  const pagina = Math.floor(deslocamento / limite) + 1;
  const paginas = Math.max(1, Math.ceil(total / limite));
  return (
    <nav
      aria-label={rotulo}
      className="mt-4 flex flex-wrap items-center justify-between gap-3 text-texto-pequeno text-tinta-suave"
    >
      <p aria-live="polite">
        Mostrando{' '}
        <span className="dado text-tinta">
          {formatarNumero(inicio)}–{formatarNumero(fim)}
        </span>{' '}
        de <span className="dado text-tinta">{formatarNumero(total)}</span>
      </p>
      {paginas > 1 ? (
        <div className="flex items-center gap-2">
          <Button
            variante="secundario"
            icone={<ArrowLeft size={16} />}
            disabled={deslocamento === 0}
            onClick={() => onMudar(Math.max(0, deslocamento - limite))}
          >
            Anterior
          </Button>
          <span className="dado px-1 text-tinta">
            {pagina}/{paginas}
          </span>
          <Button
            variante="secundario"
            disabled={fim >= total}
            onClick={() => onMudar(deslocamento + limite)}
          >
            Próxima
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </nav>
  );
}
