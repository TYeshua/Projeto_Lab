import type { ReactNode } from 'react';
import { CheckCircle, Info, Warning, WarningCircle } from './icones';

type Tom = 'info' | 'sucesso' | 'atencao' | 'erro';
const ESTILO: Record<Tom, { classes: string; Icone: typeof Info }> = {
  info: { classes: 'border-linha bg-gelo-2 text-tinta', Icone: Info },
  sucesso: { classes: 'border-petroleo/30 bg-petroleo-tint text-tinta', Icone: CheckCircle },
  atencao: { classes: 'border-ajuste-texto/40 bg-ajuste-tint text-ajuste-texto', Icone: Warning },
  erro: {
    classes: 'border-atrasado-texto/50 bg-atrasado-tint text-atrasado-texto',
    Icone: WarningCircle,
  },
};

/**
 * Aviso curto em linha (informação, sucesso, atenção ou erro de validação), com ícone e
 * texto. Sem faixa lateral colorida. Erros de carregamento usam ErrorState.
 */
export function Aviso({
  tom = 'info',
  titulo,
  children,
}: {
  tom?: Tom;
  titulo?: string;
  children: ReactNode;
}) {
  const t = tom;
  const { classes, Icone } = ESTILO[t];
  return (
    <div
      role={t === 'erro' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-painel border px-3.5 py-3 text-texto-pequeno ${classes}`}
    >
      <Icone size={20} aria-hidden="true" className="mt-px shrink-0" />
      <div className="min-w-0">
        {titulo ? <p className="font-semibold">{titulo}</p> : null}
        <div className={titulo ? 'mt-0.5' : ''}>{children}</div>
      </div>
    </div>
  );
}
