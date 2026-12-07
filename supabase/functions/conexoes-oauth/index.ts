// Edge Function conexoes-oauth (IA-4): conectar e desconectar a agenda Google ou Microsoft.
// Ainda não implementada: responde 501.
Deno.serve(() =>
  Response.json({ erro: 'Conectar agendas externas ainda não está disponível.' }, { status: 501 })
);
