// Regenera testdata/referencia.ics a partir de ITENS_REFERENCIA (rode só quando o formato mudar
// de propósito, e confira o arquivo à mão: dobras, acentos e escapes).
// Uso: deno run --allow-write supabase/functions/_shared/testdata/gerar_referencia.ts
import { montarCalendario } from '../ics.ts';
import { AGORA_REFERENCIA, ITENS_REFERENCIA } from './itens.ts';

const ics = montarCalendario(ITENS_REFERENCIA, AGORA_REFERENCIA, 'lab-manager — Ana Souza');
await Deno.writeTextFile(new URL('./referencia.ics', import.meta.url), ics.replace(/\r\n/g, '\n'));
