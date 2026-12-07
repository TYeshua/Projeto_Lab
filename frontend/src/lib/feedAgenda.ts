// Fase 2A (IA-1): endereços da assinatura da agenda (feed ICS da Edge Function agenda-ics).
import { supabaseConfig } from './supabase';

/** Endereço do feed com o token (o token só existe na resposta de rotate_my_calendar_feed). */
export function enderecoDoFeed(token: string, base = supabaseConfig.url ?? ''): string {
  return `${base.replace(/\/$/, '')}/functions/v1/agenda-ics/${token}.ics`;
}

/** Links prontos para assinar no Google Agenda (webcal) e no Outlook (https). */
export function linksDeAssinatura(endereco: string) {
  const webcal = endereco.replace(/^https?:\/\//, 'webcal://');
  return {
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(endereco)}`,
  };
}
