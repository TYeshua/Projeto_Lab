import { useEffect, useSyncExternalStore } from 'react';
import { BarraProgresso } from '../../components/BarraProgresso';
import { Button } from '../../components/Button';
import { IconeStatus } from '../../components/StatusTag';
import { PYODIDE_VERSION } from '../../config/pyodide';
import { engineClient } from '../../lib/engineClient';
import type { EtapaDoMotor } from '../../types/engine';

const ORDEM: EtapaDoMotor[] = ['nucleo', 'python', 'motor', 'pronto'];

type Situacao = 'esperando' | 'baixando' | 'pronto' | 'erro';

function situacaoDa(
  etapa: Exclude<EtapaDoMotor, 'pronto'>,
  atual: EtapaDoMotor | null,
  erro: boolean,
): Situacao {
  const i = ORDEM.indexOf(etapa);
  const a = atual ? ORDEM.indexOf(atual) : -1;
  if (a > i) return 'pronto';
  if (a === i) return erro ? 'erro' : 'baixando';
  return 'esperando';
}

const ICONE = {
  esperando: { nome: 'CircleDashed', cor: 'text-tinta-suave', texto: 'na fila' },
  baixando: { nome: 'HourglassMedium', cor: 'text-aguardando-texto', texto: 'baixando' },
  pronto: { nome: 'CheckCircle', cor: 'text-petroleo-link', texto: 'pronto' },
  erro: { nome: 'XCircle', cor: 'text-atrasado-texto', texto: 'falhou' },
} as const;

function Item({
  titulo,
  detalhe,
  situacao,
}: {
  titulo: string;
  detalhe?: string;
  situacao: Situacao;
}) {
  const icone = ICONE[situacao];
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={`mt-0.5 ${icone.cor}`}>
        <IconeStatus nome={icone.nome} size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-texto-pequeno text-tinta">
          {titulo} <span className="sr-only">({icone.texto})</span>
        </span>
        {detalhe ? (
          <span className="dado block text-texto-meta break-all text-tinta-suave">{detalhe}</span>
        ) : null}
      </span>
    </li>
  );
}

/**
 * Carregamento do motor de cálculo (Pyodide) já na tela de entrada: a lista mostra o núcleo,
 * o Python com a biblioteca padrão e cada módulo do motor chegando. Quem espera terminar entra
 * com a verificação do plano pronta, sem erro de "motor ainda carregando".
 */
export function ProgressoDoMotor() {
  const status = useSyncExternalStore(
    (aviso) => engineClient.subscribe(aviso),
    () => engineClient.status,
    () => 'idle' as const,
  );
  const progresso = useSyncExternalStore(
    (aviso) => engineClient.subscribe(aviso),
    () => engineClient.progresso,
    () => engineClient.progresso,
  );

  useEffect(() => {
    engineClient.preparar();
  }, []);

  if (status === 'ready') {
    const segundos = engineClient.loadTimeMs ? (engineClient.loadTimeMs / 1000).toFixed(1) : null;
    return (
      <p role="status" className="flex items-center gap-2 text-texto-pequeno text-petroleo-link">
        <IconeStatus nome="CheckCircle" size={16} />
        Motor de cálculo pronto{segundos ? ` (${segundos.replace('.', ',')} s)` : ''}.
      </p>
    );
  }

  const erro = status === 'error';
  const { etapa, arquivos, total } = progresso;
  const percentual =
    etapa === 'pronto'
      ? 100
      : etapa === 'motor'
        ? 70 + (total ? (25 * arquivos.length) / total : 0)
        : etapa === 'python'
          ? 15
          : etapa === 'nucleo'
            ? 5
            : 0;
  const resumo = erro
    ? 'O motor de cálculo não carregou.'
    : etapa === 'motor'
      ? `Baixando os módulos do motor: ${arquivos.length} de ${total}.`
      : etapa === 'python'
        ? 'Baixando o Python e a biblioteca padrão.'
        : 'Preparando o motor de cálculo.';

  return (
    <section
      aria-labelledby="titulo-motor"
      className="rounded-painel border border-linha bg-gelo-superficie px-4 py-3"
    >
      <h2 id="titulo-motor" className="text-texto-pequeno font-semibold text-tinta">
        Motor de cálculo
      </h2>
      <p role="status" className="mt-0.5 text-texto-meta text-tinta-suave">
        {resumo}
        {erro ? '' : ' Espere terminar para a verificação do plano funcionar ao entrar.'}
      </p>
      <div className="mt-2">
        <BarraProgresso valor={percentual} label="Carregamento do motor de cálculo" />
      </div>
      <ul className="mt-1.5">
        <Item
          titulo={`Pyodide ${PYODIDE_VERSION}`}
          detalhe="pyodide.mjs"
          situacao={situacaoDa('nucleo', etapa, erro)}
        />
        <Item
          titulo="Python e biblioteca padrão"
          detalhe="pyodide.asm.wasm · python_stdlib.zip"
          situacao={situacaoDa('python', etapa, erro)}
        />
        <Item
          titulo={`Módulos do motor${total ? ` (${arquivos.length} de ${total})` : ''}`}
          detalhe={arquivos.length ? arquivos.join(' · ') : 'engine/*.py, conferidos por SHA-256'}
          situacao={situacaoDa('motor', etapa, erro)}
        />
      </ul>
      {erro ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="text-texto-meta text-tinta-suave">
            Você pode entrar; a verificação automática do plano fica indisponível até o motor
            carregar.
          </p>
          <Button variante="secundario" onClick={() => engineClient.preparar()}>
            Tentar de novo
          </Button>
        </div>
      ) : null}
    </section>
  );
}
