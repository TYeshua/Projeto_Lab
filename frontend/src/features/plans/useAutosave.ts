import { useCallback, useEffect, useRef, useState } from 'react';
import { isNetworkError } from '../../lib/db';
import { writeBackup } from './localBackup';

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'offline' | 'error';

export interface AutosaveOptions<T> {
  value: T;
  save: (value: T) => Promise<void>;
  /** Atraso desde a última alteração, em ms. */
  delay?: number;
  enabled?: boolean;
  /** Chave do localStorage para a cópia deste aparelho. */
  backupKey?: string;
  storage?: Storage;
}

export interface AutosaveState {
  status: SaveStatus;
  lastSavedAt: number | null;
  error: string | null;
  /** Salva imediatamente o que estiver pendente. */
  flush: () => Promise<void>;
}

/**
 * Salvamento automático: junta as alterações feitas dentro de `delay` ms numa só gravação,
 * guarda uma cópia local a cada mudança e cai em "offline" quando a rede falha.
 */
export function useAutosave<T>({
  value,
  save,
  delay = 1500,
  enabled = true,
  backupKey,
  storage,
}: AutosaveOptions<T>): AutosaveState {
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(value);
  const saving = useRef(false);
  const dirty = useRef(false);
  const primeiro = useRef(true);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const run = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!dirty.current) return;
    if (saving.current) return;
    saving.current = true;
    dirty.current = false;
    const enviado = latest.current;
    let proximaTentativa: number | null = delay;
    setStatus('saving');
    try {
      await saveRef.current(enviado);
      setError(null);
      setLastSavedAt(Date.now());
      if (backupKey) writeBackup(backupKey, enviado, true, storage ?? localStorage);
      setStatus(dirty.current ? 'pending' : 'saved');
    } catch (err) {
      dirty.current = true;
      const message = err instanceof Error ? err.message : String(err);
      const semRede = isNetworkError(err);
      setError(message);
      setStatus(semRede ? 'offline' : 'error');
      // Sem rede: tenta de novo em 10 s. Outro erro (ex.: permissão): só na próxima alteração.
      proximaTentativa = semRede ? 10_000 : null;
    } finally {
      saving.current = false;
      if (dirty.current && timer.current === null && proximaTentativa !== null) {
        timer.current = setTimeout(() => void run(), proximaTentativa);
      }
    }
  }, [backupKey, delay, storage]);

  useEffect(() => {
    latest.current = value;
    if (primeiro.current) {
      primeiro.current = false;
      return;
    }
    if (!enabled) return;
    dirty.current = true;
    if (backupKey) writeBackup(backupKey, value, false, storage ?? localStorage);
    if (!saving.current) setStatus('pending');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void run(), delay);
  }, [value, enabled, delay, backupKey, storage, run]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { status, lastSavedAt, error, flush: run };
}
