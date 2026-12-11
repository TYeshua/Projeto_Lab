// Edge Function modo-teste (verify_jwt = false: o pg_cron chama a limpeza com um segredo próprio;
// as outras rotas validam o JWT do app por dentro). Usa o service role para criar e apagar as contas
// sintéticas no Auth, enviar as imagens de evidência e chamar as funções internas _sandbox_*.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { imagemDeEvidencia } from './imagem.ts';
import { criarTratador, type Teste } from './tratador.ts';

function exigir(nome: string): string {
  const v = Deno.env.get(nome);
  if (!v) throw new Error(`Secret ${nome} não configurado.`);
  return v;
}

const url = exigir('SUPABASE_URL');
const chaveAnonima = exigir('SUPABASE_ANON_KEY');
const banco = createClient(url, exigir('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function rpc<T>(nome: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await banco.rpc(nome, args);
  if (error) throw new Error(`${nome}: ${error.message}`);
  return data as T;
}

Deno.serve(
  criarTratador({
    senha: Deno.env.get('MODO_TESTE_SENHA') || null,
    segredoLimpeza: Deno.env.get('MODO_TESTE_SEGREDO_LIMPEZA') || null,
    appUrl: exigir('APP_URL'),
    dominio: Deno.env.get('MODO_TESTE_DOMINIO') || 'teste.invalid',
    async usuario(jwt) {
      const { data } = await banco.auth.getUser(jwt);
      return data.user?.id ?? null;
    },
    async testeDe(userId) {
      const { data, error } = await banco
        .from('sandboxes')
        .select('id, owner_id, status, coord_user_id, researcher_user_id, expires_at')
        .or(`owner_id.eq.${userId},coord_user_id.eq.${userId},researcher_user_id.eq.${userId}`)
        .in('status', ['CRIANDO', 'ATIVO', 'APAGANDO'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as Teste | null) ?? null;
    },
    iniciar: (dona, dias, fuso) =>
      rpc<string>('_sandbox_begin', { p_owner: dona, p_retention: dias, p_timezone: fuso }),
    async criarConta(email, nome, senha) {
      const { data, error } = await banco.auth.admin.createUser({
        email,
        password: senha,
        email_confirm: true,
        user_metadata: { full_name: nome },
      });
      if (error || !data.user) {
        throw new Error(`Conta de teste: ${error?.message ?? 'sem usuário'}`);
      }
      return data.user.id;
    },
    semear: (teste, coord, bolsista, extras) =>
      rpc<{ evidencias: string[] }>('_sandbox_seed', {
        p_sandbox: teste,
        p_coord: coord,
        p_researcher: bolsista,
        p_extras: extras,
      }),
    async enviarImagem(caminho, bytes) {
      const { error } = await banco.storage.from('evidencias').upload(caminho, bytes, {
        contentType: 'image/png',
        upsert: true,
      });
      if (error) throw new Error(`Imagem de evidência: ${error.message}`);
    },
    imagem: imagemDeEvidencia,
    listarParaApagar: (teste) =>
      rpc<{ arquivos: { bucket: string; caminho: string }[] }>('_sandbox_purge_list', {
        p_sandbox: teste,
      }),
    async apagarArquivos(bucket, caminhos) {
      const { error } = await banco.storage.from(bucket).remove(caminhos);
      if (error) throw new Error(`Arquivos de ${bucket}: ${error.message}`);
    },
    apagarNoBanco: (teste) =>
      rpc<{ usuarios: string[] }>('_sandbox_purge_db', { p_sandbox: teste }),
    async apagarConta(userId) {
      const { error } = await banco.auth.admin.deleteUser(userId);
      return !error || /not.?found/i.test(error.message);
    },
    async desativarConta(userId) {
      await banco.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
    },
    async sessaoDe(userId) {
      const { data: u, error: e1 } = await banco.auth.admin.getUserById(userId);
      if (e1 || !u.user?.email) throw new Error('Conta de teste não encontrada.');
      const { data: link, error: e2 } = await banco.auth.admin.generateLink({
        type: 'magiclink',
        email: u.user.email,
      });
      if (e2 || !link.properties?.hashed_token) {
        throw new Error('Não foi possível gerar a entrada.');
      }
      // Cliente novo e sem memória: a sessão vai só para quem pediu.
      const anonimo = createClient(url, chaveAnonima, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await anonimo.auth.verifyOtp({
        token_hash: link.properties.hashed_token,
        type: 'email',
      });
      if (error || !data.session) throw new Error('Não foi possível abrir a sessão de teste.');
      return {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
      };
    },
    vencidos: async () => (await rpc<string[] | null>('_sandboxes_para_apagar', {})) ?? [],
    async registrar(acao, dona, dados) {
      await banco.from('audit_log').insert({
        table_name: 'sandboxes',
        action: acao,
        actor_id: dona,
        new_data: dados,
      });
    },
    aleatorio(bytes) {
      const b = crypto.getRandomValues(new Uint8Array(bytes));
      return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    },
    esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
  }),
);
