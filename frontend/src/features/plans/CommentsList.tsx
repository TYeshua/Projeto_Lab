import { Button } from '../../components/ui';
import type { FieldComment } from '../../types/domain';
import { rotuloDoCampo } from './planTypes';

interface Props {
  comentarios: FieldComment[];
  podeResolver: boolean;
  onResolver?: (id: string, resolved: boolean) => void;
  vazio?: string;
}

export function CommentsList({ comentarios, podeResolver, onResolver, vazio }: Props) {
  if (comentarios.length === 0) {
    return vazio ? <p className="text-sm text-muted">{vazio}</p> : null;
  }
  return (
    <ul className="flex flex-col gap-2">
      {comentarios.map((c) => (
        <li
          key={c.id}
          className={`rounded-lg border px-3 py-2 text-sm ${c.resolved ? 'border-line bg-paper text-muted' : 'border-warn bg-warn-soft'}`}
        >
          <p className="text-xs font-semibold">
            {rotuloDoCampo(c.field)} · {c.author?.full_name ?? 'Revisor'} ·{' '}
            {new Date(c.created_at).toLocaleDateString('pt-BR')}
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
