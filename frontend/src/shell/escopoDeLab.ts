// Fase 2B (H2): laboratórios em que a pessoa participa, com o papel dela em cada um, e o escopo
// escolhido no topo da barra lateral ("Todos" ou um laboratório), lembrado no aparelho.
import { useSyncExternalStore } from 'react';
import type { Laboratory, MyMembership } from '../types/domain';

export interface LabDaPessoa {
  id: string;
  nome: string;
  /** "Coordenação", "Vice-coordenação", "Bolsista", "Colaborador", "Supervisor", "Pedido pendente". */
  papeis: string[];
}

const ROTULO_DO_VINCULO: Record<MyMembership['role'], string> = {
  RESEARCHER: 'Bolsista',
  COLLABORATOR: 'Colaborador',
  REVIEWER: 'Supervisor',
};
const ORDEM = ['Coordenação', 'Vice-coordenação', 'Bolsista', 'Colaborador', 'Supervisor'];

export function laboratoriosDaPessoa(
  userId: string,
  coordenados: readonly Laboratory[],
  vinculos: readonly MyMembership[],
): LabDaPessoa[] {
  const mapa = new Map<string, { nome: string; papeis: Set<string> }>();
  const garantir = (id: string, nome: string) => {
    let lab = mapa.get(id);
    if (!lab) {
      lab = { nome, papeis: new Set() };
      mapa.set(id, lab);
    }
    return lab;
  };
  for (const l of coordenados) {
    garantir(l.id, l.name).papeis.add(
      l.coordinator_id === userId ? 'Coordenação' : 'Vice-coordenação',
    );
  }
  for (const v of vinculos) {
    if (v.status === 'ACTIVE') garantir(v.lab_id, v.lab_name).papeis.add(ROTULO_DO_VINCULO[v.role]);
    else if (v.status === 'PENDING') garantir(v.lab_id, v.lab_name).papeis.add('Pedido pendente');
  }
  return [...mapa.entries()]
    .map(([id, l]) => ({
      id,
      nome: l.nome,
      papeis: [...l.papeis].sort(
        (a, b) => (ORDEM.indexOf(a) + 1 || 99) - (ORDEM.indexOf(b) + 1 || 99),
      ),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ------------------------------------------------------------ escopo escolhido

export const TODOS = 'todos';
const CHAVE = 'lab-manager:escopo-de-laboratorio';
const ouvintes = new Set<() => void>();

function ler(): string {
  try {
    return window.localStorage.getItem(CHAVE) ?? TODOS;
  } catch {
    return TODOS;
  }
}

export function escolherEscopo(valor: string) {
  try {
    window.localStorage.setItem(CHAVE, valor);
  } catch {
    // Sem armazenamento: vale só nesta aba até recarregar.
  }
  ouvintes.forEach((f) => f());
}

/**
 * Escopo atual: "todos" ou o id de um laboratório da pessoa. Um laboratório que ela não tem
 * mais (saiu, foi removida) volta para "todos".
 */
export function useEscopoDeLab(labs: readonly { id: string }[]): string {
  const salvo = useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    ler,
    () => TODOS,
  );
  return salvo !== TODOS && labs.some((l) => l.id === salvo) ? salvo : TODOS;
}
