import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Aviso,
  Button,
  Checkbox,
  Data,
  RadioGroup,
  SelectField,
  TextField,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { formatarNumero } from '../../lib/formatos';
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
    erro: unknown;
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
          setCalculo({ chave, prazos: null, erro: e, origem: 'servidor' });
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
      <Aviso tom="atencao">
        O plano não tem início e fim de vigência. Peça ajustes ao pesquisador.
      </Aviso>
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
      <RadioGroup
        nome="frequencia"
        legenda="Frequência dos relatórios"
        valor={frequencia}
        onChange={setFrequencia}
        opcoes={[
          { valor: 'WEEKLY', rotulo: 'Semanal' },
          { valor: 'BIWEEKLY', rotulo: 'Quinzenal' },
          { valor: 'MONTHLY', rotulo: 'Mensal' },
        ]}
      />
      {frequencia === 'MONTHLY' ? (
        <TextField
          id="dia-mes"
          label="Dia do mês do prazo"
          type="number"
          inputMode="numeric"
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
      <Checkbox
        id="exigir-imagem"
        label="Exigir imagem nos relatórios"
        checked={exigirImagem}
        onChange={(e) => setExigirImagem(e.target.checked)}
      />

      <div aria-live="polite" className="rounded-controle bg-gelo-2 p-3 text-texto-pequeno">
        {erroCalculo ? (
          <p className="text-atrasado-texto">
            {mensagemParaUsuario(
              erroCalculo,
              'Não foi possível calcular a prévia dos prazos. A homologação continua possível.',
            )}
          </p>
        ) : null}
        {!erroCalculo && !prazos ? (
          <p className="text-tinta-suave">
            {engineStatus === 'ready' ? 'Calculando prazos…' : 'Preparando prévia dos prazos…'}
          </p>
        ) : null}
        {prazos ? (
          <p className="text-tinta">
            Serão cobrados{' '}
            <strong className="dado font-medium">{formatarNumero(prazos.length)} relatórios</strong>
            . Primeiros prazos:{' '}
            {prazos.slice(0, 3).map((p, i) => (
              <span key={p.due_date}>
                {i > 0 ? ', ' : ''}
                <Data valor={p.due_date} />
              </span>
            ))}
            .
          </p>
        ) : null}
      </div>

      {aprovar.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(aprovar.error, 'Não foi possível homologar. Tente de novo.')}
        </Aviso>
      ) : null}
      <Button type="submit" carregando={aprovar.isPending} largo>
        Confirmar homologação
      </Button>
    </form>
  );
}
