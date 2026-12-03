import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, Button, SelectField, TextField } from '../../components/ui';
import { engineClient, type EngineClient } from '../../lib/engineClient';
import type { ReportFrequency } from '../../types/domain';
import { isEngineError, type EngineSlotItem } from '../../types/engine';
import { previewPlanSlots, useApprovePlan } from './planApi';

const DIAS = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];

const FALLBACK_DELAY_MS = 5_000;

function dataBr(iso: string) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

interface Props {
  planId: string;
  startDate: string;
  endDate: string;
  onAprovado: (versao: number) => void;
  engine?: EngineClient;
}

export function ApprovePanel({
  planId,
  startDate,
  endDate,
  onAprovado,
  engine = engineClient,
}: Props) {
  const [frequencia, setFrequencia] = useState<ReportFrequency>('WEEKLY');
  const [diaSemana, setDiaSemana] = useState(4);
  const [diaMes, setDiaMes] = useState(10);
  const [exigirImagem, setExigirImagem] = useState(false);
  const [calculo, setCalculo] = useState<{
    chave: string;
    prazos: EngineSlotItem[] | null;
    erro: string | null;
    origem: 'motor' | 'servidor';
  } | null>(null);
  const aprovar = useApprovePlan(planId);
  const engineStatus = useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.status,
  );
  const semDatas = !startDate || !endDate;
  const diaCorte = frequencia === 'MONTHLY' ? diaMes : diaSemana;
  const chaveAtual = `${startDate}|${endDate}|${frequencia}|${diaCorte}`;
  const prazos = calculo?.chave === chaveAtual ? calculo.prazos : null;
  const erroCalculo = calculo?.chave === chaveAtual ? calculo.erro : null;

  useEffect(() => {
    if (semDatas) return;
    let ativo = true;
    let resolvido = false;
    let fallbackIniciado = false;
    const chave = `${startDate}|${endDate}|${frequencia}|${diaCorte}`;

    const buscarNoServidor = () => {
      if (!ativo || resolvido || fallbackIniciado) return;
      fallbackIniciado = true;
      void previewPlanSlots(planId, frequencia, diaCorte)
        .then((slots) => {
          if (!ativo || resolvido) return;
          resolvido = true;
          setCalculo({ chave, prazos: slots, erro: null, origem: 'servidor' });
        })
        .catch((e: unknown) => {
          if (!ativo || resolvido) return;
          resolvido = true;
          setCalculo({
            chave,
            prazos: null,
            erro: e instanceof Error ? e.message : String(e),
            origem: 'servidor',
          });
        });
    };

    const timer = window.setTimeout(buscarNoServidor, FALLBACK_DELAY_MS);

    if (engine.status === 'error') {
      window.clearTimeout(timer);
      buscarNoServidor();
    } else {
      engine
        .call('slots', { inicio: startDate, fim: endDate, frequencia, dia_corte: diaCorte })
        .then((res) => {
          if (!ativo || resolvido) return;
          window.clearTimeout(timer);
          if (isEngineError(res)) {
            buscarNoServidor();
          } else {
            resolvido = true;
            setCalculo({ chave, prazos: res.slots, erro: null, origem: 'motor' });
          }
        })
        .catch(() => {
          if (!ativo || resolvido) return;
          window.clearTimeout(timer);
          buscarNoServidor();
        });
    }

    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [engine, planId, startDate, endDate, frequencia, diaCorte, semDatas]);

  if (semDatas) {
    return (
      <Alert tone="warning">
        O plano não tem início e fim de vigência. Peça ajustes ao pesquisador.
      </Alert>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        aprovar.mutate(
          {
            frequency: frequencia,
            dueWeekday: frequencia === 'MONTHLY' ? null : diaSemana,
            dueDay: frequencia === 'MONTHLY' ? diaMes : null,
            requireImage: exigirImagem,
          },
          { onSuccess: (res) => onAprovado(res.version_number) },
        );
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="text-texto-pequeno font-semibold">Frequência dos relatórios</legend>
        {(
          [
            ['WEEKLY', 'Semanal'],
            ['BIWEEKLY', 'Quinzenal'],
            ['MONTHLY', 'Mensal'],
          ] as const
        ).map(([valor, rotulo]) => (
          <label key={valor} className="flex min-h-11 items-center gap-2 text-texto-pequeno">
            <input
              type="radio"
              name="frequencia"
              value={valor}
              checked={frequencia === valor}
              onChange={() => setFrequencia(valor)}
            />
            {rotulo}
          </label>
        ))}
      </fieldset>
      {frequencia === 'MONTHLY' ? (
        <TextField
          id="dia-mes"
          label="Dia do mês do prazo"
          type="number"
          min={1}
          max={28}
          value={diaMes}
          onChange={(e) => setDiaMes(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
          hint="De 1 a 28."
        />
      ) : (
        <SelectField
          id="dia-semana"
          label="Dia da semana do prazo"
          value={diaSemana}
          onChange={(e) => setDiaSemana(Number(e.target.value))}
        >
          {DIAS.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </SelectField>
      )}
      <label className="flex min-h-11 items-center gap-2 text-texto-pequeno">
        <input
          type="checkbox"
          checked={exigirImagem}
          onChange={(e) => setExigirImagem(e.target.checked)}
        />
        Exigir imagem nos relatórios
      </label>

      <div aria-live="polite" className="rounded-controle bg-gelo p-3 text-texto-pequeno">
        {erroCalculo ? (
          <p className="text-atrasado-texto">Não foi possível calcular a prévia: {erroCalculo}</p>
        ) : null}
        {!erroCalculo && !prazos ? (
          <p className="text-tinta-suave">
            {engineStatus === 'ready' ? 'Calculando prazos…' : 'Preparando prévia dos prazos…'}
          </p>
        ) : null}
        {prazos ? (
          <p>
            Serão cobrados <strong>{prazos.length} relatórios</strong>. Primeiros prazos:{' '}
            {prazos
              .slice(0, 3)
              .map((p) => dataBr(p.due_date))
              .join(', ')}
            .
          </p>
        ) : null}
      </div>

      {aprovar.error ? <Alert tone="error">{aprovar.error.message}</Alert> : null}
      <Button type="submit" disabled={aprovar.isPending}>
        {aprovar.isPending ? 'Homologando…' : 'Confirmar homologação'}
      </Button>
    </form>
  );
}
