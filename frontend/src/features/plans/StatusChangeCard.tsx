import { useState } from 'react';
import { Aviso, Button, Panel, SelectField, TextAreaField } from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import type { PlanStatus } from '../../types/domain';
import { useSetPlanStatus } from './planApi';

const OPCOES: Record<'APPROVED' | 'SUSPENDED', { valor: PlanStatus; rotulo: string }[]> = {
  APPROVED: [
    { valor: 'SUSPENDED', rotulo: 'Suspender (ex.: afastamento)' },
    { valor: 'COMPLETED', rotulo: 'Concluir' },
    { valor: 'CANCELLED', rotulo: 'Cancelar (ex.: substituição de bolsista)' },
  ],
  SUSPENDED: [
    { valor: 'APPROVED', rotulo: 'Retomar o plano' },
    { valor: 'CANCELLED', rotulo: 'Cancelar' },
  ],
};

/** Fase 2B (H1): a coordenação passa livremente entre as situações de um plano homologado. */
const DA_COORDENACAO: { valor: PlanStatus; rotulo: string }[] = [
  { valor: 'APPROVED', rotulo: 'Homologado (em andamento)' },
  { valor: 'SUSPENDED', rotulo: 'Suspenso' },
  { valor: 'COMPLETED', rotulo: 'Concluído' },
  { valor: 'CANCELLED', rotulo: 'Cancelado' },
];

export function StatusChangeCard({
  planId,
  status,
  comoCoordenacao = false,
}: {
  planId: string;
  status: PlanStatus;
  comoCoordenacao?: boolean;
}) {
  const opcoes = comoCoordenacao
    ? DA_COORDENACAO.filter((o) => o.valor !== status)
    : status === 'APPROVED' || status === 'SUSPENDED'
      ? OPCOES[status]
      : [];
  const [novo, setNovo] = useState<PlanStatus | ''>(opcoes[0]?.valor ?? '');
  const [motivo, setMotivo] = useState('');
  const mudar = useSetPlanStatus(planId);
  if (opcoes.length === 0) return null;

  return (
    <Panel tom="superficie" aria-labelledby="mudar-situacao">
      <h2 id="mudar-situacao" className="text-texto font-semibold text-tinta">
        Mudar a situação do plano
      </h2>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (novo)
            mudar.mutate({ status: novo, reason: motivo }, { onSuccess: () => setMotivo('') });
        }}
      >
        <SelectField
          id="nova-situacao"
          label="Nova situação"
          value={novo}
          onChange={(e) => setNovo(e.target.value as PlanStatus)}
        >
          {opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          id="motivo-situacao"
          label="Motivo"
          rows={2}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
        />
        <Button
          type="submit"
          variante="secundario"
          disabled={!motivo.trim()}
          carregando={mudar.isPending}
        >
          Mudar situação
        </Button>
      </form>
      {mudar.error ? (
        <div className="mt-3">
          <Aviso tom="erro">
            {mensagemParaUsuario(mudar.error, 'Não foi possível mudar a situação. Tente de novo.')}
          </Aviso>
        </div>
      ) : null}
    </Panel>
  );
}
