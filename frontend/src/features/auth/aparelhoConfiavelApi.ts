// Fase 2B (H0.2): aparelho confiável. O segredo fica só neste navegador (lib/aparelhoConfiavel);
// o banco guarda o hash e decide, a cada login, se a sessão vale como verificada.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { guardarSegredoDoAparelho, segredoDoAparelho } from '../../lib/aparelhoConfiavel';
import { db, unwrap } from '../../lib/db';
import { useAuth } from './AuthContext';

export interface AparelhoConfiavel {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string;
  trusted_until: string;
  this_device: boolean;
}

/** 32 bytes aleatórios em base64url (43 caracteres). */
export function gerarSegredo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** "Chrome no Windows", "Safari no iPhone", "App instalado no Android"... para a lista. */
export function rotuloDoAparelho(ua: string, instalado = false): string {
  const sistema = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /CrOS/.test(ua)
              ? 'Chromebook'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Navegador';
  const quem = instalado ? 'App instalado' : navegador;
  return sistema ? `${quem} no ${sistema}` : quem;
}

function appInstalado(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

/**
 * Logo depois do código na tela de verificação: registra este aparelho por 30 dias. Reaproveita
 * o segredo que já estiver guardado (renova o prazo). Uma falha não atrapalha a entrada.
 */
export async function confiarNesteAparelho(usuario: string): Promise<boolean> {
  const segredo = segredoDoAparelho(usuario) ?? gerarSegredo();
  const { error } = await db().rpc('register_trusted_device', {
    p_secret: segredo,
    p_label: rotuloDoAparelho(navigator.userAgent, appInstalado()),
  });
  if (error) return false;
  guardarSegredoDoAparelho(usuario, segredo);
  return true;
}

export function useAparelhosConfiaveis() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['aparelhos-confiaveis', user?.id ?? ''],
    enabled: Boolean(user),
    queryFn: async () =>
      (unwrap(await db().rpc('list_my_trusted_devices')) as AparelhoConfiavel[] | null) ?? [],
  });
}

/** Remove um aparelho (id) ou todos (null). Remover o deste aparelho vale para o próximo login. */
export function useRemoverAparelho() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: async (id: string | null) => {
      if (id) unwrap(await db().rpc('remove_trusted_device', { p_id: id }));
      else unwrap(await db().rpc('remove_all_trusted_devices'));
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: ['aparelhos-confiaveis'] });
      void cliente.invalidateQueries({ queryKey: ['duas-etapas'] });
    },
  });
}
