// Fase 2B (H1): o que a coordenação faz na página do plano de outra pessoa: registrar alteração
// (nova versão, aviso e ciência), homologar o rascunho que ela escreveu, convite pendente, regras
// de relatório e transferência. Cada ação pede motivo; o banco audita.
import { useState, type FormEvent } from 'react';
import {
  Aviso,
  Button,
  Checkbox,
  Data,
  Panel,
  SelectField,
  TextAreaField,
  useToast,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import type { ReportFrequency } from '../../types/domain';
import { ApprovePanel } from './ApprovePanel';
import {
  linkDoConvite,
  usePesquisadoresDoProjeto,
  useRegistrarAlteracao,
  useRegrasDeRelatorio,
  useRenovarConvite,
  useTransferirPlano,
} from './coordenacaoApi';
import type { PlanMeta } from './planTypes';

const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const HOMOLOGADO = ['APPROVED', 'SUSPENDED', 'COMPLETED', 'CANCELLED'];

const motivoValido = (m: string) => m.trim().length >= 10;

export function PainelDaCoordenacao({
  meta,
  inicio,
  fim,
  alteracoesPendentes,
}: {
  meta: PlanMeta;
  inicio: string;
  fim: string;
  alteracoesPendentes: boolean;
}) {
  const homologado = HOMOLOGADO.includes(meta.status);
  // Só o plano criado pela coordenação nasce homologado; o do bolsista espera o envio dele.
  const rascunho =
    Boolean(meta.created_by) && (meta.status === 'DRAFT' || meta.status === 'NEEDS_REVISION');
  return (
    <Panel tom="superficie" aria-labelledby="painel-coordenacao">
      <h2 id="painel-coordenacao" className="text-texto font-semibold text-tinta">
        Coordenação do plano
      </h2>
      <p className="medida mt-1 text-texto-pequeno text-tinta-suave">
        Você pode editar este plano como coordenação, em qualquer situação. Num plano homologado,
        cada mudança vira uma nova versão quando você a registra, e o bolsista recebe um aviso para
        dar ciência.
      </p>
      <div className="mt-5 flex flex-col gap-8">
        {meta.researcher_id ? null : <ConvitePendente meta={meta} />}
        {homologado && alteracoesPendentes ? <RegistrarAlteracao planId={meta.id} /> : null}
        {rascunho ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-texto font-semibold text-tinta">Enviar já homologado</h3>
            <p className="medida text-texto-pequeno text-tinta-suave">
              Escreveu o plano pela coordenação? Homologue direto, sem esperar o envio do bolsista.
              {meta.researcher_id
                ? ''
                : ' Os prazos de relatório nascem quando o bolsista aceitar o convite.'}
            </p>
            {inicio && fim ? (
              <ApprovePanel
                planId={meta.id}
                startDate={inicio}
                endDate={fim}
                onAprovado={() => {}}
              />
            ) : (
              <Aviso tom="atencao">Preencha o início e o término do plano para homologar.</Aviso>
            )}
          </div>
        ) : null}
        {homologado && meta.status !== 'CANCELLED' ? <RegrasDeRelatorio meta={meta} /> : null}
        <Transferir meta={meta} />
      </div>
    </Panel>
  );
}

function ConvitePendente({ meta }: { meta: PlanMeta }) {
  const toast = useToast();
  const renovar = useRenovarConvite(meta.id);
  const convite = meta.pending_invite;
  // Hora de quando o painel abriu (ler o relógio a cada renderização quebra a pureza).
  const [agora] = useState(() => Date.now());
  const vencido = convite ? new Date(convite.expires_at).getTime() <= agora : true;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-texto font-semibold text-tinta">Aguardando o bolsista</h3>
      {convite && !vencido ? (
        <>
          <p className="medida text-texto-pequeno text-tinta">
            Mande este link para a pessoa
            {convite.invited_email ? (
              <>
                {' '}
                (<span className="dado">{convite.invited_email}</span>)
              </>
            ) : null}
            . Ele vale uma vez, até <Data valor={convite.expires_at} formato="dataHora" />. Ao criar
            a conta e aceitar, ela vira responsável pelo plano.
          </p>
          <p className="dado break-all rounded-controle border border-linha bg-gelo-superficie px-3 py-2 text-texto-pequeno">
            {linkDoConvite(convite.code)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variante="secundario"
              onClick={() =>
                void navigator.clipboard
                  ?.writeText(linkDoConvite(convite.code))
                  .then(() => toast.mostrar('Link copiado.'))
              }
            >
              Copiar o link
            </Button>
            <Button
              variante="discreto"
              carregando={renovar.isPending}
              onClick={() => renovar.mutate(convite.invited_email)}
            >
              Gerar outro link
            </Button>
          </div>
        </>
      ) : (
        <>
          <Aviso tom="atencao">O convite deste plano venceu.</Aviso>
          <div>
            <Button
              carregando={renovar.isPending}
              onClick={() => renovar.mutate(convite?.invited_email ?? null)}
            >
              Gerar novo convite
            </Button>
          </div>
        </>
      )}
      {renovar.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(renovar.error, 'Não foi possível gerar o convite.')}
        </Aviso>
      ) : null}
    </div>
  );
}

function RegistrarAlteracao({ planId }: { planId: string }) {
  const toast = useToast();
  const registrar = useRegistrarAlteracao(planId);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!motivoValido(motivo)) {
      setErro('Explique a alteração em pelo menos 10 caracteres.');
      return;
    }
    setErro(null);
    registrar.mutate(motivo.trim(), {
      onSuccess: (r) => {
        setMotivo('');
        toast.mostrar(`Alteração registrada como versão ${r.version_number}.`);
      },
    });
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={enviar} noValidate>
      <Aviso tom="atencao" titulo="Alterações da coordenação ainda não registradas">
        O bolsista já vê o texto novo. Registre a alteração para guardar a versão, refazer os prazos
        futuros (se a vigência mudou) e pedir a ciência dele.
      </Aviso>
      <TextAreaField
        id="motivo-alteracao"
        label="O que mudou e por quê"
        rows={3}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        error={erro ?? undefined}
      />
      {registrar.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(registrar.error, 'Não foi possível registrar a alteração.')}
        </Aviso>
      ) : null}
      <div>
        <Button type="submit" carregando={registrar.isPending}>
          Registrar alteração
        </Button>
      </div>
    </form>
  );
}

function RegrasDeRelatorio({ meta }: { meta: PlanMeta }) {
  const toast = useToast();
  const mudar = useRegrasDeRelatorio(meta.id);
  const [aberto, setAberto] = useState(false);
  const [frequencia, setFrequencia] = useState<ReportFrequency>(meta.report_frequency ?? 'MONTHLY');
  const [diaDaSemana, setDiaDaSemana] = useState(meta.due_weekday ?? 4);
  const [diaDoMes, setDiaDoMes] = useState(meta.due_day_of_month ?? 10);
  const [imagem, setImagem] = useState(meta.require_image);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const mensal = frequencia === 'MONTHLY';

  if (!aberto) {
    return (
      <div className="flex flex-col gap-2">
        <h3 className="text-texto font-semibold text-tinta">Regras de relatório</h3>
        <div>
          <Button variante="secundario" onClick={() => setAberto(true)}>
            Mudar frequência ou prazo
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!motivoValido(motivo)) {
          setErro('Explique a mudança em pelo menos 10 caracteres.');
          return;
        }
        setErro(null);
        mudar.mutate(
          {
            frequencia,
            diaDaSemana: mensal ? null : diaDaSemana,
            diaDoMes: mensal ? diaDoMes : null,
            exigeImagem: imagem,
            motivo: motivo.trim(),
          },
          {
            onSuccess: () => {
              setAberto(false);
              setMotivo('');
              toast.mostrar('Regras de relatório atualizadas. Os prazos futuros foram refeitos.');
            },
          },
        );
      }}
    >
      <h3 className="text-texto font-semibold text-tinta">Regras de relatório</h3>
      <p className="medida text-texto-pequeno text-tinta-suave">
        Os prazos futuros sem relatório são refeitos. Relatórios já enviados não mudam.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          id="regra-frequencia"
          label="Frequência"
          value={frequencia}
          onChange={(e) => setFrequencia(e.target.value as ReportFrequency)}
        >
          <option value="WEEKLY">Semanal</option>
          <option value="BIWEEKLY">Quinzenal</option>
          <option value="MONTHLY">Mensal</option>
        </SelectField>
        {mensal ? (
          <SelectField
            id="regra-dia-mes"
            label="Dia do prazo"
            value={String(diaDoMes)}
            onChange={(e) => setDiaDoMes(Number(e.target.value))}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                Dia {d}
              </option>
            ))}
          </SelectField>
        ) : (
          <SelectField
            id="regra-dia-semana"
            label="Dia do prazo"
            value={String(diaDaSemana)}
            onChange={(e) => setDiaDaSemana(Number(e.target.value))}
          >
            {DIAS.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </SelectField>
        )}
      </div>
      <Checkbox
        id="regra-imagem"
        label="Exigir imagem em cada relatório"
        checked={imagem}
        onChange={(e) => setImagem(e.target.checked)}
      />
      <TextAreaField
        id="regra-motivo"
        label="Motivo"
        rows={2}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        error={erro ?? undefined}
      />
      {mudar.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(mudar.error, 'Não foi possível mudar as regras.')}
        </Aviso>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" carregando={mudar.isPending}>
          Salvar e refazer os prazos
        </Button>
        <Button variante="discreto" onClick={() => setAberto(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function Transferir({ meta }: { meta: PlanMeta }) {
  const toast = useToast();
  const pessoas = usePesquisadoresDoProjeto(meta.project_id);
  const transferir = useTransferirPlano(meta.id);
  const [aberto, setAberto] = useState(false);
  const [pessoa, setPessoa] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const opcoes = (pessoas.data ?? []).filter((p) => p.id !== meta.researcher_id);

  if (!aberto) {
    return (
      <div className="flex flex-col gap-2">
        <h3 className="text-texto font-semibold text-tinta">Responsável pelo plano</h3>
        <div>
          <Button variante="secundario" onClick={() => setAberto(true)}>
            Transferir para outra pessoa
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!pessoa) {
          setErro('Escolha quem passa a ser responsável.');
          return;
        }
        if (!motivoValido(motivo)) {
          setErro('Explique a transferência em pelo menos 10 caracteres.');
          return;
        }
        setErro(null);
        transferir.mutate(
          { pessoa, motivo: motivo.trim() },
          {
            onSuccess: () => {
              setAberto(false);
              setMotivo('');
              toast.mostrar('Plano transferido.');
            },
          },
        );
      }}
    >
      <h3 className="text-texto font-semibold text-tinta">Transferir o plano</h3>
      <p className="medida text-texto-pequeno text-tinta-suave">
        Os relatórios já enviados continuam com quem os escreveu. As duas pessoas recebem aviso.
      </p>
      <SelectField
        id="transferir-pessoa"
        label="Nova pessoa responsável"
        value={pessoa}
        onChange={(e) => setPessoa(e.target.value)}
      >
        <option value="">Escolha…</option>
        {opcoes.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </SelectField>
      <TextAreaField
        id="transferir-motivo"
        label="Motivo"
        rows={2}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        error={erro ?? undefined}
      />
      {transferir.error ? (
        <Aviso tom="erro">
          {mensagemParaUsuario(transferir.error, 'Não foi possível transferir o plano.')}
        </Aviso>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" carregando={transferir.isPending}>
          Transferir
        </Button>
        <Button variante="discreto" onClick={() => setAberto(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
