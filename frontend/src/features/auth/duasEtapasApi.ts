// Verificação em duas etapas (Fase 2A, A4) com o MFA nativo do Supabase Auth (TOTP).
import { useQuery } from '@tanstack/react-query';
import { db, erroParaUsuario, unwrap } from '../../lib/db';
import { normalizarCodigoTotp, type SituacaoDuasEtapas } from '../../lib/duasEtapas';
import { useAuth } from './AuthContext';
import { traduzirErroAuth } from './authErrors';

const NOME_DO_FATOR = 'lab-manager';

/** Mensagens do MFA do Supabase Auth; o resto segue a tradução geral da entrada. */
export function traduzirErroDuasEtapas(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid totp') || m.includes('invalid code') || m.includes('expired'))
    return 'Código incorreto ou vencido. Confira o aplicativo e digite o código que aparece agora.';
  if (m.includes('aal2') || m.includes('assurance level'))
    return 'Confirme o código do aplicativo antes de fazer isso.';
  if (m.includes('mfa') && m.includes('disabled'))
    return 'A verificação em duas etapas não está ligada neste servidor. Avise a equipe responsável.';
  return traduzirErroAuth(message);
}

function falhaAuth(err: { message: string } | null | undefined): never {
  throw erroParaUsuario(traduzirErroDuasEtapas(err?.message ?? ''));
}

/** Situação de 2FA da pessoa logada (public.my_mfa_status). */
export function useSituacaoDuasEtapas() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['duas-etapas', user?.id ?? ''],
    enabled: Boolean(user),
    staleTime: 60_000,
    queryFn: async () => unwrap(await db().rpc('my_mfa_status')) as SituacaoDuasEtapas | null,
  });
}

/** Fator TOTP verificado da conta, se houver. */
export async function fatorVerificado(): Promise<{ id: string } | null> {
  const { data, error } = await db().auth.mfa.listFactors();
  if (error) falhaAuth(error);
  return data?.totp?.[0] ?? null;
}

/** Segunda etapa do login: confere o código do aplicativo e eleva a sessão para aal2. */
export async function confirmarCodigo(factorId: string, codigo: string): Promise<void> {
  const { error } = await db().auth.mfa.challengeAndVerify({
    factorId,
    code: normalizarCodigoTotp(codigo),
  });
  if (error) falhaAuth(error);
}

/**
 * Código de recuperação: vale uma vez e remove o fator da conta. A sessão é renovada para que a
 * lista de fatores (e o nível exigido) seja lida de novo.
 */
export async function usarCodigoRecuperacao(codigo: string): Promise<boolean> {
  const aceito = unwrap(
    await db().rpc('use_mfa_recovery_code', { p_code: codigo.trim() }),
  ) as boolean;
  if (aceito) await db().auth.refreshSession();
  return aceito;
}

export interface CadastroDoFator {
  factorId: string;
  /** Imagem SVG (data URL) com o QR code, gerada pelo Supabase Auth. */
  qrCode: string;
  segredo: string;
}

/** Começa o cadastro do aplicativo. Tentativas abandonadas (não verificadas) são descartadas. */
export async function iniciarCadastro(): Promise<CadastroDoFator> {
  const { data: lista, error: erroLista } = await db().auth.mfa.listFactors();
  if (erroLista) falhaAuth(erroLista);
  for (const f of lista?.all ?? []) {
    if (f.status !== 'verified') await db().auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await db().auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: NOME_DO_FATOR,
    issuer: 'lab-manager',
  });
  if (error || !data) falhaAuth(error);
  return { factorId: data.id, qrCode: data.totp.qr_code, segredo: data.totp.secret };
}

/** Gera 10 códigos de recuperação novos (exige aal2); os anteriores deixam de valer. */
export async function gerarCodigosRecuperacao(): Promise<string[]> {
  return unwrap(await db().rpc('generate_mfa_recovery_codes')) as string[];
}

/** Desliga a verificação: confere o código atual e remove o fator. */
export async function desativarComCodigo(factorId: string, codigo: string): Promise<void> {
  await confirmarCodigo(factorId, codigo);
  const { error } = await db().auth.mfa.unenroll({ factorId });
  if (error) falhaAuth(error);
  await db().auth.refreshSession();
}
