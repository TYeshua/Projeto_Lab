// Edge Function agenda-sync (IA-4): o "carteiro" que espelha as reuniões do lab-manager no
// Google Agenda e no Outlook do organizador. Ainda não implementada: responde 501.
Deno.serve(() =>
  Response.json({ erro: 'A sincronização com agendas externas ainda não está disponível.' }, {
    status: 501,
  })
);
