// Fase 2A (IA-4): Meu perfil → Conexões → Agenda Google. Conectar é opcional e revogável; o
// lab-manager só cria e cancela, na agenda da pessoa, as reuniões que ela marcar aqui.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Aviso,
  Button,
  Confirmacao,
  StatusTag,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { mensagemParaUsuario } from '../../lib/db';
import { formatarDataHora } from '../../lib/formatos';
import { useConectarGoogle, useDesconectarGoogle, useMinhasConexoes } from './conexoesApi';
import { useMeuTeste } from '../modoTeste/modoTesteApi';

const CONSENTIMENTO =
  'O lab-manager vai criar e cancelar, na sua agenda Google, apenas as reuniões que você marcar aqui, com o link do Google Meet quando você escolher. Não lemos seus outros eventos.';

const RETORNO: Record<string, string> = {
  ok: 'Agenda Google conectada.',
  recusado: 'A agenda não foi conectada: o acesso à agenda não foi permitido no Google.',
  erro: 'Não foi possível conectar a agenda Google. Tente de novo.',
};

export function AgendaGoogle() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const conexoes = useMinhasConexoes();
  const conectar = useConectarGoogle();
  const meuTeste = useMeuTeste();
  const desconectar = useDesconectarGoogle();
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);
  const google = (conexoes.data ?? []).find((c) => c.provider === 'GOOGLE');

  // Volta do Google: /perfil?conexao=ok|recusado|erro
  const retorno = params.get('conexao');
  useEffect(() => {
    if (!retorno) return;
    toast.mostrar(RETORNO[retorno] ?? RETORNO.erro!);
    const resto = new URLSearchParams(params);
    resto.delete('conexao');
    setParams(resto, { replace: true });
  }, [retorno, params, setParams, toast]);

  // Modo teste: numa conta de teste, os eventos vão para a agenda Google de quem testa.
  const contaDeTeste = (meuTeste.data?.eu_sou ?? 'dona') !== 'dona';
  const pedirConexao = () =>
    setConfirmacao({
      titulo: 'Conectar a agenda Google?',
      texto: contaDeTeste ? (
        <>
          <p className="mb-2 font-semibold">
            Esta é uma conta do Modo teste: os eventos serão criados na sua agenda Google e
            cancelados quando o laboratório de teste for apagado.
          </p>
          {CONSENTIMENTO}
        </>
      ) : (
        CONSENTIMENTO
      ),
      rotulo: 'Continuar no Google',
      acao: () => conectar.mutateAsync(),
    });

  return (
    <div className="rounded-painel border border-linha bg-gelo-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-texto font-semibold text-tinta">Agenda Google</h3>
        {google?.status === 'ATIVA' ? (
          <StatusTag situacao="validado" rotulo="Conectada" />
        ) : google?.status === 'PRECISA_RECONECTAR' ? (
          <StatusTag situacao="atrasado" rotulo="Precisa reconectar" />
        ) : null}
      </div>
      <p className="mt-1 text-texto-pequeno text-tinta-suave">
        As reuniões que você marcar vão para o seu Google Agenda na hora, com os participantes
        convidados e, se você quiser, o link do Google Meet.
      </p>

      {google ? (
        <p className="mt-3 text-texto-pequeno text-tinta">
          Conta <span className="dado">{google.account_email ?? 'Google'}</span>, conectada em{' '}
          <span className="dado">{formatarDataHora(google.created_at)}</span>.
        </p>
      ) : null}
      {google?.status === 'PRECISA_RECONECTAR' ? (
        <div className="mt-3">
          <Aviso tom="atencao">
            O Google deixou de aceitar o acesso (senha trocada ou acesso removido). Reconecte para
            voltar a enviar as reuniões.
          </Aviso>
        </div>
      ) : null}
      {conectar.isError ? (
        <div className="mt-3">
          <Aviso tom="erro">
            {mensagemParaUsuario(conectar.error, 'Não foi possível abrir o Google.')}
          </Aviso>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {!google || google.status === 'PRECISA_RECONECTAR' ? (
          <Button variante="principal" carregando={conectar.isPending} onClick={pedirConexao}>
            {google ? 'Reconectar' : 'Conectar agenda Google'}
          </Button>
        ) : null}
        {google ? (
          <Button
            variante="discreto"
            onClick={() =>
              setConfirmacao({
                titulo: 'Desconectar a agenda Google?',
                texto:
                  'As próximas reuniões deixam de ir para o seu Google Agenda, e o Google Meet deixa de ser criado. As que já estão lá continuam.',
                rotulo: 'Desconectar',
                perigo: true,
                acao: () =>
                  desconectar
                    .mutateAsync()
                    .then(() => toast.mostrar('Agenda Google desconectada.')),
              })
            }
          >
            Desconectar
          </Button>
        ) : null}
      </div>
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </div>
  );
}
