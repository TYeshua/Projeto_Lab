// Fase 2B (H7): aparência guardada no perfil (paleta e tema) e paleta do laboratório.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { db, erroParaUsuario, unwrap } from '../../lib/db';
import { modoDemonstracao } from '../../lib/supabase';
import type { EscolhaDePaleta } from '../../lib/paletas';
import type { PreferenciaTema } from '../../lib/tema';
import { useAuth } from '../auth/AuthContext';

export interface MinhaAparencia {
  palette: EscolhaDePaleta | null;
  theme: PreferenciaTema | null;
}

export interface PaletaDeLab {
  id: string;
  name: string;
  palette: EscolhaDePaleta | null;
}

const chaves = {
  minha: (u: string) => ['aparencia', u] as const,
  labs: (u: string) => ['aparencia-labs', u] as const,
};

export function useMinhaAparencia() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: chaves.minha(uid),
    enabled: Boolean(uid),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const linha = unwrap(
        await db().from('profiles').select('palette,theme').eq('id', uid).maybeSingle(),
      ) as Partial<MinhaAparencia> | null;
      return { palette: linha?.palette ?? null, theme: linha?.theme ?? null } as MinhaAparencia;
    },
  });
}

/** Paletas dos laboratórios que a pessoa vê (a RLS de laboratories decide). */
export function usePaletasDosLabs() {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  return useQuery({
    queryKey: chaves.labs(uid),
    enabled: Boolean(uid),
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (
        (unwrap(await db().from('laboratories').select('id,name,palette').order('name')) as
          PaletaDeLab[] | null) ?? []
      ).map((l) => ({ ...l, palette: l.palette ?? null })),
  });
}

export function useSalvarAparencia() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (a: MinhaAparencia) => {
      if (modoDemonstracao) return;
      unwrap(await db().rpc('set_my_appearance', { p_palette: a.palette, p_theme: a.theme }));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: chaves.minha(user?.id ?? '') }),
  });
}

export function useSalvarPaletaDoLab(labId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (palette: EscolhaDePaleta | null) => {
      unwrap(await db().rpc('set_lab_palette', { p_lab: labId, p_palette: palette }));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['aparencia-labs'] }),
  });
}

/** Baixa uma imagem do Storage (sem canvas "sujo" por outra origem) para sugerir a paleta. */
export async function baixarImagem(bucket: string, caminho: string): Promise<Blob> {
  const { data, error } = await db().storage.from(bucket).download(caminho);
  if (error || !data) throw erroParaUsuario('Não foi possível ler a imagem.');
  return data;
}

// ------------------------------------------------------------ pré-visualização ao vivo

/** Enquanto alguém escolhe, a paleta em pré-visualização vale no app inteiro. */
let previa: EscolhaDePaleta | null | undefined;
const ouvintes = new Set<() => void>();

export function definirPrevia(p: EscolhaDePaleta | null | undefined) {
  previa = p;
  ouvintes.forEach((f) => f());
}

export function usePrevia(): EscolhaDePaleta | null | undefined {
  return useSyncExternalStore(
    (cb) => {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    () => previa,
    () => undefined,
  );
}
