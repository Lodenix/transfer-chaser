import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CaseEvent } from '../rules/types.js';
import type { TickCase, TickStep, TickStore } from './tick.js';

type DraftKind = Extract<TickStep, { kind: 'create_draft' }>['draft'];

/** The letter for one step. The address comes from the checked bank list, never from the AI. */
export type DraftLetter = { to_address: string; subject: string; body: string };

export type TickStoreDeps = {
  /**
   * Writes the letter a passed deadline asks for. Returns null while the letter writer (#10) or
   * the bank's checked address is missing; the step is then skipped and logged, not faked.
   */
  writeDraft?(kind: DraftKind, caseId: string): Promise<DraftLetter | null>;
  now?: () => Date;
  log?: (message: string) => void;
};

/** The daily check's storage on SQLite. Each case's steps are applied together, or not at all. */
export function createSqliteTickStore(db: DatabaseSync, deps: TickStoreDeps = {}): TickStore {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? ((message: string) => console.log(`[tick] ${message}`));

  // Cases still being read (needs_review) have no transfer type yet, and no deadline to check.
  const openCases = db.prepare(
    `SELECT id, status, transfer_type, closed_reason, next_deadline_at, next_deadline_rule
     FROM cases WHERE status != 'closed' AND transfer_type IS NOT NULL ORDER BY opened_at`,
  );
  const eventsFor = db.prepare('SELECT type, at FROM case_events WHERE case_id = ? ORDER BY at');
  const addEvent = db.prepare(
    `INSERT INTO case_events (id, case_id, at, type, actor, text, evidence_url, data)
     VALUES (?, ?, ?, ?, 'system', ?, NULL, ?)`,
  );
  const addDraft = db.prepare(
    `INSERT INTO drafts (id, case_id, kind, to_address, subject, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const setStatus = db.prepare('UPDATE cases SET status = ? WHERE id = ?');
  const setDeadline = db.prepare(
    'UPDATE cases SET next_deadline_at = ?, next_deadline_rule = ? WHERE id = ?',
  );

  return {
    async openCases() {
      return openCases.all().map((row) => ({
        case: row as unknown as TickCase,
        events: eventsFor.all(String(row.id)) as unknown as CaseEvent[],
      }));
    },

    async apply(caseId, steps) {
      // Letters are written first: they may call the AI, and the transaction below must not wait.
      const letters = new Map<TickStep, DraftLetter>();
      for (const step of steps) {
        if (step.kind !== 'create_draft') continue;
        const letter = deps.writeDraft ? await deps.writeDraft(step.draft, caseId) : null;
        if (letter) letters.set(step, letter);
        else
          log(
            `case ${caseId}: no ${step.draft} letter yet (letter writer or bank address missing)`,
          );
      }

      const at = now().toISOString();
      db.exec('BEGIN');
      try {
        for (const step of steps) {
          if (step.kind === 'record_deadline_passed') {
            addEvent.run(
              randomUUID(),
              caseId,
              step.at,
              'deadline_passed',
              step.text,
              JSON.stringify({ rule_id: step.rule_id, due_at: step.due_at }),
            );
          } else if (step.kind === 'create_draft') {
            const letter = letters.get(step);
            if (!letter) continue;
            const draftId = randomUUID();
            addDraft.run(
              draftId,
              caseId,
              step.draft,
              letter.to_address,
              letter.subject,
              letter.body,
              at,
            );
            addEvent.run(
              randomUUID(),
              caseId,
              at,
              'draft_created',
              'A letter is ready for you to check.',
              JSON.stringify({ draft_id: draftId, kind: step.draft, rule_id: step.rule_id }),
            );
          } else if (step.kind === 'move_status') {
            setStatus.run(step.to, caseId);
          } else {
            setDeadline.run(step.at, step.rule_id, caseId);
          }
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
