// Edge Function enviar-emails (Fase 2B, H5): o carteiro dos avisos por e-mail. Monta os resumos
// diários que já venceram, reserva os e-mails "na hora" da fila email_outbox (até o limite do
// dia), envia pela API do Brevo e registra o resultado (com nova tentativa e recuo). Chamada pelo
// pg_cron e, se o pg_net estiver ligado, logo depois de cada aviso.
//
// Nada sensível sai daqui: o e-mail leva só o título e o corpo do aviso (que já não têm valor de
// bolsa nem texto de relatório), o link para o app e o link de descadastro daquele tipo.

export interface ItemDaFila {
  id: number;
  to_email: string | null;
  kind: string;
  subject: string;
  body_text: string;
  link: string | null;
  merged_count: number;
  unsubscribe_token: string | null;
}

export interface Dependencias {
  montarResumos(): Promise<number>;
  reservar(limite: number): Promise<ItemDaFila[]>;
  registrar(id: number, ok: boolean, erro?: string): Promise<void>;
  brevo: { chave: string; remetente: string; nome?: string };
  appUrl: string;
  fetch: typeof fetch;
}

const BREVO = 'https://api.brevo.com/v3/smtp/email';

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(
    /"/g,
    '&quot;',
  );
}

/** Conteúdo do e-mail (texto e HTML simples), a partir do item da fila. */
export function montarEmail(item: ItemDaFila, appUrl: string) {
  const base = appUrl.replace(/\/$/, '');
  const link = `${base}${item.link ?? '/notificacoes'}`;
  const descadastro = item.unsubscribe_token
    ? `${base}/descadastrar?t=${encodeURIComponent(item.unsubscribe_token)}`
    : null;
  const extra = item.merged_count > 1
    ? `\n\n(e mais ${item.merged_count - 1} aviso(s) do mesmo assunto nos últimos minutos)`
    : '';
  const assunto = item.subject.startsWith('[lab-manager]')
    ? item.subject
    : `[lab-manager] ${item.subject}`;
  const texto = [
    item.body_text + extra,
    `Abrir no lab-manager: ${link}`,
    descadastro
      ? `Não quer mais receber este tipo de aviso por e-mail? ${descadastro}`
      : 'Você recebeu este e-mail pelo lab-manager.',
  ].join('\n\n');
  const paragrafos = (item.body_text + extra)
    .split('\n')
    .map((l) => `<p style="margin:0 0 8px">${escapar(l)}</p>`)
    .join('');
  const html =
    `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#1d2b33;line-height:1.5">
${paragrafos}
<p style="margin:16px 0"><a href="${escapar(link)}">Abrir no lab-manager</a></p>
<p style="margin:24px 0 0;font-size:12px;color:#5b6b73">${
      descadastro
        ? `Não quer mais receber este tipo de aviso por e-mail? <a href="${
          escapar(descadastro)
        }">Descadastrar</a>`
        : 'Você recebeu este e-mail pelo lab-manager.'
    }</p>
</body></html>`;
  return { assunto, texto, html, descadastro };
}

export function criarTratador(d: Dependencias) {
  return async (_req: Request): Promise<Response> => {
    const resumos = await d.montarResumos();
    const itens = await d.reservar(20);
    let enviados = 0;
    let falhas = 0;
    for (const item of itens) {
      if (!item.to_email) {
        await d.registrar(item.id, false, 'Sem destinatário.');
        falhas++;
        continue;
      }
      const e = montarEmail(item, d.appUrl);
      try {
        const r = await d.fetch(BREVO, {
          method: 'POST',
          headers: {
            'api-key': d.brevo.chave,
            'content-type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { email: d.brevo.remetente, name: d.brevo.nome ?? 'lab-manager' },
            to: [{ email: item.to_email }],
            subject: e.assunto,
            textContent: e.texto,
            htmlContent: e.html,
            ...(e.descadastro ? { headers: { 'List-Unsubscribe': `<${e.descadastro}>` } } : {}),
          }),
        });
        if (r.ok) {
          await d.registrar(item.id, true);
          enviados++;
        } else {
          const corpo = await r.text().catch(() => '');
          await d.registrar(item.id, false, `Brevo ${r.status}: ${corpo.slice(0, 300)}`);
          falhas++;
        }
      } catch (err) {
        await d.registrar(item.id, false, err instanceof Error ? err.message : String(err));
        falhas++;
      }
    }
    return new Response(JSON.stringify({ resumos, enviados, falhas }), {
      headers: { 'content-type': 'application/json' },
    });
  };
}
