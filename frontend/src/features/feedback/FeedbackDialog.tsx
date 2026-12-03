import { useEffect, useRef, useState } from 'react';
import { Alert, Button, TextAreaField } from '../../components/ui';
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

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function FeedbackDialog(props: FeedbackDialogProps) {
  if (!props.open) return null;
  return (
    <FeedbackDialogContent
      key={`${props.initialKind ?? 'OPINIAO'}|${props.initialMessage ?? ''}`}
      {...props}
    />
  );
}

function FeedbackDialogContent({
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
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      focusables[0]?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setError('Escreva sua mensagem antes de enviar.');
      return;
    }
    setError(null);
    setSending(true);
    try {
      await sendFeedbackFn({ kind, page, message: trimmed, labId });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar sua mensagem.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-opiniao-titulo"
        className="w-full max-w-lg rounded-painel border border-linha bg-gelo-superficie p-6 shadow-flutuante"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="dialogo-opiniao-titulo" className="text-texto-destaque font-bold text-tinta">
            Dar opinião
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de opinião"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-controle text-texto-pequeno font-semibold text-tinta-suave hover:bg-gelo hover:text-tinta"
          >
            ✕
          </button>
        </div>

        {sent ? (
          <div className="mt-4 flex flex-col gap-4">
            <Alert tone="success">Obrigado! Sua mensagem foi enviada.</Alert>
            <div className="flex justify-end">
              <Button type="button" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="text-texto-pequeno font-semibold text-tinta">
                Sobre o que você quer falar?
              </legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-controle border border-linha px-3 py-2 text-texto-pequeno">
                <input
                  type="radio"
                  name="feedback-kind"
                  value="OPINIAO"
                  checked={kind === 'OPINIAO'}
                  onChange={() => setKind('OPINIAO')}
                />
                <span>Sugestão ou opinião</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-controle border border-linha px-3 py-2 text-texto-pequeno">
                <input
                  type="radio"
                  name="feedback-kind"
                  value="PROBLEMA"
                  checked={kind === 'PROBLEMA'}
                  onChange={() => setKind('PROBLEMA')}
                />
                <span>Algo não funcionou</span>
              </label>
            </fieldset>

            <TextAreaField
              id="feedback-mensagem"
              label="Sua mensagem"
              rows={4}
              maxLength={2000}
              placeholder="Conte o que podemos melhorar ou o que aconteceu nesta tela."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
            />

            {error ? <Alert tone="error">{error}</Alert> : null}

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={sending}>
                {sending ? 'Enviando…' : 'Enviar mensagem'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
