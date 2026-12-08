import { useState } from 'react';
// Caminhos diretos, não o índice de components: este diálogo está no pacote de /entrar
// (via ErrorBoundary) e o índice levaria junto todos os componentes da área logada.
import { Aviso } from '../../components/Aviso';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { RadioGroup } from '../../components/RadioGroup';
import { TextAreaField } from '../../components/TextAreaField';
import { mensagemParaUsuario } from '../../lib/db';
import { sendFeedbackRpc, type FeedbackKind } from './feedbackApi';

export interface FeedbackDialogProps {
  open: boolean;
  onClose: () => void;
  page: string;
  labId?: string | null;
  initialKind?: 'OPINIAO' | 'PROBLEMA';
  initialMessage?: string;
  sendFeedbackFn?: (input: {
    kind: FeedbackKind;
    page: string;
    message: string;
    labId?: string | null;
  }) => Promise<unknown>;
}

/** "Dar opinião": diálogo nativo (foco preso, Esc fecha, foco volta ao botão que abriu). */
export function FeedbackDialog(props: FeedbackDialogProps) {
  return (
    <Dialog aberto={props.open} onFechar={props.onClose} titulo="Dar opinião">
      {props.open ? (
        <ConteudoDaOpiniao
          key={`${props.initialKind ?? 'OPINIAO'}|${props.initialMessage ?? ''}`}
          {...props}
        />
      ) : null}
    </Dialog>
  );
}

function ConteudoDaOpiniao({
  onClose,
  page,
  labId = null,
  initialKind = 'OPINIAO',
  initialMessage = '',
  sendFeedbackFn = sendFeedbackRpc,
}: FeedbackDialogProps) {
  const [kind, setKind] = useState<'OPINIAO' | 'PROBLEMA'>(initialKind);
  const [message, setMessage] = useState(initialMessage);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setErroCampo('Escreva sua mensagem antes de enviar.');
      document.getElementById('feedback-mensagem')?.focus();
      return;
    }
    setErroCampo(null);
    setErroEnvio(null);
    setSending(true);
    try {
      await sendFeedbackFn({ kind, page, message: trimmed, labId });
      setSent(true);
    } catch (err) {
      setErroEnvio(
        mensagemParaUsuario(err, 'Não foi possível enviar sua mensagem. Tente de novo.'),
      );
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <Aviso tom="sucesso">Obrigado! Sua mensagem foi enviada.</Aviso>
        <div className="flex justify-end">
          <Button onClick={onClose}>Concluir</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <RadioGroup<'OPINIAO' | 'PROBLEMA'>
        nome="feedback-kind"
        legenda="Sobre o que você quer falar?"
        valor={kind}
        onChange={setKind}
        opcoes={[
          { valor: 'OPINIAO', rotulo: 'Sugestão ou opinião' },
          { valor: 'PROBLEMA', rotulo: 'Algo não funcionou' },
        ]}
      />
      <TextAreaField
        id="feedback-mensagem"
        label="Sua mensagem"
        rows={4}
        maxLength={2000}
        placeholder="Ex.: o botão de enviar não respondeu no celular…"
        value={message}
        error={erroCampo ?? undefined}
        onChange={(e) => setMessage(e.target.value)}
      />
      {erroEnvio ? <Aviso tom="erro">{erroEnvio}</Aviso> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variante="secundario" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" carregando={sending}>
          Enviar mensagem
        </Button>
      </div>
    </form>
  );
}
