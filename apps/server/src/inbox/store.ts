import type { MatchableCase, ReplyMatch } from './match.js';

/** A bank email as we keep it. `text` is untrusted: show it, never act on it. */
export type InboxReply = {
  message_id: string;
  thread_id: string;
  inbox_id: string;
  from: string;
  subject: string;
  text: string;
  received_at: string;
  attachment_count: number;
  match: ReplyMatch;
};

/** What the inbox needs from storage: `sqlite-store.ts` on the Sprite, the memory version in tests. */
export type InboxStore = {
  /** Records a webhook event ID. Resolves false if it was already recorded. */
  claimEvent(eventId: string, at: string): Promise<boolean>;
  /** Cases a reply could belong to. */
  casesForMatching(): Promise<MatchableCase[]>;
  /**
   * Keeps a reply and, when it matched a case, records `bank_reply_received` on that case.
   * Resolves false if the message was already kept, so nothing is recorded twice.
   */
  saveReply(reply: InboxReply): Promise<boolean>;
};

export function createMemoryInboxStore(cases: MatchableCase[] = []): InboxStore & {
  replies: InboxReply[];
} {
  const events = new Set<string>();
  const replies: InboxReply[] = [];

  return {
    replies,
    async claimEvent(eventId) {
      if (events.has(eventId)) return false;
      events.add(eventId);
      return true;
    },
    async casesForMatching() {
      return cases;
    },
    async saveReply(reply) {
      if (replies.some((r) => r.message_id === reply.message_id)) return false;
      replies.push(reply);
      return true;
    },
  };
}
