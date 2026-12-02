import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvInput {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

export interface SupabaseConnectionConfig {
  configured: boolean;
  url: string | null;
  anonKey: string | null;
  missingVars: string[];
}

/**
 * Avalia as variáveis de ambiente do Supabase sem quebrar a aplicação quando ausentes.
 */
export function resolveSupabaseConfig(env: SupabaseEnvInput): SupabaseConnectionConfig {
  const rawUrl = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const rawKey =
    typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';

  const missingVars: string[] = [];
  if (!rawUrl) {
    missingVars.push('VITE_SUPABASE_URL');
  }
  if (!rawKey) {
    missingVars.push('VITE_SUPABASE_ANON_KEY');
  }

  if (missingVars.length > 0) {
    return {
      configured: false,
      url: null,
      anonKey: null,
      missingVars,
    };
  }

  return {
    configured: true,
    url: rawUrl,
    anonKey: rawKey,
    missingVars: [],
  };
}

export const supabaseConfig: SupabaseConnectionConfig = resolveSupabaseConfig({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
});

export const supabase: SupabaseClient | null =
  supabaseConfig.configured && supabaseConfig.url && supabaseConfig.anonKey
    ? createClient(supabaseConfig.url, supabaseConfig.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;
