// IA-4c: lista de e-mails colada no envio do convite.

/** Separa a lista colada (vírgula, ponto e vírgula, espaço ou uma por linha). */
export function lerEmails(texto: string): string[] {
  return texto
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}
