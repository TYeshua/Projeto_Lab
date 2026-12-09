// O cofre da simulação: e-mail, senha e chave do autenticador de cada robô, mais o que a
// montagem descobriu (endereço do projeto, convite, planos). Na sua máquina fica em
// frontend/.robos/cofre.json (fora do Git). No GitHub Actions vem do segredo ROBOS_COFRE (o
// mesmo JSON em base64). As senhas são sorteadas na montagem; ninguém as escolhe nem as vê.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface Credencial {
  email: string;
  senha: string;
  totp?: string;
}

export interface Cofre {
  base: string;
  atores: Record<string, Credencial>;
  labs: Record<string, { projetoUrl?: string; convite?: string }>;
  planos: Record<string, string>;
  /** Bolsistas com o plano já homologado (a coordenação não reabre esses planos todo dia). */
  homologados?: string[];
}

export const PASTA = resolve(process.cwd(), '.robos');
const ARQUIVO = resolve(PASTA, 'cofre.json');
const NO_GITHUB = Boolean(process.env.ROBOS_COFRE);

export function abrirCofre(base: string): Cofre {
  if (NO_GITHUB) {
    return JSON.parse(Buffer.from(process.env.ROBOS_COFRE!, 'base64').toString('utf8')) as Cofre;
  }
  if (existsSync(ARQUIVO)) {
    const cofre = JSON.parse(readFileSync(ARQUIVO, 'utf8')) as Cofre;
    if (cofre.base !== base) {
      throw new Error(
        `O cofre em .robos/cofre.json é de ${cofre.base}, não de ${base}. Use outra pasta ou apague o arquivo.`,
      );
    }
    return cofre;
  }
  return { base, atores: {}, labs: {}, planos: {} };
}

/** Grava o cofre (só na sua máquina; no GitHub ele é só de leitura). */
export function guardarCofre(cofre: Cofre) {
  if (NO_GITHUB) return;
  mkdirSync(PASTA, { recursive: true });
  writeFileSync(ARQUIVO, JSON.stringify(cofre, null, 2));
}

/** Senha forte sorteada (letras, números e símbolos). */
export function sortearSenha(): string {
  return `${randomBytes(15).toString('base64url')}!9a`;
}

/**
 * E-mail do robô. Com ROBO_EMAIL_BASE (ex.: voce@gmail.com) vira voce+robo-<slug>@gmail.com:
 * se a homologação pedir confirmação, os e-mails chegam na sua caixa. Sem ele, usa
 * ROBO_EMAIL_DOMINIO (padrão robos.local, para o ensaio no CI local).
 */
export function emailDoRobo(slug: string): string {
  const base = process.env.ROBO_EMAIL_BASE?.trim();
  if (base) {
    const [usuario, dominio] = base.split('@');
    return `${usuario}+robo-${slug}@${dominio}`;
  }
  return `robo-${slug}@${process.env.ROBO_EMAIL_DOMINIO?.trim() || 'robos.local'}`;
}
