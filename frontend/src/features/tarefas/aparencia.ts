import type { CorRotulo } from '../../lib/tarefas';

// Rótulos: só tokens do tema (fundo tint + texto, pares conferidos pelo contraste T-UI-01).
// A cor nunca vem sozinha: o rótulo sempre mostra o nome.
export const CLASSE_ROTULO: Record<CorRotulo, string> = {
  PETROLEO: 'bg-petroleo-tint text-tinta',
  AZUL: 'bg-aguardando-tint text-aguardando-texto',
  AMARELO: 'bg-ajuste-tint text-ajuste-texto',
  VERMELHO: 'bg-atrasado-tint text-atrasado-texto',
  MAGENTA: 'bg-desvio-tint text-desvio-texto',
  CINZA: 'bg-gelo-3 text-tinta-suave',
};
