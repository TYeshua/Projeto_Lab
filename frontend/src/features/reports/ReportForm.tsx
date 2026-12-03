import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { Alert, Button, Card, ProgressBar, TextAreaField, TextField } from '../../components/ui';
import type { PeriodicReportDetail } from '../../types/domain';
import type { ActivityDraft } from '../plans/planTypes';
import {
  clearLocalReportDraft,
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
import { formatarData, formatarTamanho } from '../../lib/formatos';

const MAX_IMAGES = 6;
const MAX_LINKS = 5;
const PROGRESS_OPTIONS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;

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

export function ReportForm({
  planId,
  slotId,
  planStartDate,
  periodStart,
  periodEnd,
  dueDate,
  requireImage,
  scheduleActivities,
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
  const [formError, setFormError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<LocalReportDraft | null>(() =>
    readLocalReportDraft(planId, slotId),
  );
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
        const msg = err instanceof Error ? err.message : 'Falha ao enviar a imagem.';
        setImageFeedback(msg);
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
    setFormError(null);

    if (!didText.trim()) {
      setFormError('Preencha o campo "O que fiz" antes de enviar.');
      return;
    }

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

    if (activitiesPayload.length === 0) {
      setFormError(
        'Marque ao menos uma atividade do plano ou registre uma atividade fora do plano.',
      );
      return;
    }

    if (anyUploading) {
      setFormError('Aguarde o término do envio das imagens.');
      return;
    }

    if (blockedByRequiredImage) {
      setFormError('Este plano exige ao menos uma imagem antes do envio.');
      return;
    }

    const cleanedLinks = links
      .map((l) => ({ ...l, url: l.url.trim(), caption: l.caption.trim() }))
      .filter((l) => l.url.length > 0);

    for (const l of cleanedLinks) {
      if (!l.url.startsWith('https://')) {
        setFormError('Cada link de evidência deve começar com https://.');
        return;
      }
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

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-6">
      {latestAdjustmentReview ? (
        <Alert tone="warning">
          <p className="font-bold">
            Ajuste pedido por {latestAdjustmentReview.reviewer?.full_name ?? 'revisor(a)'}:
          </p>
          <p className="mt-1 whitespace-pre-line break-words">{latestAdjustmentReview.comment}</p>
        </Alert>
      ) : null}

      {pendingDraft ? (
        <Alert tone="info">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              Encontramos um rascunho salvo neste aparelho para o período{' '}
              {formatarData(periodStart)} a {formatarData(periodEnd)}.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={restoreDraft}>
                Restaurar rascunho
              </Button>
              <Button variant="secondary" onClick={discardDraft}>
                Descartar
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}

      <Card>
        <h2 className="text-texto-destaque font-bold">Relato do período</h2>
        <p className="mt-1 text-texto-pequeno text-tinta-suave">
          Período de {formatarData(periodStart)} a {formatarData(periodEnd)} · Prazo:{' '}
          {formatarData(dueDate)}
        </p>

        <div className="mt-4 flex flex-col gap-4">
          <TextAreaField
            id="relatorio-o-que-fiz"
            label="O que fiz"
            required
            maxLength={4000}
            rows={4}
            placeholder="Ex.: Rodei 3 simulações com a malha refinada e comparei os tempos de convergência."
            value={didText}
            onChange={(e) => setDidText(e.target.value)}
          />
          <TextAreaField
            id="relatorio-o-que-travou"
            label="O que travou (opcional)"
            maxLength={2000}
            rows={3}
            placeholder="Ex.: Falta acesso ao conjunto de dados de validação."
            value={blockedText}
            onChange={(e) => setBlockedText(e.target.value)}
          />
          <TextAreaField
            id="relatorio-proximo-passo"
            label="Próximo passo (opcional)"
            maxLength={2000}
            rows={3}
            placeholder="Ex.: Gerar os gráficos comparativos e redigir a seção de resultados."
            value={nextText}
            onChange={(e) => setNextText(e.target.value)}
          />
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-texto-destaque font-bold">Atividades do período</h2>
            <p className="mt-0.5 text-texto-pequeno text-tinta-suave">
              As atividades previstas para este mês já vêm marcadas. Ajuste o progresso de cada uma.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setShowOutOfScopeInput((v) => !v)}
            aria-expanded={showOutOfScopeInput}
          >
            + Atividade fora do plano
          </Button>
        </div>

        <ul className="mt-4 divide-y divide-linha">
          {scheduleActivities.map((act) => {
            const checked = act.id in selectedActivities;
            const currentProgress = selectedActivities[act.id] ?? 0;
            const checkboxId = `ativ-check-${act.id}`;
            const selectId = `ativ-prog-${act.id}`;
            return (
              <li
                key={act.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <label
                  htmlFor={checkboxId}
                  className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-texto-pequeno"
                >
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleActivity(act.id)}
                    className="h-5 w-5 shrink-0 accent-petroleo"
                  />
                  <span className="min-w-0 break-words">
                    <span className="font-semibold text-tinta">{act.title}</span>{' '}
                    <span className="text-texto-meta text-tinta-suave">
                      (
                      {act.start_month === act.end_month
                        ? `mês ${act.start_month}`
                        : `meses ${act.start_month} a ${act.end_month}`}
                      )
                    </span>
                  </span>
                </label>

                {checked ? (
                  <div className="flex items-center gap-2 pl-8 sm:pl-0">
                    <label
                      htmlFor={selectId}
                      className="text-texto-meta font-semibold text-tinta-suave"
                    >
                      Progresso
                    </label>
                    <select
                      id={selectId}
                      value={currentProgress === null ? '' : String(currentProgress)}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setSelectedActivities((prev) => ({ ...prev, [act.id]: val }));
                      }}
                      className="min-h-11 rounded-controle border border-linha-forte bg-gelo-superficie px-3 text-texto-pequeno text-tinta"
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
          <div className="mt-4 border-t border-linha pt-4">
            <h3 className="text-texto-pequeno font-bold text-tinta">Atividades fora do plano</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {outOfScope.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-controle border border-linha bg-gelo px-3 py-2 text-texto-pequeno"
                >
                  <span className="min-w-0 flex-1 font-medium break-words">{item.title}</span>
                  <Button
                    variant="ghost"
                    onClick={() => setOutOfScope((prev) => prev.filter((o) => o.id !== item.id))}
                  >
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {showOutOfScopeInput ? (
          <div className="mt-4 flex flex-col gap-3 rounded-painel border border-linha bg-gelo p-4 sm:flex-row sm:items-end">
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
            <Button variant="primary" onClick={addOutOfScopeActivity}>
              Adicionar
            </Button>
          </div>
        ) : null}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-texto-destaque font-bold">
              Imagens ({images.length}/{MAX_IMAGES})
            </h2>
            <p className="mt-0.5 text-texto-pequeno text-tinta-suave">
              Comprimidas automaticamente no navegador (WebP, até 1600 px). Você pode escolher,
              arrastar ou colar com Ctrl+V.
            </p>
          </div>
          {requireImage ? (
            <span className="rounded-pilula bg-ajuste-tint px-2.5 py-1 text-texto-meta font-semibold text-ajuste-texto">
              Imagem obrigatória
            </span>
          ) : null}
        </div>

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
          className={`relative mt-4 flex flex-col items-center justify-center gap-3 rounded-painel border-2 border-dashed p-5 text-center transition-colors ${
            dragging ? 'border-petroleo bg-petroleo-tint' : 'border-linha-forte bg-gelo'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            aria-label="Tirar foto ou escolher imagem"
            onChange={(e) => {
              if (e.target.files) {
                void handleFilesAdded(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <Button
            variant="secondary"
            disabled={images.length >= MAX_IMAGES}
            onClick={() => fileInputRef.current?.click()}
          >
            Tirar foto ou escolher imagem
          </Button>
          <p className="text-texto-meta text-tinta-suave">
            Arraste imagens para cá ou pressione <kbd className="font-mono">Ctrl+V</kbd> para colar
            um print.
          </p>
        </div>

        <div aria-live="polite" className="mt-3">
          {imageFeedback ? <Alert tone="error">{imageFeedback}</Alert> : null}
        </div>

        {images.length > 0 ? (
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {images.map((item, idx) => (
              <li
                key={item.localId}
                className="flex flex-col gap-3 rounded-painel border border-linha bg-gelo p-3"
              >
                <div className="flex items-start gap-3">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-controle bg-gelo-3">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.caption || `Miniatura da imagem ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-texto-meta text-tinta-suave">
                        Imagem
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-texto-meta font-semibold text-tinta">
                      {item.status === 'uploading'
                        ? 'Comprimindo e enviando…'
                        : item.sizeBytes !== null
                          ? `Enviada · ${formatarTamanho(item.sizeBytes)}`
                          : 'Imagem anexada'}
                    </p>
                    {item.status === 'uploading' ? (
                      <div className="mt-2">
                        <ProgressBar
                          value={item.progress}
                          label={`Progresso do envio da imagem ${idx + 1}`}
                        />
                      </div>
                    ) : null}
                    <div className="mt-2">
                      <Button
                        variant="ghost"
                        onClick={() => handleRemoveImage(item)}
                        aria-label={`Remover imagem ${idx + 1}`}
                      >
                        Remover
                      </Button>
                    </div>
                  </div>
                </div>

                <TextField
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
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-texto-destaque font-bold">
              Links externos ({links.length}/{MAX_LINKS})
            </h2>
            <p className="mt-0.5 text-texto-pequeno text-tinta-suave">
              Opcional. Informe apenas endereços seguros iniciados por <code>https://</code>.
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={links.length >= MAX_LINKS}
            onClick={() =>
              setLinks((prev) => [...prev, { id: crypto.randomUUID(), url: '', caption: '' }])
            }
          >
            + Adicionar link
          </Button>
        </div>

        {links.length > 0 ? (
          <ul className="mt-4 flex flex-col gap-3">
            {links.map((item, idx) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-painel border border-linha bg-gelo p-3"
              >
                <TextField
                  id={`link-url-${item.id}`}
                  label={`URL ${idx + 1}`}
                  type="url"
                  placeholder="https://..."
                  value={item.url}
                  onChange={(e) => {
                    const value = e.target.value;
                    setLinks((prev) =>
                      prev.map((l) => (l.id === item.id ? { ...l, url: value } : l)),
                    );
                  }}
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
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
                  <Button
                    variant="ghost"
                    onClick={() => setLinks((prev) => prev.filter((l) => l.id !== item.id))}
                  >
                    Remover
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {blockedByRequiredImage ? (
        <Alert tone="warning">
          Este plano exige ao menos uma imagem de evidência. Adicione uma foto ou print acima para
          liberar o envio.
        </Alert>
      ) : null}

      {formError ? <Alert tone="error">{formError}</Alert> : null}
      {submitError ? <Alert tone="error">{submitError}</Alert> : null}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          type="submit"
          variant="primary"
          disabled={submitting || anyUploading || blockedByRequiredImage}
          className="w-full sm:w-auto"
        >
          {submitting ? 'Enviando…' : isResubmit ? 'Reenviar relatório' : 'Enviar relatório'}
        </Button>
      </div>
    </form>
  );
}
