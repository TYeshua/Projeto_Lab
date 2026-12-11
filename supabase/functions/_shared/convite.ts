// IA-4c: o e-mail do convite do projeto (texto e mensagem MIME para a API do Gmail).
import { base64url } from './google.ts';

export const ESCOPO_GMAIL = 'https://www.googleapis.com/auth/gmail.send';
export const GMAIL_ENVIAR = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export interface DetalhesDoConvite {
  code: string;
  role: string;
  expires_at: string;
  timezone: string;
  project_code: string;
  project_title: string;
  lab_name: string;
  inviter_name: string;
  /** Modo teste: nome da dona do laboratório de teste (convite de laboratório de teste). */
  teste_de?: string | null;
}

const PAPEL: Record<string, string> = {
  RESEARCHER: 'pesquisador(a)',
  REVIEWER: 'supervisor(a)',
};

/** E-mails válidos, sem repetição e em minúsculas. Devolve também os recusados. */
export function separarEmails(lista: unknown): { validos: string[]; recusados: string[] } {
  const brutos = Array.isArray(lista) ? lista.map((e) => String(e).trim().toLowerCase()) : [];
  const validos: string[] = [];
  const recusados: string[] = [];
  for (const e of brutos) {
    if (!e) continue;
    if (/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(e) && e.length <= 254) {
      if (!validos.includes(e)) validos.push(e);
    } else recusados.push(e);
  }
  return { validos, recusados };
}

export function textoDoConvite(d: DetalhesDoConvite, appUrl: string) {
  const link = `${appUrl.replace(/\/$/, '')}/convite/${encodeURIComponent(d.code)}`;
  const validade = new Intl.DateTimeFormat('pt-BR', {
    timeZone: d.timezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(d.expires_at));
  const assunto = `${
    d.teste_de ? '[Teste] ' : ''
  }Convite para o projeto ${d.project_code} — ${d.lab_name}`;
  const texto = [
    'Olá!',
    '',
    ...(d.teste_de
      ? [`Este convite vem de um ambiente de teste do lab-manager, de ${d.teste_de}.`, '']
      : []),
    `${d.inviter_name} convidou você para participar do projeto "${d.project_title}" (${d.project_code}), do ${d.lab_name}, no lab-manager, como ${
      PAPEL[d.role] ?? 'membro'
    }.`,
    '',
    'Para aceitar, abra o link abaixo e crie sua conta (ou entre, se já tiver uma):',
    link,
    '',
    `O convite vale até ${validade}.`,
    '',
    '—',
    `Enviado pelo lab-manager em nome de ${d.inviter_name}.`,
  ].join('\r\n');
  return { assunto, texto, link };
}

function base64Utf8(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/** Mensagem RFC 2822 em base64url, como o campo `raw` da API do Gmail pede. */
export function mensagemCrua(para: string, assunto: string, texto: string): string {
  const corpo = base64Utf8(texto).replace(/.{1,76}/g, (l) => `${l}\r\n`);
  const mensagem = [
    `To: ${para}`,
    `Subject: =?UTF-8?B?${base64Utf8(assunto)}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    corpo,
  ].join('\r\n');
  return base64url(new TextEncoder().encode(mensagem));
}
