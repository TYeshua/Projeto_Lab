import { useContext } from 'react';
import { Panel } from '../../components';
import { CommentsList } from './CommentsList';
import { ComentariosContexto } from './comentariosContexto';

/** Comentários da revisão sobre um campo, mostrados logo abaixo dele (texto de "Ajuste"). */
export function ComentarioDoCampo({ campo }: { campo: string }) {
  const ctx = useContext(ComentariosContexto);
  const lista = ctx?.porCampo.get(campo) ?? [];
  if (lista.length === 0) return null;
  return (
    <Panel tom="ajuste" as="div" className="sm:col-span-2">
      <CommentsList
        comentarios={lista}
        podeResolver={Boolean(ctx?.onResolver)}
        onResolver={(id, resolved) => ctx?.onResolver?.(id, resolved)}
      />
    </Panel>
  );
}
