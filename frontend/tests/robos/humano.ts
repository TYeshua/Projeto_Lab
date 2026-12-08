// Robôs de QA: o jeito humano de usar a tela. Pausas de leitura, mouse que anda até o alvo,
// digitação com ritmo (e um erro de digitação corrigido de vez em quando), rolagem aos poucos
// e toque no celular. Tudo sorteado por uma semente (ROBO_SEMENTE), para uma execução que
// falhou poder ser repetida igual.
import type { Locator, Page } from '@playwright/test';

/** Gerador pseudoaleatório pequeno (mulberry32): mesma semente, mesmo sorteio. */
export function criarAcaso(semente: number) {
  let t = semente >>> 0;
  const proximo = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  return {
    numero: proximo,
    entre: (min: number, max: number) => min + proximo() * (max - min),
    inteiro: (min: number, max: number) => Math.floor(min + proximo() * (max - min + 1)),
    chance: (p: number) => proximo() < p,
    um: <T>(lista: readonly T[]): T => lista[Math.floor(proximo() * lista.length)]!,
  };
}

export type Acaso = ReturnType<typeof criarAcaso>;

export function sementeDaExecucao(): number {
  const s = Number(process.env.ROBO_SEMENTE);
  return Number.isFinite(s) && s > 0 ? s : Date.now() % 1_000_000;
}

// Vizinhos no teclado ABNT2, para o erro de digitação parecer de gente.
const VIZINHOS: Record<string, string> = {
  a: 'sq',
  e: 'wr',
  i: 'uo',
  o: 'ip',
  r: 'et',
  s: 'ad',
  t: 'ry',
  n: 'bm',
  m: 'n',
  l: 'k',
  c: 'xv',
  d: 'sf',
  u: 'yi',
};

/**
 * Ritmo (ROBO_RITMO): 1 é velocidade de gente; 0,3 acelera o ensaio no CI. Multiplica as
 * pausas e o intervalo entre as teclas.
 */
const RITMO = Math.max(0.05, Number(process.env.ROBO_RITMO ?? 1) || 1);

/** O que o robô fez e sentiu, para a avaliação do app (zerado a cada tarefa). */
export interface Sinais {
  cliques: number;
  teclas: number;
  /** O alvo estava fora da tela: precisou rolar para achar. */
  rolouParaAchar: number;
  /** Tempo que o próprio robô gastou (lendo, pensando, digitando): não é espera do app. */
  tempoDoRoboMs: number;
  /** Atritos: caminho alternativo, item escondido, etc. */
  atritos: string[];
}

const sinaisZerados = (): Sinais => ({
  cliques: 0,
  teclas: 0,
  rolouParaAchar: 0,
  tempoDoRoboMs: 0,
  atritos: [],
});

export class Humano {
  private x = 40;
  private y = 40;
  sinais: Sinais = sinaisZerados();

  /** Devolve os sinais acumulados e começa de novo (no início e no fim de cada tarefa). */
  colherSinais(): Sinais {
    const s = this.sinais;
    this.sinais = sinaisZerados();
    return s;
  }

  /** Anota um atrito (ex.: "não achou Tarefas na navegação"). */
  atrito(motivo: string) {
    this.sinais.atritos.push(motivo);
  }

  private async esperarProprio(ms: number) {
    this.sinais.tempoDoRoboMs += ms;
    await this.page.waitForTimeout(ms);
  }

  constructor(
    readonly page: Page,
    readonly acaso: Acaso,
    /** Aparelho de toque (projeto "celular"): toca em vez de mover o mouse e clicar. */
    readonly toque = false,
  ) {}

  /** Pausa de quem lê ou pensa. */
  async pausa(min = 250, max = 900) {
    await this.esperarProprio(this.acaso.entre(min, max) * RITMO);
  }

  /** Lê a tela: tempo proporcional ao texto visível (com teto). */
  async ler(maximoMs = 2500) {
    const palavras = await this.page
      .locator('main')
      .first()
      .innerText()
      .then((t) => t.split(/\s+/).length)
      .catch(() => 50);
    await this.esperarProprio(Math.min(maximoMs, 200 + palavras * this.acaso.entre(4, 9)) * RITMO);
  }

  /** Leva o mouse até o meio (com um desvio) do alvo, em vários passos. */
  async moverAte(alvo: Locator) {
    await alvo.scrollIntoViewIfNeeded();
    const caixa = await alvo.boundingBox();
    if (!caixa) return;
    const x = caixa.x + caixa.width * this.acaso.entre(0.3, 0.7);
    const y = caixa.y + caixa.height * this.acaso.entre(0.35, 0.65);
    await this.page.mouse.move(x, y, { steps: this.acaso.inteiro(8, 22) });
    this.x = x;
    this.y = y;
  }

  /** Clica como gente: mouse até o alvo, hesitação curta, clique (ou toque no celular). */
  async clicar(alvo: Locator) {
    await alvo.waitFor({ state: 'visible' });
    this.sinais.cliques++;
    const fora = await alvo
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom < 0 || r.top > window.innerHeight;
      })
      .catch(() => false);
    if (fora) this.sinais.rolouParaAchar++;
    if (this.toque) {
      await alvo.scrollIntoViewIfNeeded();
      await this.pausa(120, 400);
      await alvo.tap();
    } else {
      await this.moverAte(alvo);
      await this.pausa(80, 300);
      const atraso = this.acaso.inteiro(40, 130) * RITMO;
      this.sinais.tempoDoRoboMs += atraso;
      await alvo.click({ delay: atraso });
    }
    await this.pausa(200, 600);
  }

  /** Digita com ritmo e, às vezes, erra uma letra e apaga. */
  async digitar(campo: Locator, texto: string) {
    await this.clicar(campo);
    for (const letra of texto) {
      const vizinhos = VIZINHOS[letra.toLowerCase()];
      if (vizinhos && this.acaso.chance(0.04)) {
        const atrasoErro = this.acaso.inteiro(40, 140) * RITMO;
        this.sinais.tempoDoRoboMs += atrasoErro;
        await this.page.keyboard.type(this.acaso.um([...vizinhos]), { delay: atrasoErro });
        await this.pausa(150, 450);
        await this.page.keyboard.press('Backspace');
        this.sinais.teclas += 2;
      }
      const atraso = this.acaso.inteiro(35, 160) * RITMO;
      this.sinais.tempoDoRoboMs += atraso;
      this.sinais.teclas++;
      await this.page.keyboard.type(letra, { delay: atraso });
    }
    await this.pausa();
  }

  /** Rola a página aos poucos, como a roda do mouse ou o dedo. */
  async rolar(quanto = this.acaso.inteiro(2, 6)) {
    for (let i = 0; i < quanto; i++) {
      await this.page.mouse.move(this.x, this.y);
      await this.page.mouse.wheel(0, this.acaso.inteiro(120, 420));
      await this.pausa(150, 500);
    }
  }

  /**
   * Cola um texto longo (como quem escreveu antes em outro lugar): clica no campo, pensa um
   * pouco e preenche de uma vez. Para texto curto, use digitar().
   */
  async colar(campo: Locator, texto: string) {
    await this.clicar(campo);
    await this.pausa(300, 1200);
    await campo.fill(texto);
    await this.pausa();
  }

  /** Volta ao topo, como quem desiste de procurar. */
  async voltarAoTopo() {
    await this.page.evaluate(() => window.scrollTo({ top: 0 }));
    await this.pausa(100, 300);
  }
}
