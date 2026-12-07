// T-AI-C08: varredura estática. A chave de serviço só pode aparecer nas funções que precisam
// dela (agenda-ics, agenda-sync, conexoes-oauth). NUNCA na função mcp, que age com o token do
// próprio usuário. Também barra segredos escritos no código.
const PROIBIDO_NO_MCP = /service_role|SERVICE_ROLE/i;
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
});
await varrer(new URL('./', import.meta.url), (c, t) => {
  if (!c.endsWith('verificar_segredos.ts') && SEGREDO_LITERAL.test(t)) {
    problemas.push(`${c}: parece um segredo escrito no código`);
  }
});

if (problemas.length > 0) {
  console.error(problemas.join('\n'));
  Deno.exit(1);
}
console.log('Varredura de segredos: ok.');
