// Edge Function agenda-ics (verify_jwt = false: a autenticação é o próprio token do link).
// Usa o service role SÓ para chamar as duas funções internas, que já aplicam as regras do app:
// _calendar_feed_resolve (hash → pessoa) e _agenda_items_for (a agenda dela, como no app).
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import type { ItemIcs } from '../_shared/ics.ts';
import { criarTratador } from './tratador.ts';

const url = Deno.env.get('SUPABASE_URL');
const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios.');

const banco = createClient(url, chave, { auth: { persistSession: false } });

Deno.serve(
  criarTratador({
    async resolver(hash) {
      const { data, error } = await banco.rpc('_calendar_feed_resolve', { p_hash: hash });
      if (error) throw error;
      return (data as { user_id: string; full_name: string } | null) ?? null;
    },
    async itens(userId, de, ate) {
      const { data, error } = await banco.rpc('_agenda_items_for', {
        p_user: userId,
        p_from: de,
        p_to: ate,
      });
      if (error) throw error;
      return (data as ItemIcs[] | null) ?? [];
    },
    agora: () => new Date(),
  }),
);
