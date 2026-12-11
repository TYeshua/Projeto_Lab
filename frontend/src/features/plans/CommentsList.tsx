import { Button } from '../../components';
import { formatarData } from '../../lib/formatos';
import type { FieldComment } from '../../types/domain';
import { rotuloDoCampo } from './planTypes';

interface Props {
  comentarios: FieldComment[];
  podeResolver: boolean;
  onResolver?: (id: string, resolved: boolean) => void;
  vazio?: string;
}

/** Comentários da revisão do plano: campo, autor, data e o texto; resolvidos ficam apagados. */
export function CommentsList({ comentarios, podeResolver, onResolver, vazio }: Props) {
  if (comentarios.length === 0) {
    return vazio ? <p className="text-texto-pequeno text-tinta-suave">{vazio}</p> : null;
  }
  return (
    <ul className="flex flex-col divide-y divide-ajuste-texto/20">
      {comentarios.map((c) => (
        <li key={c.id} className={`py-2 first:pt-0 last:pb-0 ${c.resolved ? 'opacity-70' : ''}`}>
          <p className="text-texto-meta font-medium text-ajuste-texto">
            {rotuloDoCampo(c.field)} · {c.author?.full_name ?? 'Supervisor'} ·{' '}
            <span className="dado">{formatarData(c.created_at)}</span>
            {c.resolved ? ' · resolvido' : ''}
          </p>
          <p className="mt-1 text-texto-pequeno whitespace-pre-line text-tinta">{c.body}</p>
          {podeResolver && onResolver ? (
            <Button
              variante="discreto"
              className="mt-1 -ml-4"
              onClick={() => onResolver(c.id, !c.resolved)}
            >
              {c.resolved ? 'Reabrir comentário' : 'Marcar como resolvido'}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
