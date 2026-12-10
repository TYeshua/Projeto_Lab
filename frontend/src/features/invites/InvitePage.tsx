import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router-dom';
import { Aviso, Carregando, ErrorState, LinkButton, Pagina } from '../../components';
import { db, erroDoBanco } from '../../lib/db';
import { useAuth } from '../auth/AuthContext';
import { useIdentidadeDoConvite } from '../lab/identidade/identidadeApi';
import { BannerDoLab } from '../lab/identidade/MarcaDoLab';
import { clearPendingInvite, savePendingInvite } from './pendingInvite';

interface AcceptResult {
  project_title: string;
  lab_name: string;
  status: 'PENDING' | 'ACTIVE';
  /** Fase 2B (H1.1): convite pessoal ligado a um plano criado pela coordenação. */
  plan_id?: string | null;
}

type Estado =
  { kind: 'aceitando' } | { kind: 'ok'; result: AcceptResult } | { kind: 'erro'; erro: unknown };

export function InvitePage() {
  const { codigo = '' } = useParams();
  const { loading, user, explicitSignOut } = useAuth();
  const qc = useQueryClient();
  const [estado, setEstado] = useState<Estado>({ kind: 'aceitando' });
  const chamado = useRef(false);
  // Fase 2B (H6): depois do pedido, o banner e o logo do laboratório do convite.
  const identidade = useIdentidadeDoConvite(codigo, estado.kind === 'ok');

  useEffect(() => {
    if (!loading && !user && !explicitSignOut && !chamado.current) savePendingInvite(codigo);
  }, [loading, user, explicitSignOut, codigo]);

  useEffect(() => {
    if (loading || !user || chamado.current) return;
    chamado.current = true;
    void (async () => {
      try {
        const { data, error } = await db().rpc('accept_invite', { p_code: codigo });
        clearPendingInvite();
        if (error) {
          setEstado({ kind: 'erro', erro: erroDoBanco(error) });
          return;
        }
        void qc.invalidateQueries({ queryKey: ['memberships'] });
        setEstado({ kind: 'ok', result: data as AcceptResult });
      } catch (e) {
        setEstado({ kind: 'erro', erro: e });
      }
    })();
  }, [loading, user, codigo, qc]);

  if (loading) {
    return (
      <div className="px-pagina py-8">
        <Carregando rotulo="Verificando sua sessão…" />
      </div>
    );
  }

  if (!user) {
    // Quem acabou de clicar em Sair vai para a entrada, não para o cadastro do convite.
    if (explicitSignOut || estado.kind !== 'aceitando') {
      return <Navigate to="/entrar" replace />;
    }
    return <Navigate to="/cadastro" replace state={{ from: `/convite/${codigo}` }} />;
  }

  return (
    <Pagina
      titulo="Convite"
      largura="estreita"
      contexto={
        <>
          Código <span className="dado text-sobre-petroleo">{codigo}</span>
        </>
      }
    >
      {estado.kind === 'ok' && identidade.data ? <BannerDoLab lab={identidade.data} /> : null}
      <div aria-live="polite">
        {estado.kind === 'aceitando' ? (
          <Carregando rotulo="Enviando seu pedido…" forma="painel" />
        ) : null}
        {estado.kind === 'ok' ? (
          estado.result.plan_id ? (
            <div className="flex flex-col gap-4">
              <Aviso tom="sucesso">
                Você entrou em <strong>{estado.result.project_title}</strong> (
                {estado.result.lab_name}) e já é responsável pelo plano que a coordenação preparou.
              </Aviso>
              <div>
                <LinkButton variante="vez" to={`/planos/${estado.result.plan_id}`}>
                  Ver o meu plano
                </LinkButton>
              </div>
            </div>
          ) : estado.result.status === 'ACTIVE' ? (
            <Aviso tom="sucesso">
              Você já faz parte de <strong>{estado.result.project_title}</strong> (
              {estado.result.lab_name}).
            </Aviso>
          ) : (
            <Aviso tom="sucesso">
              Pedido enviado para <strong>{estado.result.project_title}</strong> (
              {estado.result.lab_name}). Aguardando aprovação do coordenador.
            </Aviso>
          )
        ) : null}
        {estado.kind === 'erro' ? (
          <ErrorState
            titulo="Não foi possível usar este convite."
            erro={estado.erro}
            orientacao="Confira o código com quem enviou o convite ou peça um novo."
            acao={
              <LinkButton variante="discreto" to="/comecar">
                Tentar outro código
              </LinkButton>
            }
          />
        ) : null}
      </div>
      {estado.kind === 'ok' ? (
        <div className="mt-6">
          <LinkButton to="/">Ir para o início</LinkButton>
        </div>
      ) : null}
    </Pagina>
  );
}
