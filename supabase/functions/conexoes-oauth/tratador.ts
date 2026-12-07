// Edge Function conexoes-oauth (IA-4, só Google nesta etapa): conectar e desconectar a agenda.
// Fluxo OAuth SEPARADO do login: opcional, incremental e revogável.
//   POST /conexoes-oauth/iniciar      (JWT do app) → { url } para abrir o consentimento do Google
//   GET  /conexoes-oauth/retorno      (o Google volta aqui) → troca o código, cifra o refresh
//                                     token e volta para /perfil?conexao=ok|erro
//   POST /conexoes-oauth/desconectar  (JWT do app) → revoga no Google e apaga o token
// O `state` é cifrado com AES-GCM (cofre): leva a pessoa, o verificador PKCE e a validade de
// 10 minutos; adulterado ou vencido, é recusado.
import { type CifradoEmTexto, cifrarTexto, decifrarTexto } from '../_shared/cofre.ts';
import {
  base64url,
  deBase64url,
  emailDoIdToken,
  type Fetch,
  pkce,
  revogar,
  trocarCodigo,
  urlDeAutorizacao,
} from '../_shared/google.ts';

export interface Dependencias {
  /** Pessoa do JWT do app (Authorization: Bearer), ou null. */
  usuario(req: Request): Promise<string | null>;
  chave: CryptoKey;
  google: { clientId: string; clientSecret: string; escopo: string };
  redirectUri: string;
  appUrl: string;
  fetch: Fetch;
  salvar(c: {
    userId: string;
    email: string | null;
    escopos: string[];
    token: CifradoEmTexto;
  }): Promise<void>;
  tokenAtual(userId: string): Promise<CifradoEmTexto | null>;
  desligar(userId: string): Promise<void>;
  agora(): number;
}

const VALIDADE_MS = 10 * 60 * 1000;

interface Estado {
  u: string;
  p: 'GOOGLE';
  v: string;
  e: number;
}

async function selar(chave: CryptoKey, e: Estado): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    chave,
    new TextEncoder().encode(JSON.stringify(e)),
  );
  return `${base64url(iv)}.${base64url(new Uint8Array(c))}`;
}

async function abrir(chave: CryptoKey, state: string, agora: number): Promise<Estado | null> {
  const [iv, c] = state.split('.');
  if (!iv || !c) return null;
  try {
    const bruto = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: deBase64url(iv) },
      chave,
      deBase64url(c),
    );
    const e = JSON.parse(new TextDecoder().decode(bruto)) as Estado;
    return e.e > agora && e.p === 'GOOGLE' ? e : null;
  } catch {
    return null;
  }
}

function cors(dep: Dependencias, req: Request): Record<string, string> {
  const origem = req.headers.get('origin') ?? '';
  const permitida = origem === dep.appUrl ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem);
  return {
    'access-control-allow-origin': permitida ? origem : dep.appUrl,
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

export function criarTratador(dep: Dependencias) {
  const voltar = (resultado: 'ok' | 'erro' | 'recusado') =>
    Response.redirect(`${dep.appUrl.replace(/\/$/, '')}/perfil?conexao=${resultado}#conexoes`, 302);

  return async (req: Request): Promise<Response> => {
    const rota = new URL(req.url).pathname.split('/').pop() ?? '';
    const cabecalhos = cors(dep, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecalhos });

    if (rota === 'iniciar' && req.method === 'POST') {
      const userId = await dep.usuario(req);
      if (!userId) {
        return Response.json({ erro: 'Entre na sua conta.' }, { status: 401, headers: cabecalhos });
      }
      const { verificador, desafio } = await pkce();
      const state = await selar(dep.chave, {
        u: userId,
        p: 'GOOGLE',
        v: verificador,
        e: dep.agora() + VALIDADE_MS,
      });
      const url = urlDeAutorizacao({
        clientId: dep.google.clientId,
        redirectUri: dep.redirectUri,
        state,
        desafio,
        escopo: dep.google.escopo,
      });
      return Response.json({ url }, { headers: cabecalhos });
    }

    if (rota === 'retorno' && req.method === 'GET') {
      const q = new URL(req.url).searchParams;
      if (q.get('error')) return voltar('recusado');
      const estado = await abrir(dep.chave, q.get('state') ?? '', dep.agora());
      const code = q.get('code');
      if (!estado || !code) return voltar('erro');
      try {
        const t = await trocarCodigo(dep.fetch, {
          clientId: dep.google.clientId,
          clientSecret: dep.google.clientSecret,
          redirectUri: dep.redirectUri,
          code,
          verificador: estado.v,
        });
        const escopos = (t.scope ?? '').split(' ').filter(Boolean);
        // Sem refresh token ou sem o escopo da agenda (a pessoa desmarcou), não serve.
        if (!t.refresh_token || !escopos.some((s) => s.includes('calendar'))) {
          if (t.refresh_token) await revogar(dep.fetch, t.refresh_token);
          return voltar('recusado');
        }
        await dep.salvar({
          userId: estado.u,
          email: emailDoIdToken(t.id_token),
          escopos,
          token: await cifrarTexto(dep.chave, t.refresh_token),
        });
        return voltar('ok');
      } catch {
        return voltar('erro');
      }
    }

    if (rota === 'desconectar' && req.method === 'POST') {
      const userId = await dep.usuario(req);
      if (!userId) {
        return Response.json({ erro: 'Entre na sua conta.' }, { status: 401, headers: cabecalhos });
      }
      const atual = await dep.tokenAtual(userId);
      if (atual) {
        try {
          await revogar(dep.fetch, await decifrarTexto(dep.chave, atual));
        } catch {
          // Token ilegível: apagar já basta.
        }
      }
      await dep.desligar(userId);
      return Response.json({ ok: true }, { headers: cabecalhos });
    }

    return Response.json({ erro: 'Rota não encontrada.' }, { status: 404, headers: cabecalhos });
  };
}
