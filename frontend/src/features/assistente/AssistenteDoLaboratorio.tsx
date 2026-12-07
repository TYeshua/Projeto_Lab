// Fase 2A (IA-2): a coordenação liga ou desliga os assistentes de IA externos no laboratório.
// Desligado (o padrão), nenhuma ferramenta do conector devolve pessoas, planos ou eventos dele.
import { Link } from 'react-router-dom';
import { Aviso, Section, Switch, useToast } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { useDefinirAssistenteDoLab, useLabsDoAssistente } from './assistenteApi';
import { EnderecoDoConector } from './EnderecoDoConector';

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
        {lab.permitido ? (
          <div className="flex flex-col gap-2">
            <p className="medida text-texto-pequeno text-tinta">
              Passe este endereço aos membros. Cada pessoa adiciona o conector no próprio Claude ou
              ChatGPT e entra com a conta dela do lab-manager.
            </p>
            <EnderecoDoConector id={`lab-ia-endereco-${labId}`} />
            <p className="text-texto-pequeno text-tinta-suave">
              Passo a passo por plataforma em{' '}
              <Link
                to="/perfil#assistentes"
                className="font-medium text-petroleo-link underline underline-offset-2"
              >
                Meu perfil → Assistentes de IA
              </Link>
              .
            </p>
          </div>
        ) : null}
        {definir.isError ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(definir.error, 'Não foi possível alterar esta opção.')}
          </Aviso>
        ) : null}
      </div>
    </Section>
  );
}
