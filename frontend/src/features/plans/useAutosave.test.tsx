import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readBackup } from './localBackup';
import { useAutosave } from './useAutosave';

describe('T-FE-1A-02: useAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('junta as alterações feitas dentro de 1,5 s numa única gravação', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(
      ({ value }) => useAutosave({ value, save, delay: 1500 }),
      {
        initialProps: { value: 'a' },
      },
    );
    expect(result.current.status).toBe('idle');

    rerender({ value: 'ab' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    rerender({ value: 'abc' });
    expect(result.current.status).toBe('pending');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('abc');
    expect(result.current.status).toBe('saved');
    expect(result.current.lastSavedAt).not.toBeNull();
  });

  it('não salva no carregamento inicial', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    renderHook(() => useAutosave({ value: 'inicial', save }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(save).not.toHaveBeenCalled();
  });

  it('cai em "offline" e mantém a cópia local não sincronizada quando a rede falha', async () => {
    const save = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const { result, rerender } = renderHook(
      ({ value }) => useAutosave({ value, save, delay: 1500, backupKey: 'teste-plano' }),
      { initialProps: { value: { titulo: 'v1' } } },
    );
    rerender({ value: { titulo: 'v2' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(result.current.status).toBe('offline');
    const backup = readBackup<{ titulo: string }>('teste-plano');
    expect(backup?.synced).toBe(false);
    expect(backup?.data).toEqual({ titulo: 'v2' });

    // Tenta de novo sozinho depois de 10 s e marca a cópia como sincronizada ao conseguir.
    save.mockResolvedValueOnce(undefined);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
    expect(readBackup('teste-plano')?.synced).toBe(true);
  });

  it('mostra "error" e não fica tentando de novo quando o erro não é de rede', async () => {
    const save = vi.fn().mockRejectedValue(new Error('Você não tem permissão para fazer isso.'));
    const { result, rerender } = renderHook(
      ({ value }) => useAutosave({ value, save, delay: 1500 }),
      {
        initialProps: { value: 1 },
      },
    );
    rerender({ value: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(result.current.status).toBe('error');
    expect(result.current.error).toContain('permissão');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });
});
