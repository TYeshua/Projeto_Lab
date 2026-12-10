// Fase 2B (H1.2): a coordenação alterou o plano homologado; o bolsista dá ciência (não precisa
// concordar para valer). Mostra o motivo escrito pela coordenação.
import { Aviso, Button, Data } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { useCienciasPendentes, useDarCiencia } from './coordenacaoApi';

export function CienciaDoPlano({ planId }: { planId: string }) {
  const pendentes = useCienciasPendentes();
  const dar = useDarCiencia();
  const doPlano = (pendentes.data ?? []).filter((c) => c.plan_id === planId);
  if (doPlano.length === 0) return null;
  return (
    <div className="mb-6 flex flex-col gap-3">
      {doPlano.map((c) => (
        <Aviso
          key={c.version_number}
          tom="atencao"
          titulo={`A coordenação alterou este plano (versão ${c.version_number})`}
        >
          <p>
            Em <Data valor={c.created_at} formato="dataHora" />: {c.reason}
          </p>
          <p className="mt-1">A alteração já vale. Confira o plano abaixo e confirme que viu.</p>
          {dar.error ? (
            <p className="mt-2 font-medium">
              {mensagemParaUsuario(dar.error, 'Não foi possível registrar a ciência.')}
            </p>
          ) : null}
          <div className="mt-3">
            <Button
              variante="secundario"
              carregando={dar.isPending}
              onClick={() => dar.mutate({ planId, versao: c.version_number })}
            >
              Estou ciente
            </Button>
          </div>
        </Aviso>
      ))}
    </div>
  );
}
