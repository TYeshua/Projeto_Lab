import { describe, expect, it } from 'vitest';
import { rascunhoAindaValido } from './localReportDraft';

describe('rascunho do aparelho em plano compartilhado', () => {
  const enviado = '2026-12-02T13:00:00.000Z';

  it('vale quando ainda não há versão no servidor', () => {
    expect(rascunhoAindaValido({ savedAt: 0 }, null)).toBe(true);
  });

  it('vale quando foi salvo depois da última versão enviada', () => {
    expect(rascunhoAindaValido({ savedAt: Date.parse(enviado) + 1 }, enviado)).toBe(true);
  });

  it('não vale quando outra pessoa enviou ou reenviou depois', () => {
    expect(rascunhoAindaValido({ savedAt: Date.parse(enviado) - 60_000 }, enviado)).toBe(false);
  });
});
