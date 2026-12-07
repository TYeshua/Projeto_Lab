import { useMemo, useState } from 'react';

type Chamada = 'NONE' | 'LINK' | 'GOOGLE_MEET' | 'TEAMS';
import {
  Aviso,
  Button,
  Checkbox,
  Dialog,
  LevelTag,
  RadioGroup,
  SelectField,
  TextAreaField,
  TextField,
  useToast,
} from '../../components';
import { useGoogleAtivo } from '../conexoes/conexoesApi';
import { mensagemParaUsuario } from '../../lib/db';
import { hojeNoFuso } from '../../lib/formatos';
import type {
  AgendaEventKind,
  AnnouncementSeverity,
  CreatableScopes,
  DemandPriority,
} from '../../types/domain';
import {
  useCreateAgendaEvent,
  useCreateAnnouncement,
  useCreateDemand,
  useLabPeople,
} from './agendaApi';
import { ANNOUNCEMENT_SEVERITY_LABEL, DEMAND_PRIORITY_LABEL, EVENT_KIND_LABEL } from './icsExport';

interface EscopoInicial {
  labId?: string | null;
  projectId?: string | null;
}

function resolverEscopoInicial(scopes: CreatableScopes, inicial?: EscopoInicial) {
  const labPadrao =
    (inicial?.labId && scopes.labs.find((l) => l.id === inicial.labId)) || scopes.labs[0] || null;
  const projetosDoLab = labPadrao ? scopes.projects.filter((p) => p.lab_id === labPadrao.id) : [];
  const projetoPadrao =
    (inicial?.projectId && projetosDoLab.find((p) => p.id === inicial.projectId)?.id) ||
    (labPadrao && !labPadrao.can_lab_wide ? (projetosDoLab[0]?.id ?? '') : '');
  return {
    labId: labPadrao?.id ?? '',
    projectId: projetoPadrao,
  };
}

function SeletorDeEscopo({
  idPrefixo,
  scopes,
  labId,
  projectId,
  onChangeLab,
  onChangeProject,
}: {
  idPrefixo: string;
  scopes: CreatableScopes;
  labId: string;
  projectId: string;
  onChangeLab: (novoLabId: string, novoProjetoId: string) => void;
  onChangeProject: (novoProjetoId: string) => void;
}) {
  const labAtual = scopes.labs.find((l) => l.id === labId) ?? null;
  const projetos = useMemo(
    () => scopes.projects.filter((p) => p.lab_id === labId),
    [scopes.projects, labId],
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        id={`${idPrefixo}-lab`}
        label="Laboratório"
        value={labId}
        onChange={(e) => {
          const proximoLabId = e.target.value;
          const proximoLab = scopes.labs.find((l) => l.id === proximoLabId);
          const projs = scopes.projects.filter((p) => p.lab_id === proximoLabId);
          const proximoProj = proximoLab && !proximoLab.can_lab_wide ? (projs[0]?.id ?? '') : '';
          onChangeLab(proximoLabId, proximoProj);
        }}
      >
        {scopes.labs.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        id={`${idPrefixo}-projeto`}
        label="Projeto"
        value={projectId}
        onChange={(e) => onChangeProject(e.target.value)}
        hint={
          labAtual?.can_lab_wide
            ? 'Opcional: deixe em branco para valer para o laboratório inteiro.'
            : 'Escolha o projeto que você acompanha.'
        }
      >
        {labAtual?.can_lab_wide ? <option value="">Todo o laboratório</option> : null}
        {projetos.map((p) => (
          <option key={p.id} value={p.id}>
            {p.code} · {p.title}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

function SeletorDePessoas({
  idPrefixo,
  rotulo,
  dicaVazia,
  labId,
  projectId,
  selecionados,
  onToggle,
}: {
  idPrefixo: string;
  rotulo: string;
  dicaVazia: string;
  labId: string;
  projectId: string;
  selecionados: string[];
  onToggle: (userId: string) => void;
}) {
  const pessoas = useLabPeople(labId || null, projectId || null);
  const lista = pessoas.data ?? [];

  return (
    <fieldset className="rounded-controle border border-linha bg-gelo-superficie p-3">
      <legend className="px-1 text-texto-pequeno font-medium text-tinta">
        {rotulo}
        {selecionados.length > 0 ? (
          <span className="dado ml-2 text-texto-meta text-tinta-suave">
            ({selecionados.length} selecionado{selecionados.length === 1 ? '' : 's'})
          </span>
        ) : null}
      </legend>
      <p className="mb-2 text-texto-meta text-tinta-suave">{dicaVazia}</p>
      {pessoas.isLoading ? (
        <p className="text-texto-meta text-tinta-suave">Carregando equipe…</p>
      ) : lista.length === 0 ? (
        <p className="text-texto-meta text-tinta-suave">Nenhuma pessoa encontrada neste escopo.</p>
      ) : (
        <div className="grid max-h-44 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
          {lista.map((p) => (
            <Checkbox
              key={p.user_id}
              id={`${idPrefixo}-pessoa-${p.user_id}`}
              checked={selecionados.includes(p.user_id)}
              onChange={() => onToggle(p.user_id)}
              label={
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span>{p.full_name}</span>
                  {p.academic_level ? <LevelTag level={p.academic_level} /> : null}
                  {p.role_label ? (
                    <span className="text-texto-meta text-tinta-suave">· {p.role_label}</span>
                  ) : null}
                </span>
              }
            />
          ))}
        </div>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------- Nova demanda

export function CriarDemandaDialog({
  aberto,
  onFechar,
  scopes,
  inicial,
}: {
  aberto: boolean;
  onFechar: () => void;
  scopes: CreatableScopes;
  inicial?: EscopoInicial;
}) {
  const base = resolverEscopoInicial(scopes, inicial);
  const [labId, setLabId] = useState(base.labId);
  const [projectId, setProjectId] = useState(base.projectId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<DemandPriority>('NORMAL');
  const [dueDate, setDueDate] = useState(() => hojeNoFuso());
  const [dueTime, setDueTime] = useState('');
  const [assignees, setAssignees] = useState<string[]>([]);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const criar = useCreateDemand();
  const { mostrar: avisar } = useToast();

  const alternarPessoa = (uid: string) =>
    setAssignees((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const tituloLimpo = title.trim();
    if (tituloLimpo.length < 3) {
      setErroLocal('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    if (!dueDate) {
      setErroLocal('Informe a data limite da demanda.');
      return;
    }
    setErroLocal(null);
    criar.mutate(
      {
        labId,
        projectId: projectId || null,
        title: tituloLimpo,
        description: description.trim() || null,
        priority,
        dueDate,
        dueTime: dueTime || null,
        assigneeIds: assignees,
      },
      {
        onSuccess: () => {
          avisar('Demanda registrada e adicionada à agenda.');
          onFechar();
        },
      },
    );
  };

  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      folha
      titulo="Nova demanda"
      descricao="A demanda entra automaticamente na sua agenda e na agenda dos encarregados."
    >
      <form className="flex flex-col gap-4" onSubmit={enviar}>
        <SeletorDeEscopo
          idPrefixo="demanda"
          scopes={scopes}
          labId={labId}
          projectId={projectId}
          onChangeLab={(novoLab, novoProj) => {
            setLabId(novoLab);
            setProjectId(novoProj);
            setAssignees([]);
          }}
          onChangeProject={(novoProj) => {
            setProjectId(novoProj);
            setAssignees([]);
          }}
        />
        <TextField
          id="demanda-titulo"
          label="Título da demanda"
          placeholder="Ex.: Consolidar resultados para reunião com a empresa"
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <TextAreaField
          id="demanda-descricao"
          label="Descrição e critérios (opcional)"
          rows={3}
          maxLength={4000}
          placeholder="Detalhe entregas esperadas, links ou observações…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="demanda-data"
            label="Prazo"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <TextField
            id="demanda-hora"
            label="Horário (opcional)"
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
          />
          <SelectField
            id="demanda-prioridade"
            label="Prioridade"
            value={priority}
            onChange={(e) => setPriority(e.target.value as DemandPriority)}
          >
            {(['NORMAL', 'HIGH', 'URGENT'] as const).map((p) => (
              <option key={p} value={p}>
                {DEMAND_PRIORITY_LABEL[p]}
              </option>
            ))}
          </SelectField>
        </div>
        <SeletorDePessoas
          idPrefixo="demanda"
          rotulo="Encarregados"
          dicaVazia="Marque um ou mais encarregados. Se ninguém for marcado, a demanda fica para toda a equipe do escopo."
          labId={labId}
          projectId={projectId}
          selecionados={assignees}
          onToggle={alternarPessoa}
        />
        {erroLocal || criar.error ? (
          <Aviso tom="erro">
            {erroLocal ??
              mensagemParaUsuario(criar.error, 'Não foi possível criar a demanda. Tente de novo.')}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" type="button" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={criar.isPending}>
            Salvar demanda
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Marcar reunião / apresentação

export function CriarEventoDialog({
  aberto,
  onFechar,
  scopes,
  inicial,
}: {
  aberto: boolean;
  onFechar: () => void;
  scopes: CreatableScopes;
  inicial?: EscopoInicial;
}) {
  const base = resolverEscopoInicial(scopes, inicial);
  const [labId, setLabId] = useState(base.labId);
  const [projectId, setProjectId] = useState(base.projectId);
  const [kind, setKind] = useState<AgendaEventKind>('MEETING');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dataEvento, setDataEvento] = useState(() => hojeNoFuso());
  const [horaInicio, setHoraInicio] = useState('14:00');
  const [horaFim, setHoraFim] = useState('15:00');
  const [location, setLocation] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [chamada, setChamada] = useState<Chamada>('NONE');
  const [enviarConvites, setEnviarConvites] = useState(true);
  const googleAtivo = useGoogleAtivo();
  const [participants, setParticipants] = useState<string[]>([]);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const criar = useCreateAgendaEvent();
  const { mostrar: avisar } = useToast();

  const alternarPessoa = (uid: string) =>
    setParticipants((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const tituloLimpo = title.trim();
    if (tituloLimpo.length < 3) {
      setErroLocal('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    if (!dataEvento || !horaInicio) {
      setErroLocal('Informe a data e o horário de início.');
      return;
    }
    const urlLimpa = chamada === 'LINK' ? meetingUrl.trim() : '';
    if (chamada === 'LINK' && !urlLimpa) {
      setErroLocal('Cole o link da chamada (https://).');
      return;
    }
    if (urlLimpa && !/^https:\/\/\S+/.test(urlLimpa)) {
      setErroLocal('O link da reunião precisa começar com https://.');
      return;
    }
    const inicio = new Date(`${dataEvento}T${horaInicio}:00`);
    const fim = horaFim ? new Date(`${dataEvento}T${horaFim}:00`) : null;
    if (Number.isNaN(inicio.getTime())) {
      setErroLocal('Data ou horário de início inválido.');
      return;
    }
    if (fim && (Number.isNaN(fim.getTime()) || fim < inicio)) {
      setErroLocal('O horário de término precisa ser depois do início.');
      return;
    }
    setErroLocal(null);
    criar.mutate(
      {
        labId,
        projectId: projectId || null,
        kind,
        title: tituloLimpo,
        description: description.trim() || null,
        startsAt: inicio.toISOString(),
        endsAt: fim ? fim.toISOString() : null,
        location: location.trim() || null,
        meetingUrl: urlLimpa || null,
        participantIds: participants,
        callProvider: chamada,
        sendInvites: enviarConvites,
      },
      {
        onSuccess: () => {
          avisar(
            googleAtivo
              ? 'Compromisso salvo. Enviando para o seu Google Agenda…'
              : 'Compromisso salvo na agenda.',
          );
          onFechar();
        },
      },
    );
  };

  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      folha
      titulo="Marcar reunião ou apresentação"
      descricao="O compromisso fica salvo automaticamente na agenda de quem marcou e dos participantes."
    >
      <form className="flex flex-col gap-4" onSubmit={enviar}>
        <SeletorDeEscopo
          idPrefixo="evento"
          scopes={scopes}
          labId={labId}
          projectId={projectId}
          onChangeLab={(novoLab, novoProj) => {
            setLabId(novoLab);
            setProjectId(novoProj);
            setParticipants([]);
          }}
          onChangeProject={(novoProj) => {
            setProjectId(novoProj);
            setParticipants([]);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            id="evento-tipo"
            label="Tipo"
            value={kind}
            onChange={(e) => setKind(e.target.value as AgendaEventKind)}
          >
            {(['MEETING', 'PRESENTATION', 'SEMINAR', 'DEADLINE', 'OTHER'] as const).map((k) => (
              <option key={k} value={k}>
                {EVENT_KIND_LABEL[k]}
              </option>
            ))}
          </SelectField>
          <div className="sm:col-span-2">
            <TextField
              id="evento-titulo"
              label="Título"
              placeholder="Ex.: Apresentação de resultados para a empresa parceira"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            id="evento-data"
            label="Data"
            type="date"
            value={dataEvento}
            onChange={(e) => setDataEvento(e.target.value)}
          />
          <TextField
            id="evento-inicio"
            label="Início"
            type="time"
            value={horaInicio}
            onChange={(e) => setHoraInicio(e.target.value)}
          />
          <TextField
            id="evento-fim"
            label="Término (opcional)"
            type="time"
            value={horaFim}
            onChange={(e) => setHoraFim(e.target.value)}
          />
        </div>
        <TextField
          id="evento-local"
          label="Local (opcional)"
          placeholder="Ex.: Sala 204 · Bloco de Engenharia"
          maxLength={240}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
        <RadioGroup<Chamada>
          nome="evento-chamada"
          legenda="Chamada"
          valor={chamada}
          onChange={setChamada}
          opcoes={[
            { valor: 'NONE', rotulo: 'Nenhuma' },
            { valor: 'LINK', rotulo: 'Colar link' },
            {
              valor: 'GOOGLE_MEET',
              rotulo: 'Google Meet',
              desabilitada: !googleAtivo,
              dica: googleAtivo
                ? 'O link é criado no seu Google Agenda e aparece aqui.'
                : 'Conecte sua agenda Google em Meu perfil → Conexões.',
            },
            {
              valor: 'TEAMS',
              rotulo: 'Microsoft Teams',
              desabilitada: true,
              dica: 'Ainda não disponível no lab-manager.',
            },
          ]}
        />
        {chamada === 'LINK' ? (
          <TextField
            id="evento-link"
            label="Link da videochamada"
            type="url"
            placeholder="https://…"
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
          />
        ) : null}
        {googleAtivo ? (
          <Checkbox
            id="evento-convites"
            label="Enviar convite por e-mail aos participantes"
            hint="O convite sai do seu Google Agenda e entra na agenda de cada participante."
            checked={enviarConvites}
            onChange={(e) => setEnviarConvites(e.target.checked)}
          />
        ) : null}
        <TextAreaField
          id="evento-pauta"
          label="Pauta ou orientações (opcional)"
          rows={3}
          maxLength={4000}
          placeholder="Tópicos que serão discutidos ou materiais a trazer…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <SeletorDePessoas
          idPrefixo="evento"
          rotulo="Participantes"
          dicaVazia="Selecione quem participa. Se deixar sem seleção, todos os membros do escopo veem o compromisso."
          labId={labId}
          projectId={projectId}
          selecionados={participants}
          onToggle={alternarPessoa}
        />
        {erroLocal || criar.error ? (
          <Aviso tom="erro">
            {erroLocal ??
              mensagemParaUsuario(
                criar.error,
                'Não foi possível salvar o compromisso. Tente de novo.',
              )}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" type="button" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={criar.isPending}>
            Agendar compromisso
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Enviar aviso

export function CriarAvisoDialog({
  aberto,
  onFechar,
  scopes,
  inicial,
}: {
  aberto: boolean;
  onFechar: () => void;
  scopes: CreatableScopes;
  inicial?: EscopoInicial;
}) {
  const base = resolverEscopoInicial(scopes, inicial);
  const [labId, setLabId] = useState(base.labId);
  const [projectId, setProjectId] = useState(base.projectId);
  const [severity, setSeverity] = useState<AnnouncementSeverity>('INFO');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [referenceDate, setReferenceDate] = useState('');
  const [targets, setTargets] = useState<string[]>([]);
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const criar = useCreateAnnouncement();
  const { mostrar: avisar } = useToast();

  const alternarPessoa = (uid: string) =>
    setTargets((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const tituloLimpo = title.trim();
    const textoLimpo = body.trim();
    if (tituloLimpo.length < 3) {
      setErroLocal('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    if (!textoLimpo) {
      setErroLocal('Escreva a mensagem do aviso.');
      return;
    }
    setErroLocal(null);
    criar.mutate(
      {
        labId,
        projectId: projectId || null,
        title: tituloLimpo,
        body: textoLimpo,
        severity,
        referenceDate: referenceDate || null,
        targetUserIds: targets,
      },
      {
        onSuccess: () => {
          avisar(
            referenceDate
              ? 'Aviso enviado e registrado na agenda.'
              : 'Aviso enviado para os destinatários.',
          );
          onFechar();
        },
      },
    );
  };

  return (
    <Dialog
      aberto={aberto}
      onFechar={onFechar}
      folha
      titulo="Enviar aviso"
      descricao="Envie comunicados para o laboratório, um projeto ou pessoas específicas, com confirmação de ciência."
    >
      <form className="flex flex-col gap-4" onSubmit={enviar}>
        <SeletorDeEscopo
          idPrefixo="aviso"
          scopes={scopes}
          labId={labId}
          projectId={projectId}
          onChangeLab={(novoLab, novoProj) => {
            setLabId(novoLab);
            setProjectId(novoProj);
            setTargets([]);
          }}
          onChangeProject={(novoProj) => {
            setProjectId(novoProj);
            setTargets([]);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            id="aviso-nivel"
            label="Importância"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as AnnouncementSeverity)}
          >
            {(['INFO', 'IMPORTANT', 'URGENT'] as const).map((s) => (
              <option key={s} value={s}>
                {ANNOUNCEMENT_SEVERITY_LABEL[s]}
              </option>
            ))}
          </SelectField>
          <div className="sm:col-span-2">
            <TextField
              id="aviso-data"
              label="Data na agenda (opcional)"
              type="date"
              hint="Se preenchida, este aviso aparece automaticamente na agenda nessa data."
              value={referenceDate}
              onChange={(e) => setReferenceDate(e.target.value)}
            />
          </div>
        </div>
        <TextField
          id="aviso-titulo"
          label="Assunto"
          placeholder="Ex.: Mudança de horário do laboratório na sexta-feira"
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <TextAreaField
          id="aviso-mensagem"
          label="Mensagem"
          rows={4}
          maxLength={4000}
          placeholder="Escreva o aviso de forma objetiva…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <SeletorDePessoas
          idPrefixo="aviso"
          rotulo="Destinatários"
          dicaVazia="Deixe sem seleção para enviar a todos os membros ativos do escopo escolhido."
          labId={labId}
          projectId={projectId}
          selecionados={targets}
          onToggle={alternarPessoa}
        />
        {erroLocal || criar.error ? (
          <Aviso tom="erro">
            {erroLocal ??
              mensagemParaUsuario(criar.error, 'Não foi possível enviar o aviso. Tente de novo.')}
          </Aviso>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variante="secundario" type="button" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={criar.isPending}>
            Enviar aviso
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
