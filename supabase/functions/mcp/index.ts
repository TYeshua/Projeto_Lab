// Edge Function mcp (IA-2): o lab-manager como servidor MCP, com o token do próprio usuário.
// Esta função NUNCA usa a chave de serviço (varredura no CI). Ainda não implementada: 501.
Deno.serve(() =>
  Response.json({ erro: 'O conector de assistentes de IA ainda não está disponível.' }, {
    status: 501,
  })
);
