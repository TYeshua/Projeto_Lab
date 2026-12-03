import { useState } from 'react';
import { Alert, Button, Card, SelectField, TextAreaField } from '../../components/ui';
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

export function StatusChangeCard({ planId, status }: { planId: string; status: PlanStatus }) {
  const opcoes = status === 'APPROVED' || status === 'SUSPENDED' ? OPCOES[status] : [];
  const [novo, setNovo] = useState<PlanStatus | ''>(opcoes[0]?.valor ?? '');
  const [motivo, setMotivo] = useState('');
  const mudar = useSetPlanStatus(planId);
  if (opcoes.length === 0) return null;

  return (
    <Card className="mb-6">
      <h2 className="text-texto font-bold">Mudar a situação do plano</h2>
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
        <Button type="submit" variant="secondary" disabled={!motivo.trim() || mudar.isPending}>
          Confirmar
        </Button>
      </form>
      {mudar.error ? (
        <div className="mt-3">
          <Alert tone="error">{mudar.error.message}</Alert>
        </div>
      ) : null}
    </Card>
  );
}
