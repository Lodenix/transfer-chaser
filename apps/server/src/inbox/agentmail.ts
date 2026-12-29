import { z } from 'zod';
import type { ConnectorClient } from '../connectors.js';

// Shapes from https://docs.agentmail.to (webhook events and Get Message). Only the fields we use.

/** The verified body of an AgentMail webhook. Anything else in it is ignored. */
export const webhookEventSchema = z.object({
  event_type: z.string(),
  // The same across retries of one delivery, so it is what we de-duplicate on.
  event_id: z.string().min(1),
  message: z
    .object({
      inbox_id: z.string().min(1),
      message_id: z.string().min(1),
    })
    .optional(),
});

export type WebhookEvent = z.infer<typeof webhookEventSchema>;

export const messageSchema = z.object({
  inbox_id: z.string(),
  thread_id: z.string(),
  message_id: z.string(),
  timestamp: z.string(),
  from: z.string(),
  to: z.array(z.string()),
  subject: z.string().optional(),
  // A message sent only as HTML has no text. extracted_text drops the quoted earlier messages.
  text: z.string().optional(),
  extracted_text: z.string().optional(),
  html: z.string().optional(),
  in_reply_to: z.string().optional(),
  attachments: z
    .array(
      z.object({
        attachment_id: z.string(),
        filename: z.string().optional(),
        content_type: z.string().optional(),
        size: z.number().optional(),
      }),
    )
    .optional(),
});

export type AgentMailMessage = z.infer<typeof messageSchema>;

/** Fetches one message through the AgentMail connector. The webhook body alone is never trusted. */
export async function getMessage(
  agentmail: ConnectorClient,
  inboxId: string,
  messageId: string,
): Promise<AgentMailMessage> {
  const path = `/v0/inboxes/${encodeURIComponent(inboxId)}/messages/${encodeURIComponent(messageId)}`;
  return messageSchema.parse(await agentmail.json(path));
}

/** Plain text for a message: the new part if AgentMail found it, else the text, else stripped HTML. */
export function messageText(message: AgentMailMessage): string {
  const text =
    message.extracted_text ?? message.text ?? (message.html ? stripHtml(message.html) : '');
  return text.trim();
}

function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n');
}
