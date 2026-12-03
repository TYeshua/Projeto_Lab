import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Loading } from '../../components/ui';
import { db, unwrap } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { useMyProfile } from '../profile/profileApi';
import { CURRENT_TERMS_VERSION } from './termsConfig';

/**
 * B4: bloqueia o acesso às telas protegidas enquanto o usuário não tiver aceito
 * a versão vigente dos termos de uso e privacidade. "Sair" continua disponível.
 */
export function RequireTermsAcceptance({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const perfil = useMyProfile();
  const [concordou, setConcordou] = useState(false);

  const aceitar = useMutation({
    mutationFn: async () => {
      unwrap(await db().rpc('accept_terms', { p_version: CURRENT_TERMS_VERSION }));
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
    },
  });

  if (!user) return <>{children}</>;
  if (perfil.isLoading) return <Loading label="Verificando seus termos…" />;
  if (perfil.data && perfil.data.terms_version === CURRENT_TERMS_VERSION) {
    return <>{children}</>;
  }
  if (!perfil.data) return <>{children}</>;

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl items-center px-4 py-10 sm:px-6">
      <Card>
        <h1 className="text-titulo-secao font-bold text-tinta">
          Aceite os Termos de uso e a Privacidade
        </h1>
        <p className="mt-2 text-texto-pequeno text-tinta-suave">
          Para continuar usando o lab-manager, leia e aceite a versão atual ({CURRENT_TERMS_VERSION}
          ) dos nossos documentos.
        </p>

        <ul className="mt-4 flex flex-col gap-2 text-texto-pequeno">
          <li>
            <Link
              to="/termos"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-petroleo-link underline"
            >
              Ler Termos de uso (abre em nova aba)
            </Link>
          </li>
          <li>
            <Link
              to="/privacidade"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-petroleo-link underline"
            >
              Ler Política de privacidade (abre em nova aba)
            </Link>
          </li>
        </ul>

        <form
          className="mt-5 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!concordou) return;
            aceitar.mutate();
          }}
        >
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-texto-pequeno text-tinta">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={concordou}
              onChange={(e) => setConcordou(e.target.checked)}
            />
            <span>
              Li e aceito os Termos de uso e a Política de privacidade ({CURRENT_TERMS_VERSION}).
            </span>
          </label>

          {aceitar.error ? <Alert tone="error">{aceitar.error.message}</Alert> : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-controle border border-linha bg-gelo-superficie px-4 text-texto-pequeno font-semibold text-tinta hover:bg-gelo"
              onClick={() => {
                void signOut().then(() => navigate('/entrar', { replace: true }));
              }}
            >
              Encerrar sessão
            </button>
            <Button type="submit" disabled={!concordou || aceitar.isPending}>
              {aceitar.isPending ? 'Registrando…' : 'Aceitar e continuar'}
            </Button>
          </div>
        </form>
      </Card>
    </main>
  );
}
