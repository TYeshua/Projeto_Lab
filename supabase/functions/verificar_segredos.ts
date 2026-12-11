// T-AI-C08: varredura estática. A chave de serviço só pode aparecer nas funções que precisam
// dela (agenda-ics, agenda-sync, conexoes-oauth, desde a Fase 2B/H5 enviar-emails e, no Modo
// teste, modo-teste). NUNCA na função mcp, que age com o token do próprio usuário, nem em função
// nova sem passar por esta lista. Também barra segredos escritos no código e, desde o H4, mensagens diretas na mcp.
const PROIBIDO_NO_MCP = /service_role|SERVICE_ROLE/i;
// Fase 2B (H4): a IA não lê mensagens diretas. Nenhuma tabela, RPC ou bucket delas na função mcp.
const MENSAGENS_NO_MCP =
  /\b(conversations|conversation_members|conversation_messages|my_conversations|message_reads|send_message|start_conversation|my_message_contacts|my_unread_messages_count)\b|['"]messages['"]|['"]mensagens['"]/;
const COM_CHAVE_DE_SERVICO = new Set([
  'agenda-ics',
  'agenda-sync',
  'conexoes-oauth',
  'enviar-emails',
  'modo-teste',
]);
const SEGREDO_LITERAL =
  /(eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9]{20,}|GOCSPX-[a-zA-Z0-9_-]{10,})/;

const problemas: string[] = [];
async function varrer(dir: URL, regra: (caminho: string, texto: string) => void) {
  for await (const e of Deno.readDir(dir)) {
    const caminho = new URL(e.isDirectory ? `${e.name}/` : e.name, dir);
    if (e.isDirectory) await varrer(caminho, regra);
    else if (/\.(ts|js|json)$/.test(e.name)) {
      regra(decodeURIComponent(caminho.pathname), await Deno.readTextFile(caminho));
    }
  }
}

await varrer(new URL('./mcp/', import.meta.url), (c, t) => {
  if (PROIBIDO_NO_MCP.test(t)) {
    problemas.push(`${c}: a função mcp não pode usar a chave de serviço`);
  }
  if (MENSAGENS_NO_MCP.test(t)) {
    problemas.push(`${c}: a função mcp não pode ler mensagens diretas (Fase 2B, H4)`);
  }
});
await varrer(new URL('./', import.meta.url), (c, t) => {
  if (!c.endsWith('verificar_segredos.ts') && SEGREDO_LITERAL.test(t)) {
    problemas.push(`${c}: parece um segredo escrito no código`);
  }
});
for await (const e of Deno.readDir(new URL('./', import.meta.url))) {
  if (!e.isDirectory || e.name.startsWith('_') || COM_CHAVE_DE_SERVICO.has(e.name)) continue;
  await varrer(new URL(`./${e.name}/`, import.meta.url), (c, t) => {
    if (/SUPABASE_SERVICE_ROLE_KEY/.test(t)) {
      problemas.push(`${c}: só as funções autorizadas usam a chave de serviço`);
    }
  });
}

if (problemas.length > 0) {
  console.error(problemas.join('\n'));
  Deno.exit(1);
}
console.log('Varredura de segredos: ok.');
