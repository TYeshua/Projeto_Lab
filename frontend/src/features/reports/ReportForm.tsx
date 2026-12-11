import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import {
  Aviso,
  Confirmacao,
  BarraProgresso,
  Button,
  Checkbox,
  ErrorSummary,
  IconButton,
  LiveStatus,
  Panel,
  TextAreaField,
  TextField,
  type ErroDeCampo,
  type PedidoDeConfirmacao,
} from '../../components';
import { Camera, Link as LinkIcone, Plus, Trash } from '../../components/icones';
import type { PeriodicReportDetail, PlanTeamMember } from '../../types/domain';
import type { ActivityDraft } from '../plans/planTypes';
import {
  clearLocalReportDraft,
  rascunhoAindaValido,
  readLocalReportDraft,
  saveLocalReportDraft,
  type LocalDraftLink,
  type LocalDraftOutOfScope,
  type LocalReportDraft,
} from './localReportDraft';
import {
  createSignedEvidenceUrl,
  removeEvidenceObject,
  uploadCompressedEvidence,
  type ActivitySubmissionInput,
  type EvidenceSubmissionInput,
  type UploadedEvidenceImage,
} from './reportApi';
import { atividadesDoPeriodo } from './reportUtils';
import { useComposeTimer } from './useComposeTimer';
import { formatarPeriodo, formatarTamanho } from '../../lib/formatos';
import { mensagemParaUsuario } from '../../lib/db';

const MAX_IMAGES = 6;
const MAX_LINKS = 5;
const PROGRESS_OPTIONS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
const LIMITE_FEITO = 4000;
const LIMITE_OUTROS = 2000;

interface FormImageItem {
  localId: string;
  status: 'uploading' | 'ready' | 'error';
  progress: number;
  storage_path: string | null;
  previewUrl: string | null;
  sizeBytes: number | null;
  caption: string;
  error: string | null;
  fromServer?: boolean;
}

export interface ReportFormSubmitData {
  reportId: string;
  didText: string;
  blockedText: string;
  nextText: string;
  activities: ActivitySubmissionInput[];
  evidences: EvidenceSubmissionInput[];
  removedStoragePaths: string[];
  composeSeconds: number;
}

export interface ReportFormProps {
  planId: string;
  slotId: string;
  planStartDate: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  requireImage: boolean;
  scheduleActivities: readonly ActivityDraft[];
  equipe?: readonly PlanTeamMember[];
  existingReport?: PeriodicReportDetail | null;
  submitting?: boolean;
  submitError?: string | null;
  onSubmitReport: (data: ReportFormSubmitData) => Promise<void>;
  uploadImageFn?: (
    planId: string,
    slotId: string,
    file: File,
    onProgress?: (percent: number) => void,
  ) => Promise<UploadedEvidenceImage>;
  removeImageFn?: (storagePath: string) => Promise<void>;
  resolveSignedUrlFn?: (storagePath: string) => Promise<string>;
}

function meses(a: ActivityDraft): string {
  return a.start_month === a.end_month
    ? `mês ${a.start_month}`
    : `meses ${a.start_month}–${a.end_month}`;
}

function Contador({ atual, limite }: { atual: number; limite: number }) {
  return (
    <span className="dado">
      {atual}/{limite}
    </span>
  );
}

export function ReportForm({
  planId,
  slotId,
  planStartDate,
  periodStart,
  periodEnd,
  requireImage,
  scheduleActivities,
  equipe = [],
  existingReport = null,
  submitting = false,
  submitError = null,
  onSubmitReport,
  uploadImageFn = uploadCompressedEvidence,
  removeImageFn = removeEvidenceObject,
  resolveSignedUrlFn = createSignedEvidenceUrl,
}: ReportFormProps) {
  const isResubmit = Boolean(existingReport && existingReport.status === 'NEEDS_ADJUSTMENT');
  const [reportId] = useState<string>(() => existingReport?.id ?? crypto.randomUUID());

  const defaultSelectedActivities = useMemo(() => {
    if (existingReport) {
      const map: Record<string, number | null> = {};
      for (const act of existingReport.activities) {
        if (!act.is_out_of_scope && act.activity_id) {
          map[act.activity_id] = act.reported_progress;
        }
      }
      return map;
    }
    const sugeridas = atividadesDoPeriodo(
      scheduleActivities,
      planStartDate,
      periodStart,
      periodEnd,
    );
    const map: Record<string, number | null> = {};
    for (const act of sugeridas) {
      map[act.id] = 0;
    }
    return map;
  }, [existingReport, scheduleActivities, planStartDate, periodStart, periodEnd]);

  const initialServerImagePaths = useMemo(
    () =>
      new Set(
        (existingReport?.evidences ?? [])
          .filter((e) => e.type === 'IMAGE' && e.storage_path)
          .map((e) => e.storage_path as string),
      ),
    [existingReport],
  );

  const [didText, setDidText] = useState(existingReport?.did_text ?? '');
  const [blockedText, setBlockedText] = useState(existingReport?.blocked_text ?? '');
  const [nextText, setNextText] = useState(existingReport?.next_text ?? '');
  const [selectedActivities, setSelectedActivities] =
    useState<Record<string, number | null>>(defaultSelectedActivities);
  const [outOfScope, setOutOfScope] = useState<LocalDraftOutOfScope[]>(() =>
    (existingReport?.activities ?? [])
      .filter((a) => a.is_out_of_scope && a.out_of_scope_title)
      .map((a) => ({
        id: a.id,
        title: a.out_of_scope_title as string,
        progress: a.reported_progress,
      })),
  );
  const [newOutOfScopeTitle, setNewOutOfScopeTitle] = useState('');
  const [showOutOfScopeInput, setShowOutOfScopeInput] = useState(false);

  const [images, setImages] = useState<FormImageItem[]>(() =>
    (existingReport?.evidences ?? [])
      .filter((e) => e.type === 'IMAGE' && e.storage_path)
      .map((e) => ({
        localId: e.id,
        status: 'ready' as const,
        progress: 100,
        storage_path: e.storage_path as string,
        previewUrl: null,
        sizeBytes: null,
        caption: e.caption ?? '',
        error: null,
        fromServer: true,
      })),
  );

  const [links, setLinks] = useState<LocalDraftLink[]>(() =>
    (existingReport?.evidences ?? [])
      .filter((e) => e.type === 'EXTERNAL_LINK' && e.url)
      .map((e) => ({
        id: e.id,
        url: e.url as string,
        caption: e.caption ?? '',
      })),
  );

  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const [erros, setErros] = useState<ErroDeCampo[]>([]);
  const [tentativa, setTentativa] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [rascunhoSalvoEm, setRascunhoSalvoEm] = useState<Date | null>(null);
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  // Rascunho do aparelho só se for mais novo que a última versão enviada (plano compartilhado:
  // outra pessoa pode ter reenviado depois). O velho é descartado no efeito abaixo.
  const ultimaVersaoNoServidor = existingReport
    ? (existingReport.resubmitted_at ?? existingReport.submitted_at)
    : null;
  const [rascunhoVencido] = useState<boolean>(() => {
    const lido = readLocalReportDraft(planId, slotId);
    return Boolean(lido && !rascunhoAindaValido(lido, ultimaVersaoNoServidor));
  });
  const [pendingDraft, setPendingDraft] = useState<LocalReportDraft | null>(() => {
    const lido = readLocalReportDraft(planId, slotId);
    return lido && rascunhoAindaValido(lido, ultimaVersaoNoServidor) ? lido : null;
  });
  useEffect(() => {
    if (rascunhoVencido) clearLocalReportDraft(planId, slotId);
  }, [rascunhoVencido, planId, slotId]);
  const { getElapsedSeconds, addDraftSeconds } = useComposeTimer(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imagesCountRef = useRef(images.length);
  useEffect(() => {
    imagesCountRef.current = images.length;
  }, [images.length]);

  // Carrega URLs assinadas para imagens já salvas (modo reenvio ou rascunho restaurado)
  useEffect(() => {
    const missingPreview = images.filter(
      (img) => img.status === 'ready' && img.storage_path && !img.previewUrl,
    );
    if (missingPreview.length === 0) return;
    let active = true;

    void Promise.all(
      missingPreview.map(async (img) => {
        try {
          const url = await resolveSignedUrlFn(img.storage_path as string);
          return { localId: img.localId, url };
        } catch {
          return { localId: img.localId, url: null };
        }
      }),
    ).then((resolved) => {
      if (!active) return;
      const byId = new Map(resolved.map((r) => [r.localId, r.url]));
      setImages((prev) =>
        prev.map((img) => {
          const signed = byId.get(img.localId);
          return signed ? { ...img, previewUrl: signed } : img;
        }),
      );
    });

    return () => {
      active = false;
    };
  }, [images, resolveSignedUrlFn]);

  // Salva rascunho local no localStorage (somente após o usuário interagir ou descartar o banner)
  useEffect(() => {
    if (pendingDraft) return;
    const readyImages = images
      .filter((img) => img.status === 'ready' && img.storage_path)
      .map((img) => ({
        storage_path: img.storage_path as string,
        caption: img.caption,
        sizeBytes: img.sizeBytes ?? 0,
      }));
    const hasContent =
      didText.trim().length > 0 ||
      blockedText.trim().length > 0 ||
      nextText.trim().length > 0 ||
      outOfScope.length > 0 ||
      readyImages.length > 0 ||
      links.length > 0;
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      saveLocalReportDraft(planId, slotId, {
        didText,
        blockedText,
        nextText,
        selectedActivities,
        outOfScope,
        images: readyImages,
        links,
        composeSeconds: getElapsedSeconds(),
      });
      setRascunhoSalvoEm(new Date());
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    planId,
    slotId,
    pendingDraft,
    didText,
    blockedText,
    nextText,
    selectedActivities,
    outOfScope,
    images,
    links,
    getElapsedSeconds,
  ]);

  const latestAdjustmentReview = useMemo(() => {
    if (!isResubmit || !existingReport) return null;
    const revs = [...existingReport.reviews]
      .filter((r) => r.action === 'REQUEST_ADJUSTMENT' && r.comment)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return revs[0] ?? null;
  }, [existingReport, isResubmit]);

  const readyImagesCount = images.filter((i) => i.status === 'ready' && i.storage_path).length;
  const anyUploading = images.some((i) => i.status === 'uploading');
  const blockedByRequiredImage = requireImage && readyImagesCount === 0;
  const erroDe = (campoId: string) => erros.find((e) => e.campoId === campoId)?.mensagem;

  async function handleFilesAdded(fileList: FileList | File[]): Promise<void> {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setImageFeedback(null);
    let currentCount = imagesCountRef.current;

    for (const file of incoming) {
      if (currentCount >= MAX_IMAGES) {
        setImageFeedback(`Você pode anexar no máximo ${MAX_IMAGES} imagens por relatório.`);
        break;
      }

      const localId = crypto.randomUUID();
      const localPreview =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : null;

      currentCount += 1;
      imagesCountRef.current = currentCount;

      setImages((prev) => [
        ...prev,
        {
          localId,
          status: 'uploading',
          progress: 5,
          storage_path: null,
          previewUrl: localPreview,
          sizeBytes: null,
          caption: '',
          error: null,
        },
      ]);

      try {
        const uploaded = await uploadImageFn(planId, slotId, file, (pct) => {
          setImages((prev) =>
            prev.map((item) => (item.localId === localId ? { ...item, progress: pct } : item)),
          );
        });
        setImages((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? {
                  ...item,
                  status: 'ready',
                  progress: 100,
                  storage_path: uploaded.storage_path,
                  sizeBytes: uploaded.sizeBytes,
                  previewUrl: uploaded.previewUrl || item.previewUrl,
                  error: null,
                }
              : item,
          ),
        );
      } catch (err) {
        currentCount = Math.max(0, currentCount - 1);
        imagesCountRef.current = currentCount;
        setImageFeedback(
          mensagemParaUsuario(
            err,
            'Não foi possível enviar a imagem. Verifique a conexão e tente de novo.',
          ),
        );
        setImages((prev) => prev.filter((item) => item.localId !== localId));
      }
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>): void {
    const files: File[] = [];
    if (event.clipboardData?.files && event.clipboardData.files.length > 0) {
      files.push(...Array.from(event.clipboardData.files));
    } else if (event.clipboardData?.items) {
      for (const item of Array.from(event.clipboardData.items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (files.length > 0) {
      event.preventDefault();
      void handleFilesAdded(files);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      void handleFilesAdded(event.dataTransfer.files);
    }
  }

  function handleRemoveImage(item: FormImageItem): void {
    setImages((prev) => prev.filter((i) => i.localId !== item.localId));
    // Se a imagem foi enviada agora (não fazia parte do relatório anterior), remove já do bucket.
    if (item.storage_path && !initialServerImagePaths.has(item.storage_path)) {
      void removeImageFn(item.storage_path);
    }
  }

  function toggleActivity(activityId: string): void {
    setSelectedActivities((prev) => {
      if (activityId in prev) {
        const next = { ...prev };
        delete next[activityId];
        return next;
      }
      return { ...prev, [activityId]: 0 };
    });
  }

  function addOutOfScopeActivity(): void {
    const trimmed = newOutOfScopeTitle.trim();
    if (!trimmed) return;
    setOutOfScope((prev) => [...prev, { id: crypto.randomUUID(), title: trimmed, progress: null }]);
    setNewOutOfScopeTitle('');
    setShowOutOfScopeInput(false);
  }

  function restoreDraft(): void {
    if (!pendingDraft) return;
    setDidText(pendingDraft.didText);
    setBlockedText(pendingDraft.blockedText);
    setNextText(pendingDraft.nextText);
    setSelectedActivities(pendingDraft.selectedActivities);
    setOutOfScope(pendingDraft.outOfScope);
    setImages(
      pendingDraft.images.map((img) => ({
        localId: crypto.randomUUID(),
        status: 'ready' as const,
        progress: 100,
        storage_path: img.storage_path,
        previewUrl: null,
        sizeBytes: img.sizeBytes || null,
        caption: img.caption,
        error: null,
        fromServer: initialServerImagePaths.has(img.storage_path),
      })),
    );
    setLinks(pendingDraft.links);
    if (pendingDraft.composeSeconds && pendingDraft.composeSeconds > 0) {
      addDraftSeconds(pendingDraft.composeSeconds);
    }
    setPendingDraft(null);
  }

  function discardDraft(): void {
    clearLocalReportDraft(planId, slotId);
    setPendingDraft(null);
  }

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();

    const activitiesPayload: ActivitySubmissionInput[] = [
      ...Object.entries(selectedActivities).map(([activityId, progress]) => ({
        activity_id: activityId,
        reported_progress: progress,
      })),
      ...outOfScope.map((o) => ({
        out_of_scope_title: o.title,
        reported_progress: o.progress,
      })),
    ];

    const cleanedLinks = links
      .map((l) => ({ ...l, url: l.url.trim(), caption: l.caption.trim() }))
      .filter((l) => l.url.length > 0);

    // Resumo de erros (padrão GOV.UK): todos os problemas de uma vez, cada um leva ao campo.
    const novos: ErroDeCampo[] = [];
    if (!didText.trim()) {
      novos.push({ campoId: 'relatorio-o-que-fiz', mensagem: 'Conte o que você fez no período.' });
    }
    if (activitiesPayload.length === 0) {
      novos.push({
        campoId: scheduleActivities[0]
          ? `ativ-check-${scheduleActivities[0].id}`
          : 'botao-atividade-fora',
        mensagem: 'Marque ao menos uma atividade do plano ou registre uma atividade fora do plano.',
      });
    }
    if (anyUploading) {
      novos.push({ campoId: 'botao-imagem', mensagem: 'Aguarde o fim do envio das imagens.' });
    }
    if (blockedByRequiredImage) {
      novos.push({
        campoId: 'botao-imagem',
        mensagem: 'Este plano exige ao menos uma imagem antes do envio.',
      });
    }
    for (const l of cleanedLinks) {
      if (!l.url.startsWith('https://')) {
        novos.push({
          campoId: `link-url-${l.id}`,
          mensagem: 'Cada link de evidência deve começar com https://.',
        });
      }
    }
    setErros(novos);
    if (novos.length > 0) {
      setTentativa((t) => t + 1);
      return;
    }

    const readyImgs = images.filter((i) => i.status === 'ready' && i.storage_path);
    const keptServerPaths = new Set(readyImgs.map((i) => i.storage_path as string));
    const removedStoragePaths = [...initialServerImagePaths].filter((p) => !keptServerPaths.has(p));

    const evidencesPayload: EvidenceSubmissionInput[] = [
      ...readyImgs.map((img) => ({
        type: 'IMAGE' as const,
        storage_path: img.storage_path as string,
        caption: img.caption.trim() || undefined,
        mime_type: 'image/webp',
      })),
      ...cleanedLinks.map((l) => ({
        type: 'EXTERNAL_LINK' as const,
        url: l.url,
        caption: l.caption || undefined,
      })),
    ];

    await onSubmitReport({
      reportId,
      didText: didText.trim(),
      blockedText,
      nextText,
      activities: activitiesPayload,
      evidences: evidencesPayload,
      removedStoragePaths,
      composeSeconds: Math.max(1, getElapsedSeconds()),
    });

    clearLocalReportDraft(planId, slotId);
  }

  const tituloSecao = 'text-texto-destaque font-semibold text-tinta';

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      className="flex flex-col gap-8 baixa:mx-auto baixa:w-full baixa:max-w-[40rem]"
    >
      {latestAdjustmentReview ? (
        <Panel tom="ajuste" as="div">
          <p className="font-semibold text-ajuste-texto">
            Ajuste pedido por {latestAdjustmentReview.reviewer?.full_name ?? 'supervisor(a)'}
          </p>
          <p className="mt-1 whitespace-pre-line wrap-break-word text-tinta">
            {latestAdjustmentReview.comment}
          </p>
        </Panel>
      ) : null}

      {pendingDraft ? (
        <Aviso tom="info" titulo="Rascunho salvo neste aparelho">
          <p>
            Há um rascunho deste relatório (
            <span className="dado">{formatarPeriodo(periodStart, periodEnd)}</span>) guardado neste
            aparelho.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={restoreDraft}>Restaurar rascunho</Button>
            <Button
              variante="secundario"
              onClick={() =>
                setConfirmacao({
                  titulo: 'Descartar o rascunho deste aparelho?',
                  texto: 'O texto guardado neste aparelho é apagado e não pode ser recuperado.',
                  rotulo: 'Descartar rascunho',
                  acao: async () => discardDraft(),
                })
              }
            >
              Descartar
            </Button>
          </div>
        </Aviso>
      ) : null}

      <ErrorSummary
        erros={erros}
        tentativa={tentativa}
        titulo="Corrija antes de enviar o relatório"
      />

      <Panel tom="superficie" as="section" aria-labelledby="relato-titulo">
        <h2 id="relato-titulo" className={tituloSecao}>
          Relato do período
        </h2>
        <div className="mt-4 flex flex-col gap-5">
          <TextAreaField
            id="relatorio-o-que-fiz"
            autoCapitalize="sentences"
            label="O que fiz"
            required
            maxLength={LIMITE_FEITO}
            rows={4}
            placeholder="Ex.: Rodei 3 simulações com a malha refinada e comparei os tempos de convergência."
            value={didText}
            error={erroDe('relatorio-o-que-fiz')}
            hint={<Contador atual={didText.length} limite={LIMITE_FEITO} />}
            onChange={(e) => setDidText(e.target.value)}
          />
          <TextAreaField
            id="relatorio-o-que-travou"
            autoCapitalize="sentences"
            label="O que travou (opcional)"
            maxLength={LIMITE_OUTROS}
            rows={3}
            placeholder="Ex.: Falta acesso ao conjunto de dados de validação."
            value={blockedText}
            hint={<Contador atual={blockedText.length} limite={LIMITE_OUTROS} />}
            onChange={(e) => setBlockedText(e.target.value)}
          />
          <TextAreaField
            id="relatorio-proximo-passo"
            autoCapitalize="sentences"
            label="Próximo passo (opcional)"
            maxLength={LIMITE_OUTROS}
            rows={3}
            placeholder="Ex.: Gerar os gráficos comparativos e redigir a seção de resultados."
            value={nextText}
            hint={<Contador atual={nextText.length} limite={LIMITE_OUTROS} />}
            onChange={(e) => setNextText(e.target.value)}
          />
        </div>
      </Panel>

      <section aria-labelledby="atividades-titulo">
        <h2 id="atividades-titulo" className={tituloSecao}>
          Atividades do período
        </h2>
        <p className="mt-1 text-texto-pequeno text-tinta-suave">
          As atividades previstas para este período já vêm marcadas. Ajuste o progresso de cada uma.
        </p>
        <ul className="mt-3 border-y border-linha">
          {scheduleActivities.map((act) => {
            const checked = act.id in selectedActivities;
            const currentProgress = selectedActivities[act.id] ?? 0;
            const checkboxId = `ativ-check-${act.id}`;
            const selectId = `ativ-prog-${act.id}`;
            const responsaveis =
              equipe.length > 1
                ? (act.assignee_ids ?? []).length > 0
                  ? (act.assignee_ids ?? [])
                      .map(
                        (uid) => equipe.find((m) => m.user_id === uid)?.full_name ?? 'Integrante',
                      )
                      .join(', ')
                  : 'Toda a equipe'
                : null;
            return (
              <li
                key={act.id}
                className="flex flex-col gap-1 border-b border-linha py-1 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <Checkbox
                  id={checkboxId}
                  checked={checked}
                  onChange={() => toggleActivity(act.id)}
                  className="min-w-0 flex-1"
                  label={
                    <>
                      <span className="font-medium text-tinta">{act.title}</span>{' '}
                      <span className="dado text-texto-meta text-tinta-suave">({meses(act)})</span>
                      {responsaveis ? (
                        <span className="block text-texto-meta text-tinta-suave">
                          Responsável: {responsaveis}
                        </span>
                      ) : null}
                    </>
                  }
                />
                {checked ? (
                  <div className="flex items-center gap-2 pb-2 pl-8 sm:pb-0 sm:pl-0">
                    <label htmlFor={selectId} className="text-texto-meta text-tinta-suave">
                      Progresso
                    </label>
                    <select
                      id={selectId}
                      value={currentProgress === null ? '' : String(currentProgress)}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setSelectedActivities((prev) => ({ ...prev, [act.id]: val }));
                      }}
                      className="dado min-h-11 cursor-pointer rounded-controle border border-linha-forte bg-gelo-superficie px-3 text-texto-pequeno text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
                    >
                      {PROGRESS_OPTIONS.map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {outOfScope.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-texto-pequeno font-semibold text-tinta">
              Atividades fora do plano
            </h3>
            <ul className="mt-2 flex flex-col">
              {outOfScope.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 border-b border-linha py-1 text-texto-pequeno"
                >
                  <span className="min-w-0 flex-1 wrap-break-word">{item.title}</span>
                  <IconButton
                    rotulo={`Remover a atividade ${item.title}`}
                    icone={<Trash size={18} />}
                    onClick={() => setOutOfScope((prev) => prev.filter((o) => o.id !== item.id))}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {showOutOfScopeInput ? (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <TextField
                id="atividade-fora-titulo"
                label="Título da atividade fora do plano"
                maxLength={300}
                placeholder="Ex.: Apoio na manutenção de equipamento do laboratório"
                value={newOutOfScopeTitle}
                onChange={(e) => setNewOutOfScopeTitle(e.target.value)}
              />
            </div>
            <Button variante="secundario" onClick={addOutOfScopeActivity}>
              Adicionar atividade
            </Button>
          </div>
        ) : (
          <Button
            id="botao-atividade-fora"
            variante="discreto"
            className="mt-2 -ml-3"
            icone={<Plus size={16} />}
            onClick={() => setShowOutOfScopeInput(true)}
            aria-expanded={showOutOfScopeInput}
          >
            Atividade fora do plano
          </Button>
        )}
      </section>

      <section aria-labelledby="imagens-titulo">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="imagens-titulo" className={tituloSecao}>
            Imagens ({images.length}/{MAX_IMAGES})
          </h2>
          {requireImage ? (
            <span className="text-texto-meta font-medium text-ajuste-texto">
              Imagem obrigatória
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-texto-pequeno text-tinta-suave">
          Opcional. As fotos são comprimidas no aparelho antes do envio.
        </p>

        <div
          role="region"
          onPaste={handlePaste}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          tabIndex={0}
          aria-label="Área para soltar ou colar imagens de evidência"
          className={`mt-3 flex flex-col items-start gap-2 rounded-painel border border-dashed p-4 transition-colors duration-[var(--duracao-rapida)] sm:flex-row sm:items-center ${
            dragging ? 'border-petroleo bg-petroleo-tint' : 'border-linha-forte bg-gelo-2'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            // O botão ao lado é o controle; o input fica fora do Tab (sem foco invisível).
            tabIndex={-1}
            aria-label="Tirar foto ou escolher imagem"
            onChange={(e) => {
              if (e.target.files) {
                void handleFilesAdded(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <Button
            id="botao-imagem"
            variante="secundario"
            icone={<Camera size={18} />}
            disabled={images.length >= MAX_IMAGES}
            onClick={() => fileInputRef.current?.click()}
          >
            Tirar foto ou escolher imagem
          </Button>
          <p className="hidden text-texto-meta text-tinta-suave pointer-fine:block">
            ou arraste para cá, ou cole um print com <kbd className="dado">Ctrl+V</kbd>
          </p>
        </div>

        <div aria-live="polite" className="empty:hidden mt-3">
          {imageFeedback ? <Aviso tom="erro">{imageFeedback}</Aviso> : null}
        </div>

        {images.length > 0 ? (
          <>
            <ul className="mt-4 grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-4">
              {images.map((item, idx) => (
                <li key={item.localId} className="relative">
                  <div className="aspect-square overflow-hidden rounded-controle border border-linha bg-gelo-3">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.caption || `Miniatura da imagem ${idx + 1}`}
                        width={160}
                        height={160}
                        className="size-full object-cover"
                      />
                    ) : null}
                  </div>
                  <IconButton
                    rotulo={`Remover imagem ${idx + 1}`}
                    icone={<Trash size={16} />}
                    onClick={() =>
                      setConfirmacao({
                        titulo: `Remover a imagem ${idx + 1}?`,
                        texto:
                          'A imagem sai deste relatório. Para usá-la de novo, envie outra vez.',
                        rotulo: 'Remover imagem',
                        acao: async () => handleRemoveImage(item),
                      })
                    }
                    className="absolute top-1 right-1 size-11 bg-gelo-superficie/90 text-tinta hover:bg-gelo-superficie"
                  />
                  <p className="mt-1 truncate text-texto-meta text-tinta-suave">
                    {item.status === 'uploading'
                      ? 'Enviando…'
                      : item.sizeBytes !== null
                        ? `Enviada · ${formatarTamanho(item.sizeBytes)}`
                        : 'Anexada'}
                  </p>
                  {item.status === 'uploading' ? (
                    <BarraProgresso
                      valor={item.progress}
                      label={`Progresso do envio da imagem ${idx + 1}`}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col gap-3">
              {images.map((item, idx) => (
                <TextField
                  key={item.localId}
                  id={`img-legenda-${item.localId}`}
                  label={`Legenda da imagem ${idx + 1} (opcional)`}
                  maxLength={300}
                  placeholder="Ex.: Curva de perda após 50 épocas"
                  value={item.caption}
                  onChange={(e) => {
                    const value = e.target.value;
                    setImages((prev) =>
                      prev.map((img) =>
                        img.localId === item.localId ? { ...img, caption: value } : img,
                      ),
                    );
                  }}
                />
              ))}
            </div>
          </>
        ) : null}
      </section>

      <section aria-labelledby="links-titulo">
        <h2 id="links-titulo" className={tituloSecao}>
          Links externos ({links.length}/{MAX_LINKS})
        </h2>
        <p className="mt-1 text-texto-pequeno text-tinta-suave">
          Opcional. Repositório, planilha ou pasta compartilhada, sempre com{' '}
          <span className="dado">https://</span>.
        </p>
        {links.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-4">
            {links.map((item, idx) => (
              <li key={item.id} className="flex flex-col gap-3 border-b border-linha pb-4">
                <TextField
                  id={`link-url-${item.id}`}
                  label={`URL ${idx + 1}`}
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  spellCheck={false}
                  placeholder="https://…"
                  value={item.url}
                  error={erroDe(`link-url-${item.id}`)}
                  onChange={(e) => {
                    const value = e.target.value;
                    setLinks((prev) =>
                      prev.map((l) => (l.id === item.id ? { ...l, url: value } : l)),
                    );
                  }}
                />
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <TextField
                      id={`link-legenda-${item.id}`}
                      label={`Legenda do link ${idx + 1} (opcional)`}
                      maxLength={300}
                      placeholder="Ex.: Planilha de medições"
                      value={item.caption}
                      onChange={(e) => {
                        const value = e.target.value;
                        setLinks((prev) =>
                          prev.map((l) => (l.id === item.id ? { ...l, caption: value } : l)),
                        );
                      }}
                    />
                  </div>
                  <IconButton
                    rotulo={`Remover o link ${idx + 1}`}
                    icone={<Trash size={18} />}
                    onClick={() => setLinks((prev) => prev.filter((l) => l.id !== item.id))}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          variante="discreto"
          className="mt-2 -ml-3"
          icone={<LinkIcone size={16} />}
          disabled={links.length >= MAX_LINKS}
          onClick={() =>
            setLinks((prev) => [...prev, { id: crypto.randomUUID(), url: '', caption: '' }])
          }
        >
          Adicionar link
        </Button>
      </section>

      {submitError ? <Aviso tom="erro">{submitError}</Aviso> : null}

      {/* Barra de ação fixa: estado do rascunho e "Enviar relatório" sempre à mão no celular. */}
      <div className="barra-de-acao -mx-4 flex items-center justify-between gap-3 border-t border-linha bg-gelo-superficie px-4 py-2 baixa:py-1.5 md:py-3 md:mx-0 md:rounded-painel md:border">
        <div className="min-w-0">
          {blockedByRequiredImage ? (
            <p className="text-texto-meta text-ajuste-texto">
              Este plano exige ao menos uma imagem de evidência.
            </p>
          ) : (
            <LiveStatus estado={rascunhoSalvoEm ? 'salvo' : 'ocioso'} salvoEm={rascunhoSalvoEm} />
          )}
        </div>
        <Button
          type="submit"
          variante="vez"
          carregando={submitting}
          disabled={anyUploading || blockedByRequiredImage}
          className="shrink-0"
        >
          {isResubmit ? 'Reenviar relatório' : 'Enviar relatório'}
        </Button>
      </div>

      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </form>
  );
}
