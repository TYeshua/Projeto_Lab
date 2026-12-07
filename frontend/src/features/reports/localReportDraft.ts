export interface LocalDraftImage {
  storage_path: string;
  caption: string;
  sizeBytes: number;
}

export interface LocalDraftLink {
  id: string;
  url: string;
  caption: string;
}

export interface LocalDraftOutOfScope {
  id: string;
  title: string;
  progress: number | null;
}

export interface LocalReportDraft {
  savedAt: number;
  didText: string;
  blockedText: string;
  nextText: string;
  selectedActivities: Record<string, number | null>;
  outOfScope: LocalDraftOutOfScope[];
  images: LocalDraftImage[];
  links: LocalDraftLink[];
  composeSeconds?: number;
}

function keyFor(planId: string, slotId: string): string {
  return `lab-manager:report-draft:${planId}:${slotId}`;
}

export function readLocalReportDraft(
  planId: string,
  slotId: string,
  storage: Storage = localStorage,
): LocalReportDraft | null {
  try {
    const raw = storage.getItem(keyFor(planId, slotId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalReportDraft>;
    if (typeof parsed !== 'object' || parsed === null || typeof parsed.didText !== 'string') {
      return null;
    }
    return {
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      didText: parsed.didText,
      blockedText: typeof parsed.blockedText === 'string' ? parsed.blockedText : '',
      nextText: typeof parsed.nextText === 'string' ? parsed.nextText : '',
      selectedActivities: parsed.selectedActivities ?? {},
      outOfScope: Array.isArray(parsed.outOfScope) ? parsed.outOfScope : [],
      images: Array.isArray(parsed.images) ? parsed.images : [],
      links: Array.isArray(parsed.links) ? parsed.links : [],
      composeSeconds:
        typeof parsed.composeSeconds === 'number' && Number.isFinite(parsed.composeSeconds)
          ? Math.max(0, Math.min(7200, Math.round(parsed.composeSeconds)))
          : 0,
    };
  } catch {
    return null;
  }
}

export function saveLocalReportDraft(
  planId: string,
  slotId: string,
  draft: Omit<LocalReportDraft, 'savedAt'>,
  storage: Storage = localStorage,
): void {
  try {
    const payload: LocalReportDraft = { ...draft, savedAt: Date.now() };
    storage.setItem(keyFor(planId, slotId), JSON.stringify(payload));
  } catch {
    // Armazenamento cheio ou indisponível no navegador privado: ignora sem quebrar o formulário.
  }
}

export function clearLocalReportDraft(
  planId: string,
  slotId: string,
  storage: Storage = localStorage,
): void {
  try {
    storage.removeItem(keyFor(planId, slotId));
  } catch {
    // Sem efeito se bloqueado.
  }
}

/**
 * Num plano compartilhado, outra pessoa encarregada pode enviar ou reenviar o relatório depois
 * que este aparelho guardou o rascunho. Um rascunho mais velho que a última versão do servidor
 * não pode ser restaurado: ele apagaria o que a outra pessoa escreveu.
 */
export function rascunhoAindaValido(
  draft: Pick<LocalReportDraft, 'savedAt'>,
  ultimaVersaoNoServidor: string | null | undefined,
): boolean {
  if (!ultimaVersaoNoServidor) return true;
  const servidor = Date.parse(ultimaVersaoNoServidor);
  return Number.isNaN(servidor) || draft.savedAt > servidor;
}
