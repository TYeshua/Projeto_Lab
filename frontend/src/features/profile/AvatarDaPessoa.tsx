import type { ComponentProps } from 'react';
import { Avatar } from '../../components';
import { useFotoDoPerfil } from './profileApi';

/**
 * Avatar com a foto da pessoa (Fase 2A, A2), quando houver e quando quem vê tem permissão. A
 * foto fica por cima das iniciais; se não carregar, some e as iniciais aparecem. Fica fora de
 * components/Avatar para não pesar no pacote da tela de entrada.
 */
export function AvatarDaPessoa({
  userId,
  fotoEm,
  ...props
}: ComponentProps<typeof Avatar> & {
  userId: string | null | undefined;
  /** profiles.avatar_updated_at: sem data, não há foto e nada é pedido ao Storage. */
  fotoEm: string | null | undefined;
}) {
  const foto = useFotoDoPerfil(userId, fotoEm);
  if (!foto.data) return <Avatar {...props} />;
  return (
    <span className="relative inline-flex shrink-0" aria-hidden="true">
      <Avatar {...props} />
      <img
        src={foto.data}
        alt=""
        decoding="async"
        className="absolute inset-0 size-full rounded-pilula object-cover"
        onError={(e) => (e.currentTarget.hidden = true)}
      />
    </span>
  );
}
