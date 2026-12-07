// Fase 2A (IA-3b): botão "Perguntar à IA" em todas as telas, para quem tem um laboratório com o
// assistente liberado. A pessoa escreve ou dita a pergunta e abre o Claude ou o ChatGPT dela já
// com a pergunta; o conector lab-manager responde com as permissões dela. Custo zero para o app.
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Aviso, Button, Dialog, TextAreaField } from '../../components';
import { ArrowSquareOut, Microphone, Sparkle } from '../../components/icones';
import { useAppsAutorizados, useLabsDoAssistente } from './assistenteApi';
import { linkDoAssistente, SUGESTOES, type Plataforma } from './linksDoAssistente';
import { useDitado } from './useDitado';

function Conteudo({ onFechar }: { onFechar: () => void }) {
  const [texto, setTexto] = useState('');
  const apps = useAppsAutorizados();
  const acrescentar = useCallback(
    (falado: string) => setTexto((t) => (t.trim() ? `${t.trim()} ${falado}` : falado)),
    [],
  );
  const ditado = useDitado(acrescentar);
  const semApps = apps.isSuccess && apps.data.length === 0;

  const abrir = (p: Plataforma) => {
    window.open(linkDoAssistente(p, texto), '_blank', 'noopener,noreferrer');
    onFechar();
  };

  return (
    <div className="flex flex-col gap-4">
      {semApps ? (
        <Aviso tom="atencao" titulo="Conecte o seu assistente primeiro">
          Adicione o conector do lab-manager no Claude ou no ChatGPT.{' '}
          <Link
            to="/perfil#assistentes"
            onClick={onFechar}
            className="font-medium underline underline-offset-2"
          >
            Ver o passo a passo
          </Link>
          .
        </Aviso>
      ) : null}

      <div>
        <p className="mb-2 text-texto-pequeno font-medium text-tinta">Sugestões</p>
        <div className="flex flex-wrap gap-2">
          {SUGESTOES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setTexto(s)}
              className="min-h-11 rounded-controle border border-linha-forte px-3 text-left text-texto-pequeno text-tinta hover:bg-gelo-2"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <TextAreaField
        id="pergunta-ia"
        label="O que você quer saber ou fazer?"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        rows={3}
        maxLength={1500}
      />

      {ditado.suportado ? (
        <div className="flex flex-col gap-1">
          <div>
            <Button
              variante="secundario"
              icone={<Microphone size={18} />}
              onClick={ditado.ouvindo ? ditado.parar : ditado.comecar}
            >
              {ditado.ouvindo ? 'Ouvindo… toque para parar' : 'Ditar pela voz'}
            </Button>
          </div>
          <p className="text-texto-meta text-tinta-suave" aria-live="polite">
            {ditado.erro ??
              (ditado.ouvindo
                ? 'Fale a pergunta. O texto aparece no campo acima.'
                : 'O navegador transcreve a voz; o lab-manager não guarda o áudio.')}
          </p>
        </div>
      ) : null}

      <p className="medida text-texto-meta text-tinta-suave">
        A conversa abre numa aba nova, no seu Claude ou ChatGPT. Antes de qualquer mudança, o
        assistente mostra um resumo e espera o seu "sim".
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          variante="principal"
          icone={<ArrowSquareOut size={18} />}
          disabled={!texto.trim()}
          onClick={() => abrir('claude')}
        >
          Abrir no Claude
        </Button>
        <Button
          variante="secundario"
          icone={<ArrowSquareOut size={18} />}
          disabled={!texto.trim()}
          onClick={() => abrir('chatgpt')}
        >
          Abrir no ChatGPT
        </Button>
      </div>
    </div>
  );
}

/** Botão flutuante. Só aparece se algum laboratório da pessoa liberou os assistentes. */
export function PerguntarAIA({ compacta }: { compacta: boolean }) {
  const [aberto, setAberto] = useState(false);
  const labs = useLabsDoAssistente();
  if (!(labs.data ?? []).some((l) => l.permitido)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={`fixed right-4 z-30 flex min-h-11 items-center gap-2 rounded-full bg-petroleo px-4 text-texto-pequeno font-semibold text-sobre-petroleo hover:bg-petroleo-hover focus-visible:outline-pessego ${
          compacta ? 'bottom-[calc(4.5rem+var(--sa-base))]' : 'bottom-[calc(1.5rem+var(--sa-base))]'
        }`}
      >
        <Sparkle size={20} aria-hidden="true" />
        Perguntar à IA
      </button>
      <Dialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Perguntar à IA"
        descricao="Escreva ou dite. O seu assistente consulta o lab-manager com as suas permissões."
        folha
      >
        {aberto ? <Conteudo onFechar={() => setAberto(false)} /> : null}
      </Dialog>
    </>
  );
}
