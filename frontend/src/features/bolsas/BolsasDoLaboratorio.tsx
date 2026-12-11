import { Link } from 'react-router-dom';
import {
  Aviso,
  Carregando,
  Checkbox,
  Data,
  DataTable,
  ErrorState,
  Section,
  StatusTag,
} from '../../components';
import {
  formatarReais,
  ROTULO_AGENCIA,
  ROTULO_MODALIDADE,
  ROTULO_SITUACAO_BOLSA,
} from '../../lib/bolsas';
import { mensagemParaUsuario } from '../../lib/db';
import {
  useAcumuloDeBolsas,
  useBolsasDoLaboratorio,
  useDefinirAcumulo,
  type BolsaDoLaboratorio,
} from './bolsasApi';
import { Ajuda } from '../ajuda/Ajuda';

/**
 * Painel de bolsas do laboratório (Fase 2A, Bloco E), só para a coordenação: ordenado pelo
 * vencimento, com as faixas de 90, 60 e 30 dias e a opção de permitir acúmulo.
 */
export function BolsasDoLaboratorio({ labId, fuso }: { labId: string; fuso: string }) {
  const bolsas = useBolsasDoLaboratorio(labId);
  const acumulo = useAcumuloDeBolsas(labId);
  const definir = useDefinirAcumulo(labId);
  const lista = bolsas.data ?? [];
  const vencendo = lista.filter((b) => b.alert_band !== null).length;

  return (
    <Section
      titulo="Bolsas"
      ajuda={<Ajuda chave="bolsas" nome="Bolsas" />}
      descricao="Por vencimento. Valores visíveis só para a coordenação e a vice-coordenação."
    >
      {bolsas.isLoading ? (
        <Carregando rotulo="Carregando bolsas…" linhas={3} />
      ) : bolsas.error ? (
        <ErrorState
          compacto
          titulo="Não foi possível carregar as bolsas."
          erro={bolsas.error}
          onRetry={() => void bolsas.refetch()}
        />
      ) : lista.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">
          Nenhuma bolsa cadastrada. A bolsa se cadastra na página de cada plano.
        </p>
      ) : (
        <>
          {vencendo > 0 ? (
            <div className="mb-4">
              <Aviso tom="atencao">
                {vencendo === 1
                  ? '1 bolsa ativa vence nos próximos 90 dias.'
                  : `${vencendo} bolsas ativas vencem nos próximos 90 dias.`}
              </Aviso>
            </div>
          ) : null}
          <DataTable<BolsaDoLaboratorio>
            legenda="Bolsas do laboratório por vencimento"
            linhas={lista}
            chave={(b) => b.scholarship_id}
            colunas={[
              {
                chave: 'bolsista',
                titulo: 'Bolsista',
                principal: true,
                render: (b) => (
                  <span className="flex flex-col">
                    <span className="font-medium">{b.full_name}</span>
                    <Link
                      to={`/planos/${b.plan_id}`}
                      className="text-texto-meta text-petroleo-link underline-offset-2 hover:underline"
                    >
                      <span className="dado" translate="no">
                        {b.project_code}
                      </span>{' '}
                      · {b.plan_title}
                    </Link>
                  </span>
                ),
              },
              {
                chave: 'bolsa',
                titulo: 'Bolsa',
                render: (b) => (
                  <span>
                    {ROTULO_MODALIDADE[b.modality]}
                    <span className="block text-texto-meta text-tinta-suave">
                      {ROTULO_AGENCIA[b.agency]}
                      {b.agency_detail ? ` · ${b.agency_detail}` : ''}
                    </span>
                  </span>
                ),
              },
              {
                chave: 'fim',
                titulo: 'Fim',
                render: (b) => (
                  <span className="flex flex-col items-start gap-1">
                    <Data valor={b.end_date} fuso={fuso} />
                    <Situacao bolsa={b} />
                  </span>
                ),
              },
              {
                chave: 'meses',
                titulo: 'Meses restantes',
                numerico: true,
                prioridade: 3,
                render: (b) => b.months_left,
              },
              {
                chave: 'mensal',
                titulo: 'Valor mensal',
                numerico: true,
                render: (b) => formatarReais(b.monthly_amount_cents),
              },
              {
                chave: 'total',
                titulo: 'Total no período',
                numerico: true,
                prioridade: 3,
                render: (b) => formatarReais(b.total_amount_cents),
              },
            ]}
          />
        </>
      )}

      <div className="mt-6 max-w-xl">
        <Checkbox
          id={`acumulo-${labId}`}
          label="Permitir acúmulo de bolsas"
          hint="Desmarcado: a mesma pessoa não pode ter duas bolsas ativas no mesmo período neste laboratório."
          checked={acumulo.data ?? false}
          disabled={acumulo.isLoading || definir.isPending}
          onChange={(e) => definir.mutate(e.target.checked)}
        />
        {definir.error ? (
          <div className="mt-2">
            <Aviso tom="erro">
              {mensagemParaUsuario(definir.error, 'Não foi possível alterar a opção.')}
            </Aviso>
          </div>
        ) : null}
      </div>
    </Section>
  );
}

function Situacao({ bolsa: b }: { bolsa: BolsaDoLaboratorio }) {
  if (b.status !== 'ATIVA') {
    return (
      <StatusTag
        situacao={b.status === 'SUSPENSA' ? 'ajuste' : 'neutro'}
        rotulo={ROTULO_SITUACAO_BOLSA[b.status]}
        icone={b.status === 'SUSPENSA' ? 'PauseCircle' : 'CheckCircle'}
      />
    );
  }
  if (b.days_left < 0) {
    return <StatusTag situacao="neutro" rotulo="Prazo encerrado" icone="CheckCircle" />;
  }
  if (b.alert_band === null) return null;
  return (
    <StatusTag
      situacao={b.alert_band === 30 ? 'atrasado' : 'ajuste'}
      rotulo={b.days_left === 1 ? 'Vence em 1 dia' : `Vence em ${b.days_left} dias`}
      icone="HourglassMedium"
    />
  );
}
