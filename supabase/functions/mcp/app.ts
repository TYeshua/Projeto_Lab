// Montagem HTTP do servidor MCP, como no guia "Deploy MCP servers → Add authentication" do Supabase:
// 1. withOAuthProtectedResource publica os metadados de descoberta OAuth (RFC 9728) e põe
//    WWW-Authenticate no 401;
// 2. withSupabase({ auth: 'user' }) valida o token do servidor OAuth do Supabase Auth e entrega um
//    cliente com o token DA PRÓPRIA PESSOA (a RLS e as RPCs ai_* decidem o que ela vê);
// 3. createMcpHandler serve o MCP por Streamable HTTP, sem sessão (um servidor por requisição).
import { createMcpHandler } from 'npm:@modelcontextprotocol/server@2.4.0';
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@1.10.0';
import { criarServidor } from './servidor.ts';

export function criarApp(): (req: Request) => Promise<Response> {
  return withOAuthProtectedResource(
    withSupabase({ auth: 'user' }, async (req, { supabase }) => {
      // IA-3b: vincula esta sessão OAuth ao consentimento dado com a verificação em duas etapas
      // (ver a migração 20261212000004). Sem consentimento recente, não muda nada.
      await supabase.rpc('ai_bind_session').then(
        () => undefined,
        () => undefined,
      );
      const mcp = createMcpHandler(() =>
        criarServidor(async (rpc, args) => {
          const { data, error } = await supabase.rpc(rpc, args);
          return { data, error: error ? { message: error.message, code: error.code } : null };
        })
      );
      try {
        return await mcp.fetch(req);
      } finally {
        await mcp.close();
      }
    }),
  );
}
