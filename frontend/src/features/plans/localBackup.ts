export interface LocalBackup<T> {
  data: T;
  updatedAt: number;
  synced: boolean;
}

export function backupKey(planId: string): string {
  return `lab-manager:rascunho-plano:${planId}`;
}

export function readBackup<T>(key: string, storage: Storage = localStorage): LocalBackup<T> | null {
  try {
    const bruto = storage.getItem(key);
    if (!bruto) return null;
    const valor = JSON.parse(bruto) as LocalBackup<T>;
    if (typeof valor.updatedAt !== 'number' || typeof valor.synced !== 'boolean') return null;
    return valor;
  } catch {
    return null;
  }
}

export function writeBackup<T>(
  key: string,
  data: T,
  synced: boolean,
  storage: Storage = localStorage,
  now = Date.now(),
) {
  try {
    storage.setItem(key, JSON.stringify({ data, updatedAt: now, synced } satisfies LocalBackup<T>));
  } catch {
    // Armazenamento cheio ou bloqueado: o salvamento no servidor continua funcionando.
  }
}

export function clearBackup(key: string, storage: Storage = localStorage) {
  storage.removeItem(key);
}
