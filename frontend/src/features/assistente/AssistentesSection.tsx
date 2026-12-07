// Fase 2A (IA-2): Meu perfil → "Assistentes de IA". Endereço do conector, passo a passo por
// plataforma, assistentes autorizados (com Revogar) e laboratórios em que o recurso está desligado.
import { useState } from 'react';
import {
  Aviso,
  Button,
  Confirmacao,
  ErrorState,
  Section,
  TextField,
  useToast,
  type PedidoDeConfirmacao,
} from '../../components';
import { Copy } from '../../components/icones';
import { enderecoDoConector } from '../../lib/assistente';
import { formatarDataHora } from '../../lib/formatos';
import { useAppsAutorizados, useLabsDoAssistente, useRevogarApp } from './assistenteApi';

const PASSOS: { plataforma: string; passos: string }[] = [
  {
    plataforma: 'Claude',
    passos:
      'Configurações → Conectores → Adicionar conector personalizado → cole o endereço → Conectar. Entre com a sua conta do lab-manager e autorize. O plano gratuito aceita um conector personalizado.',
  },
  {
    plataforma: 'ChatGPT',
    passos:
      'Exige o modo desenvolvedor (Configurações → Apps e conectores → Avançado). Nos planos Business, Enterprise e Edu, quem administra o espaço precisa liberar. Em alguns planos, conectores personalizados ficam só para leitura.',
  },
  {
    plataforma: 'Gemini',
    passos: 'Ainda não disponível no Brasil para apps personalizados.',
  },
];

function AppsAutorizados() {
  const toast = useToast();
  const apps = useAppsAutorizados();
  const revogar = useRevogarApp();
  const [confirmacao, setConfirmacao] = useState<PedidoDeConfirmacao | null>(null);

  if (apps.isError) {
    return (
      <ErrorState
        compacto
        titulo="Não foi possível listar os assistentes autorizados"
        erro={apps.error}
        onRetry={() => void apps.refetch()}
      />
    );
  }
  const lista = apps.data ?? [];
  return (
    <div>
      <h3 className="text-texto font-semibold text-tinta">Assistentes autorizados</h3>
      {apps.isLoading ? (
        <p className="mt-2 text-texto-pequeno text-tinta-suave">Carregando…</p>
      ) : lista.length === 0 ? (
        <p className="mt-2 text-texto-pequeno text-tinta-suave">
          Nenhum assistente autorizado até agora.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-linha rounded-painel border border-linha">
          {lista.map((g) => (
            <li key={g.client.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="text-texto font-medium text-tinta">{g.client.name || 'Assistente'}</p>
                <p className="text-texto-meta text-tinta-suave">
                  Autorizado em <span className="dado">{formatarDataHora(g.granted_at)}</span>
                </p>
              </div>
              <Button
                variante="discreto"
                onClick={() =>
                  setConfirmacao({
                    titulo: `Revogar o acesso de ${g.client.name || 'este assistente'}?`,
                    texto:
                      'O assistente deixa de ler o lab-manager na hora. Para usar de novo, conecte e autorize outra vez.',
                    rotulo: 'Revogar',
                    perigo: true,
                    acao: () =>
                      revogar
                        .mutateAsync(g.client.id)
                        .then(() => toast.mostrar('Acesso revogado.')),
                  })
                }
              >
                Revogar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Confirmacao pedido={confirmacao} onFechar={() => setConfirmacao(null)} />
    </div>
  );
}

export function AssistentesSection() {
  const toast = useToast();
  const labs = useLabsDoAssistente();
  const endereco = enderecoDoConector();
  const desligados = (labs.data ?? []).filter((l) => !l.permitido);

  return (
    <Section
      id="assistentes"
      titulo="Assistentes de IA"
      descricao="Use o Claude ou o ChatGPT que você já tem para consultar o lab-manager, com as mesmas permissões que você tem aqui. Antes de qualquer ação (marcar reunião, criar demanda, mudar uma situação), o assistente mostra um resumo e espera o seu sim. Ele não aprova, não envia relatórios e não apaga nada."
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <TextField
            id="conector-endereco"
            label="Endereço do conector"
            value={endereco}
            readOnly
          />
          <div>
            <Button
              variante="secundario"
              icone={<Copy size={18} />}
              onClick={() =>
                void navigator.clipboard
                  .writeText(endereco)
                  .then(() => toast.mostrar('Endereço copiado.'))
                  .catch(() =>
                    toast.mostrar('Não foi possível copiar. Selecione o endereço e copie.'),
                  )
              }
            >
              Copiar endereço
            </Button>
          </div>
        </div>

        <dl className="flex flex-col gap-3">
          {PASSOS.map((p) => (
            <div key={p.plataforma}>
              <dt className="text-texto font-semibold text-tinta">{p.plataforma}</dt>
              <dd className="medida text-texto-pequeno text-tinta">{p.passos}</dd>
            </div>
          ))}
        </dl>

        {desligados.length > 0 ? (
          <Aviso tom="atencao" titulo="Laboratórios em que o recurso está desligado">
            {desligados.map((l) => l.nome).join(', ')}. Lá o assistente não verá nada. Peça à
            coordenação para ligar.
          </Aviso>
        ) : null}

        <AppsAutorizados />

        <p className="medida text-texto-meta text-tinta-suave">
          O que o assistente ler passa a seguir também os termos da empresa da IA. Planos gratuitos
          dessas IAs podem usar conversas para treinar modelos. Cada consulta fica registrada, sem o
          texto da sua pergunta, e há limites de 300 consultas e 20 ações por dia.
        </p>
      </div>
    </Section>
  );
}
