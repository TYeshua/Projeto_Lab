// Modo teste (T3): leitura do laboratório de teste (my_sandbox) e as chamadas à função modo-teste.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { db, erroParaUsuario, unwrap } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { esquecerModoTeste, type PedirSessao, type SessaoGuardada } from './sessoesDeTeste';

export interface MeuTeste {
  id: string;
  status: 'CRIANDO' | 'ATIVO' | 'APAGANDO';
  eu_sou: 'dona' | 'coordenacao' | 'bolsista';
  lab_id: string | null;
  lab_nome: string | null;
  coordenacao: { id: string | null; nome: string | null };
  bolsista: { id: string | null; nome: string | null };
  dona_id: string;
  criado_em: string;
  apaga_em: string;
  prazo_maximo: string;
  retencao_dias: 3 | 7 | 15 | 30;
}

export const PRAZOS = [3, 7, 15, 30] as const;

/** Confirmação de "Sair do modo teste" (na barra do topo e em Meu perfil). */
export const SAIR_DO_MODO_TESTE = {
  titulo: 'Sair do modo teste?',
  texto:
    'Ao sair, o laboratório de teste, as duas contas de teste e tudo o que foi feito nelas são apagados agora. Depois, você pode ligar o Modo teste de novo normalmente, em Meu perfil → Modo teste: ele começa do zero.',
  rotulo: 'Sair e apagar os dados de teste',
  aviso: 'Modo teste desligado. Para usar de novo, ligue em Meu perfil → Modo teste.',
} as const;

const chave = (u: string) => ['modo-teste', u] as const;

export function useMeuTeste() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chave(user?.id ?? ''),
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => (unwrap(await db().rpc('my_sandbox')) as MeuTeste | null) ?? null,
  });
}

/** Mensagem que a função devolveu (já escrita para quem usa o app), ou o texto padrão. */
async function erroDaFuncao(error: unknown, padrao: string): Promise<Error> {
  const contexto = (error as { context?: Response } | null)?.context;
  if (contexto && typeof contexto.json === 'function') {
    const corpo = (await contexto.json().catch(() => null)) as { erro?: string } | null;
    if (corpo?.erro) return erroParaUsuario(corpo.erro);
  }
  return erroParaUsuario(padrao);
}

async function chamar<T>(rota: string, corpo: Record<string, unknown>, padrao: string): Promise<T> {
  const { data, error } = await db().functions.invoke<T>(`modo-teste/${rota}`, {
    method: 'POST',
    body: corpo,
  });
  if (error || !data) throw await erroDaFuncao(error, padrao);
  return data;
}

/** Fuso deste navegador, para o laboratório de teste ter as datas do dia certo. */
export function fusoDoNavegador(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Belem';
  } catch {
    return 'America/Belem';
  }
}

export const pedirSessaoDaPersona: PedirSessao = async (persona, senha) => {
  const r = await chamar<{ sessao: SessaoGuardada }>(
    'entrar',
    { persona, senha },
    'Não foi possível entrar na conta de teste.',
  );
  return r.sessao;
};

function useAtualizar() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ['modo-teste'] });
}

export function useLigarModoTeste() {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: ({ senha, dias }: { senha: string; dias: number }) =>
      chamar(
        'criar',
        { senha, dias, fuso: fusoDoNavegador() },
        'Não foi possível ligar o Modo teste.',
      ),
    onSuccess: () => {
      esquecerModoTeste({ manterReal: true });
      atualizar();
    },
  });
}

export function useApagarModoTeste() {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: () => chamar('apagar', {}, 'Não foi possível apagar agora.'),
    onSuccess: () => {
      esquecerModoTeste({ manterReal: true });
      atualizar();
    },
  });
}

export function useRecriarModoTeste() {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: ({ senha, dias }: { senha: string; dias: number }) =>
      chamar('recriar', { senha, dias, fuso: fusoDoNavegador() }, 'Não foi possível recriar.'),
    onSuccess: () => {
      esquecerModoTeste({ manterReal: true });
      atualizar();
    },
  });
}

export function useMudarPrazo() {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: async (dias: number) => {
      unwrap(await db().rpc('set_sandbox_retention', { p_days: dias }));
    },
    onSuccess: atualizar,
  });
}

export function useManterMais7Dias() {
  const atualizar = useAtualizar();
  return useMutation({
    mutationFn: async () => {
      unwrap(await db().rpc('extend_sandbox'));
    },
    onSuccess: atualizar,
  });
}
