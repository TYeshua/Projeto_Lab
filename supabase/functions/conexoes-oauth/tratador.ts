// Edge Function conexoes-oauth (IA-4, só Google nesta etapa): conectar e desconectar a agenda.
// Fluxo OAuth SEPARADO do login: opcional, incremental e revogável.
//   POST /conexoes-oauth/iniciar      (JWT do app) → { url } para abrir o consentimento do Google
//   GET  /conexoes-oauth/retorno      (o Google volta aqui) → troca o código, cifra o refresh
//                                     token e volta para /perfil?conexao=ok|erro
//   POST /conexoes-oauth/desconectar  (JWT do app) → revoga no Google e apaga o token
//   POST /conexoes-oauth/enviar-convite (JWT do app) → envia o convite do projeto pelo Gmail de
//                                     quem convida (IA-4c; escopo gmail.send, pedido à parte)
// O `state` é cifrado com AES-GCM (cofre): leva a pessoa, o verificador PKCE e a validade de
// 10 minutos; adulterado ou vencido, é recusado.
import { type CifradoEmTexto, cifrarTexto, decifrarTexto } from '../_shared/cofre.ts';
import {
  type DetalhesDoConvite,
  ESCOPO_GMAIL,
  GMAIL_ENVIAR,
  mensagemCrua,
  separarEmails,
  textoDoConvite,
} from '../_shared/convite.ts';
import {
  base64url,
  deBase64url,
  emailDoIdToken,
  type Fetch,
  pkce,
  renovar,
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
  /** Escopos concedidos na conexão Google ATIVA da pessoa ([] se não houver). */
  escopos(userId: string): Promise<string[]>;
  /** prepare_invite_email com o token da própria pessoa (confere permissão e limite). */
  prepararConvite(req: Request, code: string, quantidade: number): Promise<DetalhesDoConvite>;
  desligar(userId: string): Promise<void>;
  agora(): number;
}

const VALIDADE_MS = 10 * 60 * 1000;

interface Estado {
  u: string;
  p: 'GOOGLE';
  v: string;
  e: number;
  /** Página do app para onde voltar (caminho relativo), ex.: a do projeto. */
  r?: string;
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
  const voltar = (resultado: 'ok' | 'erro' | 'recusado', caminho?: string) => {
    const base = dep.appUrl.replace(/\/$/, '');
    if (caminho) {
      const junta = caminho.includes('?') ? '&' : '?';
      return Response.redirect(`${base}${caminho}${junta}conexao=${resultado}`, 302);
    }
    return Response.redirect(`${base}/perfil?conexao=${resultado}#conexoes`, 302);
  };

  return async (req: Request): Promise<Response> => {
    const rota = new URL(req.url).pathname.split('/').pop() ?? '';
    const cabecalhos = cors(dep, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecalhos });

    if (rota === 'iniciar' && req.method === 'POST') {
      const userId = await dep.usuario(req);
      if (!userId) {
        return Response.json({ erro: 'Entre na sua conta.' }, { status: 401, headers: cabecalhos });
      }
      const pedido = (await req.json().catch(() => ({}))) as { gmail?: boolean; volta?: string };
      // Só caminhos do próprio app: "/algo", nunca "//outro-site" nem endereço completo.
      const volta = typeof pedido.volta === 'string' && /^\/[a-zA-Z0-9]/.test(pedido.volta) &&
          pedido.volta.length <= 200
        ? pedido.volta
        : undefined;
      const { verificador, desafio } = await pkce();
      const state = await selar(dep.chave, {
        u: userId,
        p: 'GOOGLE',
        v: verificador,
        e: dep.agora() + VALIDADE_MS,
        r: volta,
      });
      const url = urlDeAutorizacao({
        clientId: dep.google.clientId,
        redirectUri: dep.redirectUri,
        state,
        desafio,
        escopo: pedido.gmail ? `${dep.google.escopo} ${ESCOPO_GMAIL}` : dep.google.escopo,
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
          return voltar('recusado', estado.r);
        }
        await dep.salvar({
          userId: estado.u,
          email: emailDoIdToken(t.id_token),
          escopos,
          token: await cifrarTexto(dep.chave, t.refresh_token),
        });
        return voltar('ok', estado.r);
      } catch {
        return voltar('erro', estado.r);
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

    if (rota === 'enviar-convite' && req.method === 'POST') {
      const userId = await dep.usuario(req);
      if (!userId) {
        return Response.json({ erro: 'Entre na sua conta.' }, { status: 401, headers: cabecalhos });
      }
      const pedido = (await req.json().catch(() => ({}))) as { code?: string; emails?: unknown };
      const { validos, recusados } = separarEmails(pedido.emails);
      if (!pedido.code || validos.length === 0) {
        return Response.json(
          { erro: 'Informe pelo menos um e-mail válido.', recusados },
          { status: 400, headers: cabecalhos },
        );
      }
      const escopos = await dep.escopos(userId);
      const atual = await dep.tokenAtual(userId);
      if (!atual || !escopos.includes(ESCOPO_GMAIL)) {
        return Response.json(
          {
            erro: 'Permita o envio de convites pelo seu Gmail em Meu perfil → Conexões.',
            codigo: 'SEM_GMAIL',
          },
          { status: 409, headers: cabecalhos },
        );
      }
      let detalhes: DetalhesDoConvite;
      try {
        detalhes = await dep.prepararConvite(req, pedido.code, validos.length);
      } catch (e) {
        return Response.json(
          { erro: e instanceof Error ? e.message : 'Não foi possível preparar o convite.' },
          { status: 403, headers: cabecalhos },
        );
      }
      let acesso: string;
      try {
        acesso = await renovar(dep.fetch, {
          clientId: dep.google.clientId,
          clientSecret: dep.google.clientSecret,
          refreshToken: await decifrarTexto(dep.chave, atual),
        });
      } catch {
        return Response.json(
          { erro: 'O Google não aceitou o acesso. Reconecte a agenda Google em Meu perfil.' },
          { status: 409, headers: cabecalhos },
        );
      }
      const { assunto, texto } = textoDoConvite(detalhes, dep.appUrl);
      const enviados: string[] = [];
      const falhas: string[] = [];
      for (const para of validos) {
        const r = await dep.fetch(GMAIL_ENVIAR, {
          method: 'POST',
          headers: { authorization: `Bearer ${acesso}`, 'content-type': 'application/json' },
          body: JSON.stringify({ raw: mensagemCrua(para, assunto, texto) }),
        }).catch(() => null);
        if (r?.ok) enviados.push(para);
        else falhas.push(para);
        await r?.body?.cancel().catch(() => undefined);
      }
      return Response.json({ enviados, falhas, recusados }, { headers: cabecalhos });
    }

    return Response.json({ erro: 'Rota não encontrada.' }, { status: 404, headers: cabecalhos });
  };
}
