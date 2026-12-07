// Edge Function agenda-sync (IA-4): o "carteiro". Espelha no Google Agenda de quem marcou as
// reuniões da fila agenda_sync_outbox (criação e cancelamento), com os participantes como
// convidados e, se pedido, o link do Google Meet, que volta para a reunião no lab-manager.
// Chamada pelo app logo depois de criar ou cancelar, pela função mcp depois de uma ação
// confirmada e, se ligado, pelo pg_cron a cada 10 minutos. Idempotente: o id do evento no Google
// é o uuid da reunião, então processar o mesmo item duas vezes não cria dois eventos.
import { type CifradoEmTexto, decifrarTexto } from '../_shared/cofre.ts';
import { AGENDA, ErroDoGoogle, type Fetch, idNoGoogle, renovar } from '../_shared/google.ts';

export interface ItemDaFila {
  id: number;
  event_id: string;
  operation: 'UPSERT' | 'CANCEL';
}

export interface Pacote {
  event_id: string;
  organizer_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  meeting_url: string | null;
  call_provider: 'NONE' | 'LINK' | 'GOOGLE_MEET' | 'TEAMS';
  send_invites: boolean;
  cancelled: boolean;
  timezone: string;
  lab_name: string;
  attendees: string[];
  mirror: { external_id: string | null; etag: string | null } | null;
}

export interface Resultado {
  ok: boolean;
  erro?: string;
  externalId?: string;
  etag?: string;
  meetingUrl?: string;
  reconectar?: boolean;
  semConexao?: boolean;
}

export interface Dependencias {
  reservar(limite: number): Promise<ItemDaFila[]>;
  pacote(eventId: string): Promise<Pacote | null>;
  /** Refresh token cifrado da conexão Google ATIVA de quem marcou, ou null. */
  conexao(userId: string): Promise<CifradoEmTexto | null>;
  registrar(itemId: number, r: Resultado): Promise<void>;
  chave: CryptoKey;
  google: { clientId: string; clientSecret: string };
  appUrl: string;
  fetch: Fetch;
}

function corpoDoEvento(p: Pacote, appUrl: string) {
  const linhas = [
    p.description ?? '',
    p.call_provider === 'LINK' && p.meeting_url ? `Link da chamada: ${p.meeting_url}` : '',
    `Marcado pelo lab-manager · ${appUrl.replace(/\/$/, '')}/agenda`,
  ].filter(Boolean);
  return {
    id: idNoGoogle(p.event_id),
    summary: p.title,
    description: linhas.join('\n\n'),
    location: p.location ?? undefined,
    start: { dateTime: p.starts_at, timeZone: p.timezone },
    end: { dateTime: p.ends_at, timeZone: p.timezone },
    attendees: p.attendees.map((email) => ({ email })),
    ...(p.call_provider === 'GOOGLE_MEET'
      ? {
        conferenceData: {
          createRequest: { requestId: p.event_id, conferenceSolutionKey: { type: 'hangoutsMeet' } },
        },
      }
      : {}),
  };
}

async function chamar(f: Fetch, url: string, token: string, init: RequestInit) {
  const r = await f(url, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  const corpo = r.status === 204 ? {} : await r.json().catch(() => ({}));
  return { status: r.status, corpo: corpo as Record<string, unknown> };
}

async function processar(dep: Dependencias, item: ItemDaFila): Promise<Resultado> {
  const p = await dep.pacote(item.event_id);
  if (!p) return { ok: true };
  const cifrado = await dep.conexao(p.organizer_id);
  if (!cifrado) return { ok: false, semConexao: true };

  let token: string;
  try {
    token = await renovar(dep.fetch, {
      clientId: dep.google.clientId,
      clientSecret: dep.google.clientSecret,
      refreshToken: await decifrarTexto(dep.chave, cifrado),
    });
  } catch (e) {
    const codigo = e instanceof ErroDoGoogle ? e.codigo : '';
    return {
      ok: false,
      erro: codigo || 'falha ao renovar o acesso',
      reconectar: codigo === 'invalid_grant',
    };
  }

  const avisar = `sendUpdates=${p.send_invites ? 'all' : 'none'}`;
  const externo = p.mirror?.external_id ?? idNoGoogle(p.event_id);

  if (item.operation === 'CANCEL' || p.cancelled) {
    const r = await chamar(dep.fetch, `${AGENDA}/${encodeURIComponent(externo)}?${avisar}`, token, {
      method: 'DELETE',
    });
    if (r.status < 300 || r.status === 404 || r.status === 410) return { ok: true };
    return { ok: false, erro: `Google ${r.status}` };
  }

  const corpo = corpoDoEvento(p, dep.appUrl);
  const params = `conferenceDataVersion=1&${avisar}`;
  let r = p.mirror?.external_id
    ? await chamar(dep.fetch, `${AGENDA}/${encodeURIComponent(externo)}?${params}`, token, {
      method: 'PATCH',
      body: JSON.stringify(corpo),
    })
    : await chamar(dep.fetch, `${AGENDA}?${params}`, token, {
      method: 'POST',
      body: JSON.stringify(corpo),
    });
  // 409: o evento já existe (tentativa anterior que caiu no meio) → atualiza o mesmo.
  if (r.status === 409) {
    r = await chamar(dep.fetch, `${AGENDA}/${encodeURIComponent(externo)}?${params}`, token, {
      method: 'PATCH',
      body: JSON.stringify(corpo),
    });
  }
  if (r.status >= 300) return { ok: false, erro: `Google ${r.status}` };

  const link = typeof r.corpo.hangoutLink === 'string' ? r.corpo.hangoutLink : undefined;
  if (p.call_provider === 'GOOGLE_MEET' && !link) {
    // O Google às vezes cria a sala do Meet um instante depois: tenta de novo em 1 minuto.
    return { ok: false, erro: 'o Google ainda está criando a sala do Meet' };
  }
  return {
    ok: true,
    externalId: String(r.corpo.id ?? externo),
    etag: typeof r.corpo.etag === 'string' ? r.corpo.etag : undefined,
    meetingUrl: link,
  };
}

/** O app chama o carteiro do navegador (functions.invoke): precisa de CORS para o endereço do app. */
function cors(dep: Dependencias, req: Request): Record<string, string> {
  const origem = req.headers.get('origin') ?? '';
  const permitida = origem === dep.appUrl.replace(/\/$/, '') ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem);
  return {
    'access-control-allow-origin': permitida ? origem : dep.appUrl.replace(/\/$/, ''),
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

export function criarTratador(dep: Dependencias) {
  return async (req: Request): Promise<Response> => {
    const cabecalhos = cors(dep, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecalhos });
    if (req.method !== 'POST') {
      return new Response('Método não permitido.', {
        status: 405,
        headers: { ...cabecalhos, allow: 'POST, OPTIONS' },
      });
    }
    const itens = await dep.reservar(20);
    let ok = 0;
    for (const item of itens) {
      let r: Resultado;
      try {
        r = await processar(dep, item);
      } catch (e) {
        r = { ok: false, erro: e instanceof Error ? e.message.slice(0, 200) : 'erro inesperado' };
      }
      await dep.registrar(item.id, r);
      if (r.ok) ok++;
    }
    return Response.json({ processados: itens.length, enviados: ok }, { headers: cabecalhos });
  };
}
