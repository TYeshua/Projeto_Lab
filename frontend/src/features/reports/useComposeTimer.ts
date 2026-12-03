import { useCallback, useEffect, useRef } from 'react';

export const MAX_COMPOSE_SECONDS = 7200;

export function clampComposeSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return Math.min(MAX_COMPOSE_SECONDS, Math.round(seconds));
}

/**
 * B1: conta o tempo ativo (em segundos) em que o formulário de relatório fica visível,
 * pausando quando a aba fica oculta (`visibilitychange`) e respeitando o limite de 7200 s.
 */
export function useComposeTimer(initialSeconds = 0) {
  const accumulatedMsRef = useRef<number>(clampComposeSeconds(initialSeconds) * 1000);
  const activeStartMsRef = useRef<number | null>(null);

  const flushActiveElapsed = useCallback((nowMs: number = Date.now()) => {
    if (activeStartMsRef.current !== null) {
      accumulatedMsRef.current = Math.min(
        MAX_COMPOSE_SECONDS * 1000,
        accumulatedMsRef.current + Math.max(0, nowMs - activeStartMsRef.current),
      );
      activeStartMsRef.current = nowMs;
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    if (document.visibilityState !== 'hidden') {
      activeStartMsRef.current = Date.now();
    }

    const handleVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        if (activeStartMsRef.current !== null) {
          accumulatedMsRef.current = Math.min(
            MAX_COMPOSE_SECONDS * 1000,
            accumulatedMsRef.current + Math.max(0, now - activeStartMsRef.current),
          );
          activeStartMsRef.current = null;
        }
      } else if (activeStartMsRef.current === null) {
        activeStartMsRef.current = now;
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const getElapsedSeconds = useCallback((): number => {
    flushActiveElapsed();
    return clampComposeSeconds(accumulatedMsRef.current / 1000);
  }, [flushActiveElapsed]);

  const addDraftSeconds = useCallback(
    (extraSeconds: number) => {
      flushActiveElapsed();
      const safe = clampComposeSeconds(extraSeconds);
      accumulatedMsRef.current = Math.min(
        MAX_COMPOSE_SECONDS * 1000,
        accumulatedMsRef.current + safe * 1000,
      );
    },
    [flushActiveElapsed],
  );

  const resetSeconds = useCallback((seconds = 0) => {
    accumulatedMsRef.current = clampComposeSeconds(seconds) * 1000;
    activeStartMsRef.current =
      typeof document === 'undefined' || document.visibilityState !== 'hidden' ? Date.now() : null;
  }, []);

  return {
    getElapsedSeconds,
    addDraftSeconds,
    resetSeconds,
  };
}
