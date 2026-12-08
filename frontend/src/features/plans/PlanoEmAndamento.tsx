// Plano já em andamento (seção Relatórios do plano): a nota "acompanhado desde" para todos e,
// para quem supervisiona (nunca o bolsista), os ajustes "acompanhar a partir de" e "avanço
// anterior". Tudo fica no histórico de auditoria.
import { useState } from 'react';
import {
  Aviso,
  Button,
  Data,
  Dialog,
  Panel,
  StatusTag,
  TextAreaField,
  TextField,
  useToast,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { hojeNoFuso } from '../../lib/formatos';
import type { ActivityDraft } from './planTypes';
import {
  atividadesFolha,
  useDecidirPedidoDeAvanco,
  usePedirAvanco,
  usePodePedirAvanco,
  useUltimoPedidoDeAvanco,
  useAcompanharAPartirDe,
  useAdesaoDoPlano,
  usePodeAjustarPlanoEmAndamento,
  useRegistrarAvancoAnterior,
  type PedidoDeAvanco,
} from './planoEmAndamentoApi';

function AcompanharDialog({
  planId,
  inicio,
  aberto,
  onFechar,
}: {
  planId: string;
  inicio: string | null;
  aberto: boolean;
  onFechar: () => void;
}) {
  const toast = useToast();
  const salvar = useAcompanharAPartirDe(planId);
  const [desde, setDesde] = useState(() => hojeNoFuso());
  const [justificativa, setJustificativa] = useState(
    'O plano começou antes de o laboratório usar o lab-manager.',
  );
  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      titulo="Plano já em andamento"
      descricao="Os prazos de relatório antes da data, sem relatório enviado, deixam de ser cobrados e não contam como atraso. Se mudar a data para trás depois, eles voltam."
      folha
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          salvar.mutate(
            { desde, justificativa: justificativa.trim() },
            {
              onSuccess: (r) => {
                toast.mostrar(
                  r.retirados > 0
                    ? `${r.retirados} prazo(s) anterior(es) dispensado(s).`
                    : 'Acompanhamento atualizado.',
                );
                onFechar();
              },
            },
          );
        }}
      >
        <TextField
          id={`acompanhar-desde-${planId}`}
          label="Acompanhar no lab-manager a partir de"
          type="date"
          min={inicio ?? undefined}
          max={hojeNoFuso()}
          value={desde}
          onChange={(e) => setDesde(e.target.value)}
        />
        <TextAreaField
          id={`acompanhar-justificativa-${planId}`}
          label="Justificativa"
          hint="Fica no histórico do plano. Pelo menos 10 caracteres."
          rows={3}
          maxLength={1000}
          value={justificativa}
          onChange={(e) => setJustificativa(e.target.value)}
        />
        {salvar.error ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(salvar.error, 'Não foi possível ajustar os prazos.')}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variante="secundario" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={salvar.isPending}>
            Dispensar prazos anteriores
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function AvancoAnteriorDialog({
  planId,
  atividades,
  declarado,
  aberto,
  onFechar,
  modo = 'registrar',
}: {
  planId: string;
  atividades: ActivityDraft[];
  declarado: Record<string, number>;
  aberto: boolean;
  onFechar: () => void;
  /** registrar: orientação/coordenação grava direto; pedir: o bolsista envia para homologação. */
  modo?: 'registrar' | 'pedir';
}) {
  const toast = useToast();
  const registrar = useRegistrarAvancoAnterior(planId);
  const pedir = usePedirAvanco(planId);
  const salvar = modo === 'pedir' ? pedir : registrar;
  const pedindo = modo === 'pedir';
  const folhas = atividadesFolha(atividades);
  const [valores, setValores] = useState<Record<string, number>>(() => ({ ...declarado }));
  const [justificativa, setJustificativa] = useState(
    pedindo
      ? ''
      : 'Trabalho feito antes de o plano entrar no lab-manager, conferido pela orientação.',
  );
  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      titulo={pedindo ? 'Registrar avanço' : 'Registrar avanço anterior'}
      descricao={
        pedindo
          ? 'Informe o quanto cada atividade já está pronta e conte o que você fez. O pedido vai para a homologação da orientação ou da coordenação; o progresso só muda depois que for homologado.'
          : 'O quanto cada atividade já estava pronta antes do lab-manager. Conta no progresso do plano, com o selo “declarado na adesão”. Deixe 0 para não declarar.'
      }
      largura="larga"
      folha
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const avancos = folhas
            .map((a) => ({ atividade: a.id, avanco: valores[a.id] ?? 0 }))
            .filter((v) => v.avanco > 0 || (declarado[v.atividade] ?? 0) > 0);
          salvar.mutate(
            { avancos, justificativa: justificativa.trim() },
            {
              onSuccess: () => {
                toast.mostrar(
                  pedindo ? 'Avanço enviado para homologação.' : 'Avanço anterior registrado.',
                );
                onFechar();
              },
            },
          );
        }}
      >
        <ul className="flex flex-col gap-2">
          {folhas.map((a) => (
            <li
              key={a.id}
              className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3 border-b border-linha pb-2"
            >
              <span className="text-texto-pequeno text-tinta" aria-hidden="true">
                {a.title.trim() || 'Atividade sem título'}
              </span>
              <TextField
                id={`avanco-${a.id}`}
                label={`Avanço de ${a.title}`}
                rotuloOculto
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={valores[a.id] ?? 0}
                onChange={(e) =>
                  setValores((v) => ({
                    ...v,
                    [a.id]: Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0))),
                  }))
                }
              />
            </li>
          ))}
        </ul>
        <TextAreaField
          id={`avanco-justificativa-${planId}`}
          label={pedindo ? 'O que você já fez' : 'Justificativa'}
          hint={
            pedindo
              ? 'Entregas, resultados, datas. Quem homologa lê isto. Pelo menos 10 caracteres.'
              : 'Fica no histórico do plano. Pelo menos 10 caracteres.'
          }
          rows={pedindo ? 5 : 3}
          maxLength={pedindo ? 2000 : 1000}
          value={justificativa}
          onChange={(e) => setJustificativa(e.target.value)}
        />
        {salvar.error ? (
          <Aviso tom="erro">
            {mensagemParaUsuario(salvar.error, 'Não foi possível registrar o avanço.')}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variante="secundario" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={salvar.isPending}>
            {pedindo ? 'Enviar para homologação' : 'Salvar avanço anterior'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** O pedido do bolsista: aguardando, homologado ou recusado; quem supervisiona decide aqui. */
function SituacaoDoPedido({
  planId,
  pedido,
  atividades,
  podeDecidir,
}: {
  planId: string;
  pedido: PedidoDeAvanco;
  atividades: ActivityDraft[];
  podeDecidir: boolean;
}) {
  const toast = useToast();
  const decidir = useDecidirPedidoDeAvanco(planId);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const titulo = (id: string) => atividades.find((a) => a.id === id)?.title ?? 'Atividade';

  if (pedido.status === 'APROVADO') {
    return (
      <p className="text-texto-meta text-tinta-suave">
        Último pedido de avanço homologado em{' '}
        <Data valor={pedido.decided_at ?? pedido.created_at} />.
      </p>
    );
  }
  if (pedido.status === 'RECUSADO') {
    return (
      <Aviso tom="atencao" titulo="O último pedido de avanço foi recusado">
        {pedido.decision_note}
      </Aviso>
    );
  }
  return (
    <Panel tom="superficie" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusTag situacao="aguardando" rotulo="Avanço aguardando homologação" />
        <span className="text-texto-meta text-tinta-suave">
          {pedido.requester?.full_name ?? 'Bolsista'} · <Data valor={pedido.created_at} />
        </span>
      </div>
      <ul className="flex flex-col gap-1 text-texto-pequeno text-tinta">
        {pedido.items.map((i) => (
          <li key={i.atividade}>
            {titulo(i.atividade)}: <span className="dado">{i.avanco}%</span>
          </li>
        ))}
      </ul>
      <p className="medida text-texto-pequeno whitespace-pre-line text-tinta-suave">
        {pedido.note}
      </p>
      {podeDecidir ? (
        recusando ? (
          <div className="flex flex-col gap-2">
            <TextAreaField
              id={`motivo-recusa-${pedido.id}`}
              label="Motivo da recusa (o bolsista recebe)"
              rows={2}
              maxLength={1000}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variante="perigo"
                carregando={decidir.isPending}
                onClick={() =>
                  decidir.mutate(
                    { pedido: pedido.id, aprovar: false, nota: motivo.trim() },
                    { onSuccess: () => toast.mostrar('Pedido recusado.') },
                  )
                }
              >
                Confirmar recusa
              </Button>
              <Button variante="secundario" onClick={() => setRecusando(false)}>
                Voltar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              carregando={decidir.isPending}
              onClick={() =>
                decidir.mutate(
                  { pedido: pedido.id, aprovar: true, nota: null },
                  { onSuccess: () => toast.mostrar('Avanço homologado.') },
                )
              }
            >
              Homologar avanço
            </Button>
            <Button variante="secundario" onClick={() => setRecusando(true)}>
              Recusar
            </Button>
          </div>
        )
      ) : null}
      {decidir.error ? (
        <Aviso tom="erro">{mensagemParaUsuario(decidir.error, 'Não foi possível decidir.')}</Aviso>
      ) : null}
    </Panel>
  );
}

export function PlanoEmAndamento({
  planId,
  inicio,
  atividades,
  declarado,
}: {
  planId: string;
  inicio: string | null;
  atividades: ActivityDraft[];
  declarado: Record<string, number>;
}) {
  const adesao = useAdesaoDoPlano(planId);
  const pode = usePodeAjustarPlanoEmAndamento(planId);
  const podePedir = usePodePedirAvanco(planId);
  const pedido = useUltimoPedidoDeAvanco(planId);
  const [aberto, setAberto] = useState<'prazos' | 'avanco' | 'pedir' | null>(null);
  const temDeclarado = Object.keys(declarado).length > 0;

  if (!adesao.data && !pode.data && !podePedir.data && !temDeclarado && !pedido.data) return null;

  return (
    <div className="mb-6 flex flex-col gap-3">
      {adesao.data ? (
        <p className="text-texto-pequeno text-tinta">
          Acompanhado no lab-manager desde{' '}
          <span className="dado">
            <Data valor={adesao.data.follow_from} />
          </span>
          {adesao.data.waived_slots > 0 ? (
            <>
              {' '}
              · <span className="dado">{adesao.data.waived_slots}</span> prazo(s) anterior(es)
              dispensado(s)
            </>
          ) : null}
          . <span className="text-tinta-suave">{adesao.data.note}</span>
        </p>
      ) : null}
      {temDeclarado ? (
        <p className="text-texto-meta text-tinta-suave">
          Parte do progresso foi declarada na adesão (trabalho anterior ao lab-manager).
        </p>
      ) : null}
      {pedido.data ? (
        <SituacaoDoPedido
          planId={planId}
          pedido={pedido.data}
          atividades={atividades}
          podeDecidir={Boolean(pode.data)}
        />
      ) : null}
      {podePedir.data ? (
        <div>
          <Button variante="secundario" onClick={() => setAberto('pedir')}>
            Registrar avanço
          </Button>
        </div>
      ) : null}
      {pode.data ? (
        <div className="flex flex-wrap gap-2">
          <Button variante="secundario" onClick={() => setAberto('prazos')}>
            Plano já em andamento
          </Button>
          <Button variante="secundario" onClick={() => setAberto('avanco')}>
            Registrar avanço anterior
          </Button>
        </div>
      ) : null}
      {aberto === 'prazos' ? (
        <AcompanharDialog planId={planId} inicio={inicio} aberto onFechar={() => setAberto(null)} />
      ) : null}
      {aberto === 'pedir' ? (
        <AvancoAnteriorDialog
          planId={planId}
          atividades={atividades}
          declarado={declarado}
          aberto
          modo="pedir"
          onFechar={() => setAberto(null)}
        />
      ) : null}
      {aberto === 'avanco' ? (
        <AvancoAnteriorDialog
          planId={planId}
          atividades={atividades}
          declarado={declarado}
          aberto
          onFechar={() => setAberto(null)}
        />
      ) : null}
    </div>
  );
}
