// Edge Function mcp (IA-2, verify_jwt = false: a autenticação MCP é feita dentro da função).
// O lab-manager como servidor MCP só de leitura, com o token do próprio usuário. Esta função
// NUNCA usa a chave de serviço (varredura no CI: verificar_segredos.ts).
import { criarApp } from './app.ts';

Deno.serve(criarApp());
