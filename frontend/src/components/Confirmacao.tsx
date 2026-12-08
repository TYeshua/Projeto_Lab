import type { ReactNode } from 'react';
import { prepararPicote } from '../lib/picote';
import { Aviso } from './Aviso';
import { Button } from './Button';
import { Dialog } from './Dialog';

export interface PedidoDeConfirmacao {
  titulo: string;
  texto: ReactNode;
  /** Rótulo específico do botão: "Revogar convite", não "Confirmar". */
  rotulo: string;
  perigo?: boolean;
  acao: () => Promise<unknown>;
  /**
   * Seletor do item que some com a ação (ex.: `[data-picotavel="demanda-…"]`): quando ela dá
   * certo, o item sai picotado em tiras em vez de só desaparecer.
   */
  picotar?: string;
}

/**
 * Confirmação antes de uma ação destrutiva. O pedido fica aberto até a ação terminar; se
 * falhar, a mensagem (já traduzida para o usuário) aparece dentro do diálogo.
 */
export function Confirmacao({
  pedido,
  onFechar,
  carregando = false,
  erro,
}: {
  pedido: PedidoDeConfirmacao | null;
  onFechar: () => void;
  carregando?: boolean;
  erro?: string | null;
}) {
  return (
    <Dialog aberto={pedido !== null} onFechar={onFechar} titulo={pedido?.titulo ?? ''}>
      {pedido ? (
        <div className="flex flex-col gap-4">
          <div className="medida text-texto text-tinta">{pedido.texto}</div>
          {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variante="secundario" onClick={onFechar}>
              Cancelar
            </Button>
            <Button
              variante={pedido.perigo === false ? 'principal' : 'perigo'}
              carregando={carregando}
              onClick={() => {
                // A foto do item é tirada agora, antes que a lista o retire.
                const picote = pedido.picotar ? prepararPicote(pedido.picotar) : null;
                void pedido
                  .acao()
                  .then(() => {
                    onFechar();
                    picote?.();
                  })
                  .catch(() => undefined);
              }}
            >
              {pedido.rotulo}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
