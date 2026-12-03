import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Alert, Card, LinkButton, Loading } from '../../components/ui';
import { db, traduzirErro } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { clearPendingInvite, savePendingInvite } from './pendingInvite';

interface AcceptResult {
  project_title: string;
  lab_name: string;
  status: 'PENDING' | 'ACTIVE';
}

type Estado =
  { kind: 'aceitando' } | { kind: 'ok'; result: AcceptResult } | { kind: 'erro'; message: string };

export function InvitePage() {
  const { codigo = '' } = useParams();
  const { loading, user } = useAuth();
  const qc = useQueryClient();
  const [estado, setEstado] = useState<Estado>({ kind: 'aceitando' });
  const chamado = useRef(false);

  useEffect(() => {
    if (!loading && !user && !chamado.current) savePendingInvite(codigo);
  }, [loading, user, codigo]);

  useEffect(() => {
    if (loading || !user || chamado.current) return;
    chamado.current = true;
    void (async () => {
      try {
        const { data, error } = await db().rpc('accept_invite', { p_code: codigo });
        clearPendingInvite();
        if (error) {
          setEstado({ kind: 'erro', message: traduzirErro(error) });
          return;
        }
        void qc.invalidateQueries({ queryKey: ['memberships'] });
        setEstado({ kind: 'ok', result: data as AcceptResult });
      } catch (e) {
        setEstado({ kind: 'erro', message: e instanceof Error ? e.message : String(e) });
      }
    })();
  }, [loading, user, codigo, qc]);

  if (loading) return <Loading label="Verificando sua sessão…" />;

  if (!user) {
    if (estado.kind !== 'aceitando') {
      return <Navigate to="/entrar" replace />;
    }
    return <Navigate to="/cadastro" replace state={{ from: `/convite/${codigo}` }} />;
  }

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <Card>
        <h1 className="text-titulo-secao font-bold">Convite</h1>
        <div className="mt-4" aria-live="polite">
          {estado.kind === 'aceitando' ? <Loading label="Enviando seu pedido…" /> : null}
          {estado.kind === 'ok' ? (
            estado.result.status === 'ACTIVE' ? (
              <Alert tone="success">
                Você já faz parte de <strong>{estado.result.project_title}</strong> (
                {estado.result.lab_name}).
              </Alert>
            ) : (
              <Alert tone="success">
                Pedido enviado para <strong>{estado.result.project_title}</strong> (
                {estado.result.lab_name}). Aguardando aprovação do coordenador.
              </Alert>
            )
          ) : null}
          {estado.kind === 'erro' ? <Alert tone="error">{estado.message}</Alert> : null}
        </div>
        {estado.kind !== 'aceitando' ? (
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton to="/">Ir para o início</LinkButton>
            {estado.kind === 'erro' ? (
              <Link
                to="/comecar"
                className="self-center text-texto-pequeno font-semibold text-petroleo-link"
              >
                Tentar outro código
              </Link>
            ) : null}
          </div>
        ) : null}
      </Card>
    </main>
  );
}
