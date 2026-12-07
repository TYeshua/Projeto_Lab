// Edge Function agenda-ics: GET /agenda-ics/<token>.ics devolve a agenda da pessoa em iCalendar.
// O token é procurado pelo hash (SHA-256); token desconhecido responde 404, sem pistas.
// Janela: de 30 dias atrás a 120 dias à frente. Só título, horário, local, link da chamada e
// laboratório entram no evento (ver ../_shared/ics.ts).
import { type ItemIcs, montarCalendario } from '../_shared/ics.ts';

export interface Dependencias {
  /** Pessoa dona do token (pelo hash) ou null. */
  resolver(hash: string): Promise<{ user_id: string; full_name: string } | null>;
  /** Agenda da pessoa (as mesmas regras de my_agenda_items, com os cancelados). */
  itens(userId: string, de: string, ate: string): Promise<ItemIcs[]>;
  agora(): Date;
}

const TOKEN = /^[0-9a-f]{64}$/;

export async function hashDoToken(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

function diaIso(d: Date, deslocamentoDias: number): string {
  return new Date(d.getTime() + deslocamentoDias * 86_400_000).toISOString().slice(0, 10);
}

const NAO_ENCONTRADO = () =>
  new Response('Agenda não encontrada.', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });

export function criarTratador(dep: Dependencias) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Método não permitido.', {
        status: 405,
        headers: { allow: 'GET, HEAD' },
      });
    }
    const ultimo = new URL(req.url).pathname.split('/').pop() ?? '';
    const token = ultimo.replace(/\.ics$/, '');
    if (!TOKEN.test(token)) return NAO_ENCONTRADO();

    const pessoa = await dep.resolver(await hashDoToken(token));
    if (!pessoa) return NAO_ENCONTRADO();

    const agora = dep.agora();
    const itens = await dep.itens(pessoa.user_id, diaIso(agora, -30), diaIso(agora, 120));
    const corpo = montarCalendario(itens, agora, `lab-manager — ${pessoa.full_name}`);
    return new Response(req.method === 'HEAD' ? null : corpo, {
      status: 200,
      headers: {
        'content-type': 'text/calendar; charset=utf-8',
        'cache-control': 'private, max-age=900',
        'content-disposition': 'inline; filename="lab-manager.ics"',
      },
    });
  };
}
