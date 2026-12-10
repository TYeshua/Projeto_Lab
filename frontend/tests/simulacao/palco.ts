// O palco: cada robô tem o próprio navegador (contexto separado, como pessoas em
// computadores diferentes), entra pela tela de login com a própria senha e passa pela
// segunda etapa quando precisa. Na sua máquina a sessão fica guardada entre as rodadas e cada
// sessão é gravada em vídeo (frontend/.robos/videos). No GitHub: sem vídeo e sem sessão salva.
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { devices, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
  ativarDuasEtapas,
  chaveTotpDe,
  confirmarSegundaEtapa,
  guardarChaveTotp,
  menuDaConta,
} from '../e2e/helpers';
import { criarAcaso, Humano, sementeDaExecucao } from '../robos/humano';
import { abrirCofre, emailDoRobo, guardarCofre, PASTA, sortearSenha, type Cofre } from './cofre';
import { anotar } from './diario';
import type { Laboratorio } from './elenco';
import { lerVersao, Medidor } from './medidas';

export const BASE = process.env.ROBO_BASE_URL ?? 'http://127.0.0.1:4173';
const LOCAL_NA_MAQUINA = !process.env.CI;
const VIDEOS = resolve(PASTA, 'videos', new Date().toISOString().slice(0, 10));
const SESSOES = resolve(PASTA, 'sessoes');

export interface Ator {
  slug: string;
  nome: string;
  lab: Laboratorio;
  celular: boolean;
  contexto: BrowserContext;
  page: Page;
  humano: Humano;
  medidor: Medidor;
}

let versaoLida = false;

/**
 * Roda `fn` para cada item com no máximo `n` ao mesmo tempo (cada laboratório num "trilho":
 * como pessoas de laboratórios diferentes usando o app na mesma hora).
 */
export async function emParalelo<T>(itens: T[], n: number, fn: (item: T) => Promise<void>) {
  const fila = [...itens];
  const trilhos = Array.from({ length: Math.max(1, Math.min(n, fila.length)) }, async () => {
    for (let item = fila.shift(); item !== undefined; item = fila.shift()) await fn(item);
  });
  await Promise.all(trilhos);
}

/** Laboratórios ao mesmo tempo (ROBO_PARALELO; padrão 4 no CI, 1 na sua máquina). */
/**
 * Cache da CDN compartilhado pelos navegadores dos robôs. Cada robô abre um navegador limpo;
 * sem isto, o motor Python (Pyodide, ~10 MB do jsDelivr) era baixado de novo em toda sessão,
 * centenas de vezes por rodada, e a espera crescia com a CDN segurando os downloads repetidos
 * (no ano comprimido, de 5 s para 14 s, sem nada a ver com o app). Uma pessoa baixa uma vez e
 * usa o cache do navegador. ROBO_CACHE_CDN=0 desliga (para medir quem chega pela primeira vez).
 */
const CDN = 'https://cdn.jsdelivr.net/**';
const cacheDaCdn = new Map<
  string,
  Promise<{ status: number; headers: Record<string, string>; body: Buffer }>
>();
const USAR_CACHE_CDN = process.env.ROBO_CACHE_CDN !== '0';

export const PARALELO = Number(process.env.ROBO_PARALELO ?? (process.env.CI ? 4 : 1)) || 1;

export class Palco {
  readonly cofre: Cofre;
  private readonly atores = new Map<string, Ator>();
  /** Data simulada (o ano comprimido): o relógio do navegador de cada robô fica nela. */
  private relogio: Date | null = null;

  /** Muda a data simulada de todos os navegadores (abertos e os que abrirem depois). */
  async ajustarRelogio(data: Date) {
    this.relogio = data;
    for (const a of this.atores.values()) await a.contexto.clock.setFixedTime(data);
  }

  /** "Hoje" para o robô: a data simulada, se houver, ou a de verdade. */
  hoje(): Date {
    return this.relogio ?? new Date();
  }

  constructor(private readonly browser: Browser) {
    this.cofre = abrirCofre(BASE);
    for (const [, c] of Object.entries(this.cofre.atores)) {
      if (c.totp) guardarChaveTotp(c.email, c.totp);
    }
  }

  /** Abre (ou devolve) o navegador do robô. */
  async ator(slug: string, nome: string, lab: Laboratorio, celular = false): Promise<Ator> {
    const existente = this.atores.get(slug);
    if (existente) return existente;
    const sessao = resolve(SESSOES, `${slug}.json`);
    const contexto = await this.browser.newContext({
      ...(celular ? devices['Pixel 7'] : { viewport: { width: 1366, height: 820 } }),
      baseURL: BASE,
      locale: 'pt-BR',
      timezoneId: 'America/Belem',
      storageState: LOCAL_NA_MAQUINA && existsSync(sessao) ? sessao : undefined,
      recordVideo: LOCAL_NA_MAQUINA ? { dir: resolve(VIDEOS, slug) } : undefined,
    });
    if (this.relogio) await contexto.clock.setFixedTime(this.relogio);
    if (USAR_CACHE_CDN) {
      await contexto.route(CDN, async (rota) => {
        const url = rota.request().url();
        let item = cacheDaCdn.get(url);
        if (!item) {
          item = rota.fetch().then(async (r) => ({
            status: r.status(),
            headers: r.headers(),
            body: await r.body(),
          }));
          cacheDaCdn.set(url, item);
          item.catch(() => cacheDaCdn.delete(url));
        }
        const r = await item.catch(() => null);
        if (r && r.status === 200) await rota.fulfill(r);
        else await rota.continue();
      });
    }
    // Ninguém espera para sempre: um botão que não aparece vira tropeço no diário, não trava o dia.
    contexto.setDefaultTimeout(20_000);
    contexto.setDefaultNavigationTimeout(45_000);
    const page = await contexto.newPage();
    let semente = sementeDaExecucao();
    for (const ch of slug) semente = (semente * 31 + ch.charCodeAt(0)) >>> 0;
    if (!versaoLida) {
      versaoLida = true;
      await lerVersao(BASE);
    }
    const humano = new Humano(page, criarAcaso(semente), celular);
    const jeito = lab.bolsistas.find((b) => b.slug === slug)?.jeito ?? 'coordenação';
    const medidor = new Medidor(
      { robo: nome, slug, lab: lab.nome, jeito, dispositivo: celular ? 'celular' : 'computador' },
      page,
      humano,
      contexto,
    );
    const ator: Ator = { slug, nome, lab, celular, contexto, page, humano, medidor };
    this.atores.set(slug, ator);
    return ator;
  }

  /** Guarda a sessão do robô (só na sua máquina), para a próxima rodada não precisar logar. */
  async guardarSessao(ator: Ator) {
    if (!LOCAL_NA_MAQUINA) return;
    mkdirSync(SESSOES, { recursive: true });
    await ator.contexto.storageState({ path: resolve(SESSOES, `${ator.slug}.json`) });
  }

  /** Fecha o navegador de um robô (o vídeo da sessão é gravado aí); reabre se precisar. */
  async dispensar(slug: string) {
    const a = this.atores.get(slug);
    if (!a) return;
    this.darNota(a);
    await this.guardarSessao(a).catch(() => undefined);
    await a.contexto.close().catch(() => undefined);
    this.atores.delete(slug);
  }

  /** Fecha todos os navegadores (é aí que os vídeos são gravados). */
  async encerrar() {
    for (const a of this.atores.values()) {
      this.darNota(a);
      await this.guardarSessao(a).catch(() => undefined);
      await a.contexto.close().catch(() => undefined);
    }
    this.atores.clear();
  }

  /** O robô avalia a sessão (nota e comentário, das medições) e anota no diário. */
  private darNota(a: Ator) {
    const av = a.medidor.avaliar();
    if (!av) return;
    anotar({
      robo: a.nome,
      lab: a.lab.nome,
      acao: `deu nota ${av.nota}/5`,
      detalhe: av.comentario,
      ok: true,
    });
  }

  tem(slug: string) {
    return Boolean(this.cofre.atores[slug]);
  }

  /**
   * Cadastro pela tela, como uma pessoa: nome, nível, e-mail, senha sorteada, aceite dos termos.
   * Se a homologação pedir confirmação de e-mail, espera você clicar no link (até 30 min).
   */
  async cadastrar(ator: Ator, nivel: string, aPartirDe = '/cadastro') {
    const { page, humano } = ator;
    const senha = sortearSenha();
    if (!page.url().includes('/cadastro')) await page.goto(aPartirDe);
    await expect(page.getByLabel('Nome completo')).toBeVisible({ timeout: 30_000 });
    await humano.ler(1200);
    await humano.digitar(page.getByLabel('Nome completo'), ator.nome);
    await page.getByLabel('Seu nível atual').selectOption(nivel);
    await humano.digitar(page.getByLabel('Senha', { exact: true }), senha);
    await humano.digitar(page.getByLabel('Repita a senha'), senha);
    await humano.clicar(page.getByLabel(/Li e aceito os/));

    const confirmar = page.getByRole('heading', { name: 'Confirme seu e-mail' });
    const dentro = menuDaConta(page);
    const jaExiste = page.getByText(/Já existe uma conta com este e-mail/);
    // Se o cofre foi apagado, a conta de uma rodada antiga ainda existe (com outra senha):
    // o robô tenta outro endereço (…+robo-slug-2@…), como quem cria uma conta nova.
    for (let tentativa = 1; ; tentativa++) {
      const email = emailDoRobo(tentativa === 1 ? ator.slug : `${ator.slug}-${tentativa}`);
      await page.getByLabel('E-mail').fill('');
      await humano.digitar(page.getByLabel('E-mail'), email);
      await humano.clicar(page.getByRole('button', { name: 'Criar conta', exact: true }));
      // Guarda já: se algo der errado daqui em diante, a conta existe e a próxima rodada entra.
      this.cofre.atores[ator.slug] = { email, senha };
      guardarCofre(this.cofre);
      await expect(
        dentro
          .or(confirmar)
          .or(page.getByText(/Aguardando aprovação/))
          .or(jaExiste)
          .first(),
      ).toBeVisible({ timeout: 30_000 });
      if (!(await jaExiste.isVisible())) break;
      delete this.cofre.atores[ator.slug];
      guardarCofre(this.cofre);
      if (tentativa >= 5) throw new Error(`Os e-mails de ${ator.nome} já têm conta.`);
      anotar({
        robo: ator.nome,
        lab: ator.lab.nome,
        acao: 'e-mail já usado numa rodada antiga',
        detalhe: 'tentando outro endereço',
        ok: true,
      });
    }
    if (await confirmar.isVisible()) {
      anotar({
        robo: ator.nome,
        lab: ator.lab.nome,
        acao: 'aguardando a confirmação do e-mail',
        detalhe: 'abra o link que chegou na sua caixa',
        ok: true,
      });
      await this.esperarConfirmacao(ator);
    }
    anotar({ robo: ator.nome, lab: ator.lab.nome, acao: 'criou a conta', ok: true });
  }

  private async esperarConfirmacao(ator: Ator) {
    const limite = Date.now() + 30 * 60_000;
    while (Date.now() < limite) {
      await ator.page.waitForTimeout(30_000);
      try {
        await this.entrar(ator, { tentativaUnica: true });
        return;
      } catch {
        // ainda não confirmado
      }
    }
    throw new Error(`O e-mail de ${ator.nome} não foi confirmado em 30 minutos.`);
  }

  /** Garante a sessão: se já está dentro, segue; senão entra pela tela de login. */
  async entrar(ator: Ator, opcoes: { tentativaUnica?: boolean } = {}) {
    const { page, humano } = ator;
    const cred = this.cofre.atores[ator.slug];
    if (!cred) throw new Error(`Sem conta para ${ator.nome} no cofre (rode a montagem).`);
    if (cred.totp) guardarChaveTotp(cred.email, cred.totp);
    await page.goto('/');
    const menu = menuDaConta(page);
    const login = page.getByLabel('E-mail');
    await expect(menu.or(login).first()).toBeVisible({ timeout: 30_000 });
    if (!(await menu.isVisible())) {
      await humano.digitar(login, cred.email);
      await humano.digitar(page.getByLabel('Senha', { exact: true }), cred.senha);
      await humano.clicar(page.getByRole('button', { name: 'Entrar', exact: true }));
    }
    await this.passarPelasPortas(ator, opcoes.tentativaUnica ? 1 : 6);
    await this.guardarSessao(ator);
  }

  /** Termos, segunda etapa e o cadastro do autenticador para quem vai coordenar. */
  async passarPelasPortas(ator: Ator, voltas = 6) {
    const { page, humano } = ator;
    const cred = this.cofre.atores[ator.slug]!;
    const menu = menuDaConta(page);
    const verificacao = page.getByRole('heading', { name: 'Verificação em duas etapas' });
    const termos = page.getByLabel(/Li e aceito os Termos de uso/);
    const ativar = page.getByRole('button', {
      name: /^(Começar o cadastro|Ativar a verificação para continuar|Ativar a verificação em duas etapas)$/,
    });
    const nomeDoLab = page.getByLabel('Nome do laboratório');
    for (let v = 0; v < voltas; v++) {
      await expect(menu.or(verificacao).or(termos).or(ativar).or(nomeDoLab).first()).toBeVisible({
        timeout: 30_000,
      });
      // A página termina de montar depois do menu: as "portas" (autenticador, segunda etapa,
      // termos) aparecem junto com ele em /comecar, e vêm antes do "já estou dentro".
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await page.waitForTimeout(500);
      if (await ativar.isVisible()) {
        await ativarDuasEtapas(page, cred.email);
        cred.totp = chaveTotpDe(cred.email);
        guardarCofre(this.cofre);
        anotar({
          robo: ator.nome,
          lab: ator.lab.nome,
          acao: 'ativou a verificação em duas etapas',
          ok: true,
        });
      } else if (await verificacao.isVisible()) {
        await confirmarSegundaEtapa(page, cred.email);
      } else if (await termos.isVisible()) {
        await humano.ler(1500);
        await humano.clicar(termos);
        await humano.clicar(page.getByRole('button', { name: 'Aceitar e continuar' }));
      } else {
        return;
      }
      await page.waitForTimeout(600);
    }
    if (!(await menu.isVisible())) throw new Error(`${ator.nome} não chegou à área logada.`);
  }
}

/**
 * Roda uma ação do robô e anota no diário. Se falhar, anota a falha (com a mensagem) e segue
 * a rodada: um tropeço de um robô não para os outros.
 */
export async function fazer(ator: Ator, acao: string, corpo: () => Promise<string | void>) {
  await ator.medidor.iniciar(acao);
  try {
    const detalhe = await corpo();
    await ator.medidor.terminar(acao, true);
    anotar({ robo: ator.nome, lab: ator.lab.nome, acao, detalhe: detalhe || undefined, ok: true });
    return true;
  } catch (e) {
    // Primeira linha do erro e o elemento que faltou, sem as cores do terminal.
    // eslint-disable-next-line no-control-regex -- tira as cores (ANSI) que o Playwright põe na mensagem
    const texto = (e instanceof Error ? e.message : String(e)).replace(/\u001b\[[0-9;]*m/g, '');
    const linhas = texto.split('\n').map((l) => l.trim());
    const alvo = linhas.find((l) => /^Locator:|waiting for/.test(l));
    const msg = [linhas[0], alvo].filter(Boolean).join(' · ').slice(0, 300);
    await ator.medidor.terminar(acao, false, msg);
    anotar({ robo: ator.nome, lab: ator.lab.nome, acao, detalhe: msg, ok: false });
    if (LOCAL_NA_MAQUINA) {
      mkdirSync(resolve(PASTA, 'falhas'), { recursive: true });
      await ator.page
        .screenshot({ path: resolve(PASTA, 'falhas', `${Date.now()}-${ator.slug}.png`) })
        .catch(() => undefined);
    }
    return false;
  }
}
