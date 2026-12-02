/** Operações de lista que mantêm `position` sequencial (1, 2, 3…). */
type ComPosicao = { id: string; position: number };

export function renumerar<T extends ComPosicao>(itens: T[]): T[] {
  return itens.map((item, i) => (item.position === i + 1 ? item : { ...item, position: i + 1 }));
}

export function atualizarItem<T extends ComPosicao>(
  itens: T[],
  id: string,
  patch: Partial<T>,
): T[] {
  return itens.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

export function removerItem<T extends ComPosicao>(itens: T[], id: string): T[] {
  return renumerar(itens.filter((item) => item.id !== id));
}

export function moverItem<T extends ComPosicao>(itens: T[], id: string, delta: -1 | 1): T[] {
  const indice = itens.findIndex((item) => item.id === id);
  const destino = indice + delta;
  if (indice < 0 || destino < 0 || destino >= itens.length) return itens;
  const copia = [...itens];
  const [item] = copia.splice(indice, 1);
  if (item) copia.splice(destino, 0, item);
  return renumerar(copia);
}

export function proximaPosicao(itens: ComPosicao[]): number {
  return itens.length === 0 ? 1 : Math.max(...itens.map((i) => i.position)) + 1;
}
