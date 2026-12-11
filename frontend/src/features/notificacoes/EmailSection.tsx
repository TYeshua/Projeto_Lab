// Fase 2B (H5): Meu perfil → Notificações por e-mail. Para cada tipo de aviso: na hora, resumo
// diário (um e-mail às 7h no fuso do laboratório) ou só no app.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorState, Section, SelectField, useToast } from '../../components';
import { db, mensagemParaUsuario, unwrap } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { ROTULO_TIPO, type TipoNotificacao } from './notificacoesApi';
import { Ajuda } from '../ajuda/Ajuda';

export type ModoEmail = 'NA_HORA' | 'RESUMO_DIARIO' | 'SO_NO_APP';

export const ROTULO_MODO: Record<ModoEmail, string> = {
  NA_HORA: 'Na hora',
  RESUMO_DIARIO: 'Resumo diário',
  SO_NO_APP: 'Só no app',
};

interface Preferencia {
  kind: string;
  mode: ModoEmail;
  padrao: ModoEmail;
}

export function usePreferenciasDeEmail() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['preferencias-email', user?.id ?? ''],
    enabled: Boolean(user),
    queryFn: async () =>
      (unwrap(await db().rpc('my_email_preferences')) as Preferencia[] | null) ?? [],
  });
}

export function EmailSection() {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const prefs = usePreferenciasDeEmail();
  const salvar = useMutation({
    mutationFn: async (p: { kind: string; mode: ModoEmail }) =>
      unwrap(
        await db().from('email_preferences').upsert({
          user_id: user?.id,
          kind: p.kind,
          mode: p.mode,
          updated_at: new Date().toISOString(),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['preferencias-email'] });
      toast.mostrar('Preferência salva.');
    },
    onError: (e) => toast.mostrar(mensagemParaUsuario(e, 'Não foi possível salvar.')),
  });

  // Só os tipos que o app conhece (os do banco podem vir antes da tela, numa migração nova).
  const lista = (prefs.data ?? []).filter((p) => p.kind in ROTULO_TIPO);
  return (
    <Section
      id="notificacoes-email"
      titulo="Notificações por e-mail"
      ajuda={<Ajuda chave="perfil-notificacoes" nome="Notificações por e-mail" />}
      descricao="Além do aviso no app. O resumo diário chega às 7h, no fuso do laboratório, com tudo o que ficou para ele. E-mails nunca levam valor de bolsa nem texto de relatório."
    >
      {prefs.error ? (
        <ErrorState
          compacto
          titulo="Não foi possível carregar as preferências."
          erro={prefs.error}
          onRetry={() => void prefs.refetch()}
        />
      ) : (
        <ul className="divide-y divide-linha rounded-painel border border-linha">
          {lista.map((p) => (
            <li
              key={p.kind}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
            >
              <span className="min-w-0 flex-1 text-texto-pequeno text-tinta">
                {ROTULO_TIPO[p.kind as TipoNotificacao]}
              </span>
              <div className="w-44">
                <SelectField
                  id={`email-${p.kind}`}
                  label={`E-mail: ${ROTULO_TIPO[p.kind as TipoNotificacao]}`}
                  rotuloOculto
                  value={p.mode}
                  onChange={(e) =>
                    salvar.mutate({ kind: p.kind, mode: e.target.value as ModoEmail })
                  }
                >
                  {(Object.keys(ROTULO_MODO) as ModoEmail[]).map((m) => (
                    <option key={m} value={m}>
                      {ROTULO_MODO[m]}
                      {m === p.padrao ? ' (padrão)' : ''}
                    </option>
                  ))}
                </SelectField>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
