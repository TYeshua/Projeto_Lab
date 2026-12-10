// Fase 2B (H0): segredo do aparelho confiável, guardado só neste navegador e por pessoa. O banco
// guarda apenas o hash (trusted_devices). Vai no pacote da entrada: mantenha pequeno.

const chave = (usuario: string) => `lab-manager:aparelho-confiavel:${usuario}`;

export function segredoDoAparelho(usuario: string): string | null {
  try {
    return localStorage.getItem(chave(usuario));
  } catch {
    return null;
  }
}

export function guardarSegredoDoAparelho(usuario: string, segredo: string): void {
  try {
    localStorage.setItem(chave(usuario), segredo);
  } catch {
    // Sem armazenamento (janela privada): o aparelho só não fica confiável.
  }
}

export function esquecerSegredoDoAparelho(usuario: string): void {
  try {
    localStorage.removeItem(chave(usuario));
  } catch {
    // idem
  }
}
