// Edge Function modo-teste (Modo teste, T2). Cria o laboratório de teste com as contas sintéticas,
// entra como Coordenação de teste ou Bolsista de teste, apaga e recria. Toda entrada pede a senha
// do Modo teste (secret MODO_TESTE_SENHA, nunca no repositório). A limpeza diária vem do pg_cron,
// com o segredo MODO_TESTE_SEGREDO_LIMPEZA no cabeçalho x-segredo-limpeza.
//
// Sessão da persona: auth.admin.generateLink({ type: 'magiclink' }) devolve properties.hashed_token
// sem enviar e-mail; auth.verifyOtp({ token_hash, type: 'email' }) troca o token por uma sessão.
// A senha das contas sintéticas é aleatória e nunca sai do servidor.

export type Persona = 'coordenacao' | 'bolsista';

export interface Teste {
  id: string;
  owner_id: string;
  status: 'CRIANDO' | 'ATIVO' | 'APAGANDO' | 'APAGADO';
  coord_user_id: string | null;
  researcher_user_id: string | null;
  expires_at: string;
}

export interface Sessao {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
}

export interface Dependencias {
  /** Secret MODO_TESTE_SENHA (null = Modo teste desligado). */
  senha: string | null;
  /** Secret MODO_TESTE_SEGREDO_LIMPEZA, para o pg_cron. */
  segredoLimpeza: string | null;
  appUrl: string;
  /** Domínio dos e-mails das contas sintéticas (padrão teste.invalid). */
  dominio: string;
  usuario(jwt: string): Promise<string | null>;
  testeDe(userId: string): Promise<Teste | null>;
  iniciar(dona: string, dias: number, fuso: string): Promise<string>;
  criarConta(email: string, nome: string, senha: string): Promise<string>;
  semear(
    teste: string,
    coord: string,
    bolsista: string,
    extras: string[],
  ): Promise<{ evidencias: string[] }>;
  enviarImagem(caminho: string, bytes: Uint8Array): Promise<void>;
  imagem(semente: number): Promise<Uint8Array>;
  listarParaApagar(teste: string): Promise<{
    arquivos: { bucket: string; caminho: string }[];
    usuarios?: string[];
    eventos_google?: number;
  }>;
  apagarArquivos(bucket: string, caminhos: string[]): Promise<void>;
  apagarNoBanco(teste: string): Promise<{ usuarios: string[] }>;
  apagarConta(userId: string): Promise<boolean>;
  desativarConta(userId: string): Promise<void>;
  sessaoDe(userId: string): Promise<Sessao>;
  vencidos(): Promise<string[]>;
  /** Avisa as donas dos testes que vencem em até um dia e meio (uma vez por prazo). */
  avisarVencimento(): Promise<number>;
  /** Roda o agenda-sync, que cancela no Google os eventos cancelados pela limpeza. */
  sincronizarAgenda(): Promise<void>;
  /** Revoga no Google e apaga as conexões Google das contas de teste. */
  revogarGoogle(usuarios: string[]): Promise<number>;
  registrar(acao: string, dona: string, dados: Record<string, unknown>): Promise<void>;
  aleatorio(bytes: number): string;
  esperar(ms: number): Promise<void>;
}

const DIAS = [3, 7, 15, 30];

function cors(dep: Dependencias, req: Request): Record<string, string> {
  const origem = req.headers.get('origin') ?? '';
  const permitida = origem === dep.appUrl.replace(/\/$/, '') ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem);
  return {
    'access-control-allow-origin': permitida ? origem : dep.appUrl,
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

async function resumo(texto: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
}

/** Compara a senha em tempo constante (pelo resumo SHA-256 das duas). */
export async function senhaConfere(digitada: string, correta: string): Promise<boolean> {
  const [a, b] = await Promise.all([resumo(digitada), resumo(correta)]);
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i]! ^ b[i]!;
  return dif === 0;
}

class Recusa extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

/** Apaga o teste: arquivos, banco e contas (as que não dá para apagar ficam desativadas). */
export async function apagarTeste(dep: Dependencias, teste: string) {
  const lista = await dep.listarParaApagar(teste);
  // Antes de apagar as contas: o que foi para o Google é cancelado lá, e o acesso é revogado.
  if ((lista.eventos_google ?? 0) > 0) await dep.sincronizarAgenda().catch(() => undefined);
  const google = await dep.revogarGoogle(lista.usuarios ?? []).catch(() => 0);
  const porBalde = new Map<string, string[]>();
  for (const a of lista.arquivos) {
    porBalde.set(a.bucket, [...(porBalde.get(a.bucket) ?? []), a.caminho]);
  }
  let arquivos = 0;
  for (const [balde, caminhos] of porBalde) {
    for (let i = 0; i < caminhos.length; i += 100) {
      const lote = caminhos.slice(i, i + 100);
      await dep.apagarArquivos(balde, lote);
      arquivos += lote.length;
    }
  }
  const { usuarios } = await dep.apagarNoBanco(teste);
  let mantidas = 0;
  for (const u of usuarios) {
    if (!(await dep.apagarConta(u))) {
      // Tem dados num laboratório real (o testador levou a conta para lá): fica, mas sem entrar.
      await dep.desativarConta(u);
      mantidas++;
    }
  }
  return {
    arquivos,
    contas: usuarios.length - mantidas,
    contas_desativadas: mantidas,
    eventos_google: lista.eventos_google ?? 0,
    conexoes_google: google,
  };
}

async function criarTeste(dep: Dependencias, dona: string, dias: number, fuso: string) {
  const teste = await dep.iniciar(dona, dias, fuso);
  const criadas: string[] = [];
  try {
    const conta = async (papel: string, nome: string) => {
      const id = await dep.criarConta(
        `${papel}.${dep.aleatorio(6)}@${dep.dominio}`,
        nome,
        dep.aleatorio(32),
      );
      criadas.push(id);
      return id;
    };
    const coord = await conta('coordenacao', 'Coordenação de teste');
    const bolsista = await conta('bolsista', 'Bolsista de teste');
    const extras = [
      await conta('ficticio', 'Rafael Moura'),
      await conta('ficticio', 'Dra. Luísa Campos'),
      await conta('ficticio', 'Tiago Nunes'),
      await conta('ficticio', 'Beatriz Lima'),
    ];
    const { evidencias } = await dep.semear(teste, coord, bolsista, extras);
    let i = 0;
    for (const caminho of evidencias) await dep.enviarImagem(caminho, await dep.imagem(++i));
    await dep.registrar('MODO_TESTE_LIGADO', dona, { dias, contas: criadas.length });
    return teste;
  } catch (e) {
    // Desfaz o que deu para fazer: o teste (banco e arquivos) e as contas criadas.
    try {
      await apagarTeste(dep, teste);
    } catch {
      // A limpeza diária pega o que sobrar (o teste fica CRIANDO e vence em 1 hora).
    }
    for (const id of criadas) await dep.apagarConta(id).catch(() => false);
    throw e;
  }
}

export function criarTratador(dep: Dependencias) {
  return async (req: Request): Promise<Response> => {
    const cabecalhos = cors(dep, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabecalhos });
    const json = (corpo: unknown, status = 200) =>
      new Response(JSON.stringify(corpo), {
        status,
        headers: { ...cabecalhos, 'content-type': 'application/json' },
      });
    if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
    const rota = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';

    try {
      // Limpeza diária (pg_cron): só com o segredo de limpeza.
      if (rota === 'limpar-vencidos') {
        const segredo = req.headers.get('x-segredo-limpeza') ?? '';
        if (!dep.segredoLimpeza || !(await senhaConfere(segredo, dep.segredoLimpeza))) {
          throw new Recusa(403, 'Sem permissão.');
        }
        const avisados = await dep.avisarVencimento().catch(() => 0);
        const ids = await dep.vencidos();
        const resultados = [];
        for (const id of ids) {
          try {
            resultados.push({ id, ok: true, ...(await apagarTeste(dep, id)) });
          } catch (e) {
            resultados.push({ id, ok: false, erro: e instanceof Error ? e.message : String(e) });
          }
        }
        return json({ avisados, apagados: resultados.filter((r) => r.ok).length, resultados });
      }

      if (!dep.senha) throw new Recusa(503, 'O Modo teste está desligado neste ambiente.');
      const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      const eu = jwt ? await dep.usuario(jwt) : null;
      if (!eu) throw new Recusa(401, 'Entre na sua conta.');
      const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;

      const exigirSenha = async () => {
        if (!(await senhaConfere(String(corpo.senha ?? ''), dep.senha!))) {
          await dep.esperar(1500);
          throw new Recusa(403, 'Senha do Modo teste incorreta.');
        }
      };
      const dias = DIAS.includes(Number(corpo.dias)) ? Number(corpo.dias) : 7;
      const fuso = typeof corpo.fuso === 'string' ? corpo.fuso.slice(0, 64) : 'America/Belem';
      const atual = await dep.testeDe(eu);

      if (rota === 'criar') {
        await exigirSenha();
        if (atual) throw new Recusa(409, 'Você já tem um laboratório de teste.');
        const teste = await criarTeste(dep, eu, dias, fuso);
        return json({ ok: true, teste });
      }

      if (rota === 'entrar') {
        await exigirSenha();
        const persona = corpo.persona as Persona;
        if (persona !== 'coordenacao' && persona !== 'bolsista') {
          throw new Recusa(400, 'Escolha a Coordenação de teste ou a Bolsista de teste.');
        }
        // Quem pede é a dona do teste ou uma das personas dele (trocando de uma para a outra).
        if (!atual || atual.status !== 'ATIVO') {
          throw new Recusa(404, 'Você não tem um laboratório de teste ativo.');
        }
        const alvo = persona === 'coordenacao' ? atual.coord_user_id : atual.researcher_user_id;
        if (!alvo) throw new Recusa(404, 'Conta de teste não encontrada.');
        const sessao = await dep.sessaoDe(alvo);
        await dep.registrar('MODO_TESTE_ENTROU', atual.owner_id, { persona });
        return json({ ok: true, persona, sessao, apaga_em: atual.expires_at });
      }

      if (rota === 'apagar' || rota === 'recriar') {
        if (rota === 'recriar') await exigirSenha();
        if (!atual || atual.owner_id !== eu) {
          throw new Recusa(403, 'Só a dona do teste apaga ou recria.');
        }
        const r = await apagarTeste(dep, atual.id);
        if (rota === 'apagar') return json({ ok: true, ...r });
        const teste = await criarTeste(dep, eu, dias, fuso);
        return json({ ok: true, teste });
      }

      return json({ erro: 'Rota desconhecida.' }, 404);
    } catch (e) {
      if (e instanceof Recusa) return json({ erro: e.message }, e.status);
      const mensagem = e instanceof Error ? e.message : String(e);
      console.error('modo-teste', mensagem);
      return json({ erro: 'Não foi possível concluir. Tente de novo.' }, 500);
    }
  };
}
