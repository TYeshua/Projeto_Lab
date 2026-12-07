// Fase 2A (IA-2): a coordenação liga ou desliga os assistentes de IA externos no laboratório.
// Desligado (o padrão), nenhuma ferramenta do conector devolve pessoas, planos ou eventos dele.
import { Aviso, Section, Switch, useToast } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { useDefinirAssistenteDoLab, useLabsDoAssistente } from './assistenteApi';

export function AssistenteDoLaboratorio({ labId }: { labId: string }) {
  const toast = useToast();
  const labs = useLabsDoAssistente();
  const definir = useDefinirAssistenteDoLab(labId);
  const lab = labs.data?.find((l) => l.id === labId);
  if (!lab?.coordena) return null;

  return (
    <Section
      titulo="Assistentes de IA"
      descricao="Membros podem consultar o lab-manager pelo Claude ou pelo ChatGPT deles, com as mesmas permissões do app. Toda ação (marcar reunião, criar demanda) passa por um resumo e pela confirmação da pessoa."
    >
      <div className="flex max-w-2xl flex-col gap-4">
        <Switch
          id={`lab-ia-${labId}`}
          label="Permitir que membros usem assistentes de IA externos (Claude, ChatGPT)"
          hint="Os dados que a IA ler passam a seguir também os termos da empresa da IA. Planos gratuitos dessas IAs podem usar conversas para treinar modelos."
          ligado={lab.permitido}
          disabled={definir.isPending}
          onChange={(ligado) =>
            definir.mutate(ligado, {
              onSuccess: () =>
                toast.mostrar(
                  ligado ? 'Assistentes de IA permitidos.' : 'Assistentes de IA desligados.',
                ),
            })
          }
        />
        {definir.isError ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(definir.error, 'Não foi possível alterar esta opção.')}
          </Aviso>
        ) : null}
      </div>
    </Section>
  );
}
