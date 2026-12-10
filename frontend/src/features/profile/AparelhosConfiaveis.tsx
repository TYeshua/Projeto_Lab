// Fase 2B (H0.2): Perfil → Segurança → aparelhos em que a entrada não pede o código por 30 dias.
import { useState } from 'react';
import {
  Button,
  Confirmacao,
  ErrorState,
  StatusTag,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { formatarData, formatarDataHora } from '../../lib/formatos';
import { useAparelhosConfiaveis, useRemoverAparelho } from '../auth/aparelhoConfiavelApi';

/**
 * `sessaoPeloAparelho`: esta sessão entrou sem o código, pela confiança deste aparelho. Remover
 * este aparelho (ou todos) então vale na hora: a página recarrega e pede o código.
 */
export function AparelhosConfiaveis({ sessaoPeloAparelho }: { sessaoPeloAparelho: boolean }) {
  const toast = useToast();
  const aparelhos = useAparelhosConfiaveis();
  const remover = useRemoverAparelho();
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);

  const depoisDeRemover = (incluiEste: boolean, mensagem: string) => {
    if (incluiEste && sessaoPeloAparelho) window.location.reload();
    else toast.mostrar(mensagem);
  };

  if (aparelhos.isError) {
    return (
      <ErrorState
        compacto
        titulo="Não foi possível listar os aparelhos confiáveis"
        erro={aparelhos.error}
        onRetry={() => void aparelhos.refetch()}
      />
    );
  }
  const lista = aparelhos.data ?? [];
  return (
    <div className="flex flex-col gap-2 border-t border-linha pt-5">
      <h3 className="text-texto font-semibold text-tinta">Aparelhos confiáveis</h3>
      <p className="medida text-texto-pequeno text-tinta-suave">
        Nestes aparelhos, a entrada pede só a senha (ou o Google) por 30 dias. Trocar a senha,
        desativar a verificação ou usar um código de recuperação remove todos.
      </p>
      {aparelhos.isLoading ? (
        <p className="text-texto-pequeno text-tinta-suave">Carregando…</p>
      ) : lista.length === 0 ? (
        <p className="text-texto-pequeno text-tinta-suave">
          Nenhum aparelho confiável. Para marcar um, deixe a caixa “Não pedir o código neste
          aparelho por 30 dias” ligada ao digitar o código na entrada.
        </p>
      ) : (
        <>
          <ul
            aria-label="Aparelhos confiáveis"
            className="divide-y divide-linha rounded-painel border border-linha"
          >
            {lista.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-texto font-medium text-tinta">
                    {a.label}
                    {a.this_device ? (
                      <StatusTag situacao="validado" rotulo="Este aparelho" icone="CheckCircle" />
                    ) : null}
                  </p>
                  <p className="text-texto-meta text-tinta-suave">
                    Último uso <span className="dado">{formatarDataHora(a.last_used_at)}</span> ·
                    vale até <span className="dado">{formatarData(a.trusted_until)}</span>
                  </p>
                </div>
                <Button
                  variante="discreto"
                  onClick={() =>
                    setConfirmacao({
                      titulo: `Remover ${a.label}?`,
                      texto: 'No próximo login nesse aparelho, a entrada volta a pedir o código.',
                      rotulo: 'Remover',
                      perigo: true,
                      acao: () =>
                        remover
                          .mutateAsync(a.id)
                          .then(() => depoisDeRemover(a.this_device, 'Aparelho removido.')),
                    })
                  }
                >
                  Remover
                </Button>
              </li>
            ))}
          </ul>
          {lista.length > 1 ? (
            <div>
              <Button
                variante="secundario"
                onClick={() =>
                  setConfirmacao({
                    titulo: 'Remover todos os aparelhos confiáveis?',
                    texto: 'Todos os aparelhos voltam a pedir o código no próximo login.',
                    rotulo: 'Remover todos',
                    perigo: true,
                    acao: () =>
                      remover
                        .mutateAsync(null)
                        .then(() => depoisDeRemover(true, 'Aparelhos removidos.')),
                  })
                }
              >
                Remover todos
              </Button>
            </div>
          ) : null}
        </>
      )}
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </div>
  );
}
