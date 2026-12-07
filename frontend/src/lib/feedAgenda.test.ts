import { describe, expect, it } from 'vitest';
import { enderecoDoFeed, linksDeAssinatura } from './feedAgenda';

describe('T-UI-IA1 · assinatura da agenda', () => {
  it('monta o endereço da função e os links do Google (webcal) e do Outlook', () => {
    const endereco = enderecoDoFeed('a'.repeat(64), 'https://abc.supabase.co/');
    expect(endereco).toBe(`https://abc.supabase.co/functions/v1/agenda-ics/${'a'.repeat(64)}.ics`);
    const links = linksDeAssinatura(endereco);
    expect(links.google).toBe(
      `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(endereco.replace('https://', 'webcal://'))}`,
    );
    expect(links.outlook).toBe(
      `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(endereco)}`,
    );
  });
});
