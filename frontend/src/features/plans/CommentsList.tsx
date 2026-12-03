import { Button } from '../../components/ui';
import type { FieldComment } from '../../types/domain';
import { rotuloDoCampo } from './planTypes';
import { formatarData } from '../../lib/formatos';

interface Props {
  comentarios: FieldComment[];
  podeResolver: boolean;
  onResolver?: (id: string, resolved: boolean) => void;
  vazio?: string;
}

export function CommentsList({ comentarios, podeResolver, onResolver, vazio }: Props) {
  if (comentarios.length === 0) {
    return vazio ? <p className="text-texto-pequeno text-tinta-suave">{vazio}</p> : null;
  }
  return (
    <ul className="flex flex-col gap-2">
      {comentarios.map((c) => (
        <li
          key={c.id}
          className={`rounded-controle border px-3 py-2 text-texto-pequeno ${c.resolved ? 'border-linha bg-gelo text-tinta-suave' : 'border-ajuste-texto bg-ajuste-tint'}`}
        >
          <p className="text-texto-meta font-semibold">
            {rotuloDoCampo(c.field)} · {c.author?.full_name ?? 'Revisor'} ·{' '}
            {formatarData(c.created_at)}
            {c.resolved ? ' · resolvido' : ''}
          </p>
          <p className="mt-1 whitespace-pre-line">{c.body}</p>
          {podeResolver && onResolver ? (
            <Button
              variant="ghost"
              className="mt-1 min-h-9 px-2"
              onClick={() => onResolver(c.id, !c.resolved)}
            >
              {c.resolved ? 'Reabrir' : 'Marcar como resolvido'}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
