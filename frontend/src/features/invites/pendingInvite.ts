// Código de convite guardado até o usuário terminar o cadastro/login.
// Usa localStorage (e não sessionStorage) porque o link de confirmação de e-mail
// do Supabase abre uma aba nova, e o sessionStorage não sobrevive a isso.

const CHAVE = 'lab-manager:convite-pendente';
const VALIDADE_MS = 24 * 60 * 60 * 1000;

interface ConvitePendente {
  code: string;
  savedAt: number;
}

export function savePendingInvite(
  code: string,
  storage: Storage = localStorage,
  now = Date.now(),
): void {
  const valor: ConvitePendente = { code: code.trim(), savedAt: now };
  storage.setItem(CHAVE, JSON.stringify(valor));
}

export function readPendingInvite(
  storage: Storage = localStorage,
  now = Date.now(),
): string | null {
  const bruto = storage.getItem(CHAVE);
  if (!bruto) return null;
  try {
    const valor = JSON.parse(bruto) as Partial<ConvitePendente>;
    if (typeof valor.code !== 'string' || typeof valor.savedAt !== 'number') return null;
    if (now - valor.savedAt > VALIDADE_MS) {
      storage.removeItem(CHAVE);
      return null;
    }
    return valor.code;
  } catch {
    storage.removeItem(CHAVE);
    return null;
  }
}

export function clearPendingInvite(storage: Storage = localStorage): void {
  storage.removeItem(CHAVE);
}
