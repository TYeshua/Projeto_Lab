// Fase 2B (H4): "Mandar mensagem" na ficha da pessoa e no plano. Só aparece se as regras de quem
// conversa com quem deixam (o banco decide, em my_message_contacts). Com a pessoa em mais de um
// laboratório em comum, pergunta em qual.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Dialog, useToast } from '../../components';
import { ChatCircleText } from '../../components/icones';
import { mensagemParaUsuario } from '../../lib/db';
import { useContatos, useIniciarConversa } from './mensagensApi';

export function MandarMensagem({
  pessoaId,
  labId,
  sobreFaixa = false,
}: {
  pessoaId: string;
  /** Laboratório já sabido (no plano); sem ele, vale qualquer laboratório em comum. */
  labId?: string;
  sobreFaixa?: boolean;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const contatos = useContatos(labId);
  const iniciar = useIniciarConversa();
  const [escolher, setEscolher] = useState(false);
  const labs = (contatos.data ?? []).filter((c) => c.user_id === pessoaId);
  if (labs.length === 0) return null;

  const abrir = (lab: string) =>
    iniciar.mutate(
      { labId: lab, pessoaId },
      {
        onSuccess: (id) => navigate(`/mensagens/${id}`),
        onError: (err) =>
          toast.mostrar(mensagemParaUsuario(err, 'Não foi possível abrir a conversa.')),
      },
    );

  return (
    <>
      <Button
        variante="secundario"
        sobreFaixa={sobreFaixa}
        icone={<ChatCircleText size={16} />}
        carregando={iniciar.isPending}
        onClick={() => (labs.length === 1 && labs[0] ? abrir(labs[0].lab_id) : setEscolher(true))}
      >
        Mandar mensagem
      </Button>
      {escolher ? (
        <Dialog
          aberto
          onFechar={() => setEscolher(false)}
          titulo="Em qual laboratório?"
          descricao="Cada laboratório tem a própria conversa."
          largura="estreita"
        >
          <ul className="flex flex-col gap-2">
            {labs.map((l) => (
              <li key={l.lab_id}>
                <Button
                  variante="secundario"
                  largo
                  onClick={() => {
                    setEscolher(false);
                    abrir(l.lab_id);
                  }}
                >
                  {l.lab_name}
                </Button>
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </>
  );
}
