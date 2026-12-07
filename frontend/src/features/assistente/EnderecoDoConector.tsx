// Endereço do conector MCP com botão de copiar (Meu perfil e tela do laboratório).
import { Button, TextField, useToast } from '../../components';
import { Copy } from '../../components/icones';
import { enderecoDoConector } from '../../lib/assistente';

export function EnderecoDoConector({ id }: { id: string }) {
  const toast = useToast();
  const endereco = enderecoDoConector();
  return (
    <div className="flex flex-col gap-2">
      <TextField id={id} label="Endereço do conector" value={endereco} readOnly />
      <div>
        <Button
          variante="secundario"
          icone={<Copy size={18} />}
          onClick={() =>
            void navigator.clipboard
              .writeText(endereco)
              .then(() => toast.mostrar('Endereço copiado.'))
              .catch(() => toast.mostrar('Não foi possível copiar. Selecione o endereço e copie.'))
          }
        >
          Copiar endereço
        </Button>
      </div>
    </div>
  );
}
