import { useState, type FormEvent } from 'react';
import {
  Aviso,
  Button,
  Data,
  Dialog,
  ErrorState,
  Section,
  SelectField,
  StatusTag,
  TextAreaField,
  TextField,
} from '../../components';
import { Plus } from '../../components/icones';
import {
  AGENCIAS,
  faixaDeAlerta,
  formatarReais,
  lerReais,
  MODALIDADES,
  mesesDeBolsa,
  mesesRestantes,
  ROTULO_AGENCIA,
  ROTULO_MODALIDADE,
  ROTULO_SITUACAO_BOLSA,
  totalPrevisto,
  type ScholarshipAgency,
  type ScholarshipModality,
  type ScholarshipStatus,
} from '../../lib/bolsas';
import { mensagemParaUsuario } from '../../lib/db';
import { hojeIsoLocal } from '../reports/reportUtils';
import { useBolsasDoPlano, useSalvarBolsa, useValoresDasBolsas, type Bolsa } from './bolsasApi';

/**
 * Bolsa do plano (Fase 2A, Bloco E). O bolsista e quem o orienta veem agência, modalidade e
 * prazo; a coordenação também vê e edita o valor mensal e o total previsto.
 */
export function BolsasDoPlano({
  planId,
  researcherId,
  modalidadeDoPlano,
  administra,
  fuso,
}: {
  planId: string;
  researcherId: string;
  modalidadeDoPlano: string;
  administra: boolean;
  fuso?: string;
}) {
  const bolsas = useBolsasDoPlano(planId);
  const lista = bolsas.data ?? [];
  const valores = useValoresDasBolsas(
    lista.map((b) => b.id),
    administra,
  );
  const [editando, setEditando] = useState<Bolsa | 'nova' | null>(null);
  const hoje = hojeIsoLocal(new Date(), fuso);

  if (bolsas.isLoading) return null;
  if (!administra && lista.length === 0 && !bolsas.error) return null;

  return (
    <Section
      titulo="Bolsa"
      descricao={
        administra
          ? 'Valores visíveis só para a coordenação.'
          : 'Agência, modalidade e prazo da bolsa vinculada a este plano.'
      }
      acao={
        administra ? (
          <Button
            variante="secundario"
            icone={<Plus size={16} />}
            onClick={() => setEditando('nova')}
          >
            Cadastrar bolsa
          </Button>
        ) : null
      }
    >
      {bolsas.error ? (
        <ErrorState
          compacto
          titulo="Não foi possível carregar a bolsa."
          erro={bolsas.error}
          onRetry={() => void bolsas.refetch()}
        />
      ) : lista.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">Nenhuma bolsa cadastrada neste plano.</p>
      ) : (
        <ul className="divide-y divide-linha border-y border-linha">
          {lista.map((b) => {
            const valor = valores.data?.get(b.id) ?? null;
            const faixa = b.status === 'ATIVA' ? faixaDeAlerta(diasEntre(hoje, b.end_date)) : null;
            return (
              <li key={b.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-tinta">
                    {ROTULO_MODALIDADE[b.modality]}
                    <span className="font-normal text-tinta-suave">
                      · {ROTULO_AGENCIA[b.agency]}
                      {b.agency_detail ? ` (${b.agency_detail})` : ''}
                    </span>
                    <SituacaoDaBolsa status={b.status} />
                    {faixa ? (
                      <StatusTag
                        situacao={faixa === 30 ? 'atrasado' : 'ajuste'}
                        rotulo={`Vence em até ${faixa} dias`}
                        icone="HourglassMedium"
                      />
                    ) : null}
                  </p>
                  <p className="mt-1 text-texto-pequeno text-tinta-suave">
                    <Data valor={b.start_date} fuso={fuso} /> a{' '}
                    <Data valor={b.end_date} fuso={fuso} /> ·{' '}
                    <span className="dado">{mesesDeBolsa(b.start_date, b.end_date)}</span> meses ·{' '}
                    <span className="dado">{mesesRestantes(b.start_date, b.end_date, hoje)}</span>{' '}
                    restantes
                  </p>
                  {administra ? (
                    <p className="mt-1 text-texto-pequeno text-tinta">
                      Valor mensal <span className="dado">{formatarReais(valor)}</span>
                      {valor ? (
                        <>
                          {' '}
                          · total previsto{' '}
                          <span className="dado">
                            {formatarReais(totalPrevisto(valor, b.start_date, b.end_date))}
                          </span>
                        </>
                      ) : null}
                    </p>
                  ) : null}
                  {b.notes ? (
                    <p className="medida mt-1 text-texto-pequeno text-tinta-suave">{b.notes}</p>
                  ) : null}
                </div>
                {administra ? (
                  <Button variante="discreto" onClick={() => setEditando(b)}>
                    Editar
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {administra ? (
        <Dialog
          aberto={editando !== null}
          onFechar={() => setEditando(null)}
          titulo={editando === 'nova' ? 'Cadastrar bolsa' : 'Editar bolsa'}
          largura="larga"
        >
          {editando ? (
            <FormularioDaBolsa
              key={editando === 'nova' ? 'nova' : editando.id}
              planId={planId}
              researcherId={researcherId}
              bolsa={editando === 'nova' ? null : editando}
              valorAtual={editando === 'nova' ? null : (valores.data?.get(editando.id) ?? null)}
              modalidadeDoPlano={modalidadeDoPlano}
              onFechar={() => setEditando(null)}
            />
          ) : null}
        </Dialog>
      ) : null}
    </Section>
  );
}

function diasEntre(deIso: string, ateIso: string): number {
  return Math.round(
    (Date.parse(`${ateIso}T00:00:00Z`) - Date.parse(`${deIso}T00:00:00Z`)) / 86_400_000,
  );
}

function SituacaoDaBolsa({ status }: { status: ScholarshipStatus }) {
  if (status === 'ATIVA') return null;
  return (
    <StatusTag
      situacao={status === 'SUSPENSA' ? 'ajuste' : 'neutro'}
      rotulo={ROTULO_SITUACAO_BOLSA[status]}
      icone={status === 'SUSPENSA' ? 'PauseCircle' : 'CheckCircle'}
    />
  );
}

function FormularioDaBolsa({
  planId,
  researcherId,
  bolsa,
  valorAtual,
  modalidadeDoPlano,
  onFechar,
}: {
  planId: string;
  researcherId: string;
  bolsa: Bolsa | null;
  valorAtual: number | null;
  modalidadeDoPlano: string;
  onFechar: () => void;
}) {
  const salvar = useSalvarBolsa();
  const modalidadeInicial: ScholarshipModality =
    bolsa?.modality ??
    (MODALIDADES.includes(modalidadeDoPlano as ScholarshipModality) &&
    modalidadeDoPlano !== 'SEM_BOLSA'
      ? (modalidadeDoPlano as ScholarshipModality)
      : 'IC_PIBIC');
  const [agencia, setAgencia] = useState<ScholarshipAgency>(bolsa?.agency ?? 'CNPQ');
  const [modalidade, setModalidade] = useState<ScholarshipModality>(modalidadeInicial);
  const [situacao, setSituacao] = useState<ScholarshipStatus>(bolsa?.status ?? 'ATIVA');
  const [erros, setErros] = useState<{ periodo?: string; valor?: string }>({});

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    const inicio = String(dados.get('inicio') ?? '');
    const fim = String(dados.get('fim') ?? '');
    const valorTexto = String(dados.get('valor') ?? '').trim();
    const valor = valorTexto ? lerReais(valorTexto) : null;
    const novos: typeof erros = {};
    if (!inicio || !fim) novos.periodo = 'Informe o início e o fim da bolsa.';
    else if (fim < inicio)
      novos.periodo = 'O fim da bolsa precisa ser igual ou posterior ao início.';
    if (valorTexto && valor === null) {
      novos.valor = 'Digite o valor em reais, como 700,00 (até R$ 100.000,00).';
    }
    setErros(novos);
    if (novos.periodo || novos.valor) return;
    salvar.mutate(
      {
        id: bolsa?.id,
        plan_id: planId,
        profile_id: researcherId,
        agency: agencia,
        agency_detail: String(dados.get('detalhe') ?? ''),
        modality: modalidade,
        start_date: inicio,
        end_date: fim,
        status: situacao,
        notes: String(dados.get('notas') ?? ''),
        monthly_amount_cents: valor,
      },
      { onSuccess: onFechar },
    );
  };

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <SelectField
        id="bolsa-agencia"
        label="Agência"
        value={agencia}
        onChange={(e) => setAgencia(e.target.value as ScholarshipAgency)}
      >
        {AGENCIAS.map((a) => (
          <option key={a} value={a}>
            {ROTULO_AGENCIA[a]}
          </option>
        ))}
      </SelectField>
      <TextField
        id="bolsa-detalhe"
        name="detalhe"
        label="Nome da agência ou programa (opcional)"
        placeholder="Ex.: FAPESPA, PROPESP/UFPA"
        maxLength={80}
        defaultValue={bolsa?.agency_detail ?? ''}
      />
      <SelectField
        id="bolsa-modalidade"
        label="Modalidade"
        value={modalidade}
        onChange={(e) => setModalidade(e.target.value as ScholarshipModality)}
      >
        {MODALIDADES.filter((m) => m !== 'SEM_BOLSA').map((m) => (
          <option key={m} value={m}>
            {ROTULO_MODALIDADE[m]}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="bolsa-situacao"
        label="Situação"
        value={situacao}
        onChange={(e) => setSituacao(e.target.value as ScholarshipStatus)}
      >
        {(['ATIVA', 'SUSPENSA', 'ENCERRADA'] as const).map((s) => (
          <option key={s} value={s}>
            {ROTULO_SITUACAO_BOLSA[s]}
          </option>
        ))}
      </SelectField>
      <TextField
        id="bolsa-inicio"
        name="inicio"
        label="Início"
        type="date"
        defaultValue={bolsa?.start_date ?? ''}
        error={erros.periodo}
      />
      <TextField
        id="bolsa-fim"
        name="fim"
        label="Fim"
        type="date"
        defaultValue={bolsa?.end_date ?? ''}
      />
      <TextField
        id="bolsa-valor"
        name="valor"
        label="Valor mensal em R$ (opcional)"
        inputMode="decimal"
        placeholder="700,00"
        hint="Visível só para a coordenação."
        className="dado"
        defaultValue={valorAtual ? (valorAtual / 100).toFixed(2).replace('.', ',') : ''}
        error={erros.valor}
      />
      <div className="sm:col-span-2">
        <TextAreaField
          id="bolsa-notas"
          name="notas"
          label="Observações (opcional)"
          maxLength={1000}
          rows={3}
          defaultValue={bolsa?.notes ?? ''}
        />
      </div>
      {salvar.error ? (
        <div className="sm:col-span-2">
          <Aviso tom="erro">
            {mensagemParaUsuario(salvar.error, 'Não foi possível salvar a bolsa. Tente de novo.')}
          </Aviso>
        </div>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
        <Button variante="secundario" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" carregando={salvar.isPending}>
          Salvar bolsa
        </Button>
      </div>
    </form>
  );
}
