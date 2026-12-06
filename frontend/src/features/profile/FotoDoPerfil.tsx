import { useRef } from 'react';
import { Aviso, Button } from '../../components';
import { Camera } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { AvatarDaPessoa } from './AvatarDaPessoa';
import { useRemoverFoto, useTrocarFoto } from './profileApi';

/**
 * Foto do perfil (Fase 2A, A2): convertida no navegador para WebP de até 512 px antes do envio.
 * Quem vê: colegas de laboratório ativos e a coordenação.
 */
export function FotoDoPerfil({
  userId,
  nome,
  fotoEm,
}: {
  userId: string;
  nome: string;
  fotoEm: string | null | undefined;
}) {
  const trocar = useTrocarFoto();
  const remover = useRemoverFoto();
  const arquivoRef = useRef<HTMLInputElement>(null);
  const erro = trocar.error ?? remover.error;

  return (
    <div className="mb-6 flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <AvatarDaPessoa userId={userId} fotoEm={fotoEm} nome={nome} tamanho="grande" />
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              variante="secundario"
              icone={<Camera size={16} />}
              carregando={trocar.isPending}
              onClick={() => arquivoRef.current?.click()}
            >
              {fotoEm ? 'Trocar foto' : 'Enviar foto'}
            </Button>
            {fotoEm ? (
              <Button
                variante="discreto"
                carregando={remover.isPending}
                onClick={() => remover.mutate()}
              >
                Remover foto
              </Button>
            ) : null}
          </div>
          <p className="text-texto-meta text-tinta-suave">
            Vista por colegas do laboratório e pela coordenação.
          </p>
        </div>
        <input
          ref={arquivoRef}
          id="perfil-foto"
          type="file"
          accept="image/*,.heic,.heif"
          className="sr-only"
          tabIndex={-1}
          aria-label="Escolher foto do perfil"
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            e.target.value = '';
            if (arquivo) trocar.mutate(arquivo);
          }}
        />
      </div>
      {erro ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(erro, 'Não foi possível salvar a foto. Tente de novo.')}
        </Aviso>
      ) : null}
    </div>
  );
}
