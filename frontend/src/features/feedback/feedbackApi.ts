import { useMutation } from '@tanstack/react-query';
import { db, unwrap } from '../../lib/db';
import { sanitizePagePath } from './clientErrorLogger';

export type FeedbackKind = 'OPINIAO' | 'PROBLEMA' | 'EXCLUSAO';

export interface SendFeedbackInput {
  kind: FeedbackKind;
  page: string;
  message: string;
  labId?: string | null;
}

export async function sendFeedbackRpc(input: SendFeedbackInput): Promise<string> {
  return unwrap(
    await db().rpc('send_feedback', {
      p_kind: input.kind,
      p_page: sanitizePagePath(input.page),
      p_message: input.message.trim(),
      p_lab: input.labId ?? null,
    }),
  ) as string;
}

export function useSendFeedback() {
  return useMutation({
    mutationFn: sendFeedbackRpc,
  });
}
