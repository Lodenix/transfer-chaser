import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { BANKS } from '../banks.js';
import type { ApiErrorCode, CaseDetail } from '../contracts/api.js';
import type { BankId } from '../contracts/bank.js';
import type { Case, CaseStatus, CaseSummary, ClosedReason } from '../contracts/case.js';
import type { Draft, DraftKind } from '../contracts/draft.js';
import type { CaseEvent, EventActor, EventType } from '../contracts/event.js';
import type { User } from '../contracts/user.js';
import { nextDeadline } from '../rules/deadlines.js';
import { canTransition } from '../rules/transitions.js';
import type { CaseEvent as RulesEvent } from '../rules/types.js';
import type { AlertExtraction } from '../ai/extract-alert/types.js';
import { complaintLetter, secondReviewLetter, type Letter } from './letters.js';

/** A refused action, with the contract's error code and a message the user can act on. */
export class CaseActionError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

/** The fields a user may correct while a case is in `needs_review`. */
export type CaseCorrection = Partial<{
  amount_kobo: number;
  transfer_time: string;
  sending_bank: BankId;
  receiving_bank: BankId;
  reference: string;
  recipient_last4: string | null;
}>;

export type SendInstructions = { to: string; cc: string; subject: string; body: string };

const NEXT_ACTION: Record<CaseStatus, string | null> = {
  needs_review: 'Check the details we read from your alert',
  ready_to_send: 'Approve and send the complaint',
  awaiting_ack: 'Wait for the bank to give a tracking number',
  first_review: "Wait for the bank's decision",
  second_review: "Wait for the bank's second decision",
  cbn_ready: 'Send your CBN file',
  closed: null,
};

const FIELD_NAMES: Record<keyof CaseCorrection, string> = {
  amount_kobo: 'amount',
  transfer_time: 'date and time',
  sending_bank: 'sending bank',
  receiving_bank: 'receiving bank',
  reference: 'reference',
  recipient_last4: 'recipient account',
};

// Every field the confirm step needs, in the order the user sees them.
const REQUIRED: (keyof Case)[] = [
  'amount_kobo',
  'transfer_time',
  'sending_bank',
  'receiving_bank',
  'reference',
];

const CASE_COLUMNS = `id, code, owner_id, status, transfer_type, amount_kobo, currency, transfer_time,
  sending_bank, receiving_bank, reference, recipient_last4, tracking_number, next_deadline_at,
  next_deadline_rule, box_folder_id, opened_at, closed_at, closed_reason`;

/** Cases, their timeline and their letters on SQLite. Every query is limited to the owner. */
export function createCaseStore(db: DatabaseSync, caseInbox: string) {
  function transaction<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function findCase(ownerId: string, id: string): Case {
    const row = db
      .prepare(`SELECT ${CASE_COLUMNS} FROM cases WHERE id = ? AND owner_id = ?`)
      .get(id, ownerId);
    // Another user's case gets the same answer as a missing one, so IDs reveal nothing.
    if (!row) throw new CaseActionError('not_found', 'We could not find that case.');
    return { ...row } as unknown as Case;
  }

  function eventsFor(caseId: string): CaseEvent[] {
    return db
      .prepare(
        'SELECT id, case_id, at, type, actor, text, evidence_url, data FROM case_events WHERE case_id = ? ORDER BY at, rowid',
      )
      .all(caseId)
      .map((row) => ({
        ...(row as unknown as CaseEvent),
        data: row.data ? (JSON.parse(String(row.data)) as Record<string, unknown>) : null,
      }));
  }

  function draftsFor(caseId: string): Draft[] {
    return db
      .prepare('SELECT * FROM drafts WHERE case_id = ? ORDER BY created_at, rowid')
      .all(caseId)
      .map((row) => ({ ...row }) as unknown as Draft);
  }

  function addEvent(
    caseId: string,
    at: string,
    type: EventType,
    actor: EventActor,
    text: string,
    data: Record<string, unknown> | null = null,
    evidenceUrl: string | null = null,
  ): void {
    db.prepare(
      `INSERT INTO case_events (id, case_id, at, type, actor, text, evidence_url, data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(),
      caseId,
      at,
      type,
      actor,
      text,
      evidenceUrl,
      data ? JSON.stringify(data) : null,
    );
  }

  function addDraft(caseId: string, kind: DraftKind, letter: Letter, at: string): Draft {
    const id = randomUUID();
    db.prepare(
      `INSERT INTO drafts (id, case_id, kind, to_address, subject, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, caseId, kind, letter.to_address, letter.subject, letter.body, at);
    addEvent(caseId, at, 'draft_created', 'agent', 'A letter is ready for you to check.', {
      draft_id: id,
      kind,
    });
    return draftsFor(caseId).find((draft) => draft.id === id) as Draft;
  }

  function move(c: Case, to: CaseStatus, closedReason: ClosedReason | null = null): void {
    const allowed = canTransition({ ...c, closed_reason: closedReason }, to);
    if (!allowed.ok) throw new CaseActionError('transition_not_allowed', allowed.reason);
    db.prepare('UPDATE cases SET status = ? WHERE id = ?').run(to, c.id);
  }

  /** Asks the rules engine for the next deadline and records it if it changed. */
  function refreshDeadline(caseId: string, now: Date): void {
    const c = db.prepare(`SELECT ${CASE_COLUMNS} FROM cases WHERE id = ?`).get(caseId) as
      Case | undefined;
    if (!c) return;
    const deadline =
      c.status === 'closed'
        ? null
        : nextDeadline(c, eventsFor(caseId) as unknown as RulesEvent[], now);
    const at = deadline?.due_at ?? null;
    const rule = deadline?.rule_id ?? null;
    if (at === c.next_deadline_at && rule === c.next_deadline_rule) return;

    db.prepare('UPDATE cases SET next_deadline_at = ?, next_deadline_rule = ? WHERE id = ?').run(
      at,
      rule,
      caseId,
    );
    if (deadline) {
      addEvent(
        caseId,
        now.toISOString(),
        'deadline_set',
        'system',
        `The bank must act by this date (${deadline.source}).`,
        { rule_id: deadline.rule_id, due_at: deadline.due_at },
      );
    }
  }

  function notInFuture(value: string, now: Date, field: string, what: string): void {
    if (Date.parse(value) > now.getTime()) {
      throw new CaseActionError('invalid_field', `The ${what} is in the future.`, field);
    }
  }

  function detail(ownerId: string, id: string): CaseDetail {
    return { case: findCase(ownerId, id), events: eventsFor(id), drafts: draftsFor(id) };
  }

  return {
    list(ownerId: string): CaseSummary[] {
      return db
        .prepare(
          `SELECT id, code, status, amount_kobo, currency, sending_bank, receiving_bank, next_deadline_at
           FROM cases WHERE owner_id = ?
           ORDER BY status = 'closed', next_deadline_at IS NULL, next_deadline_at, opened_at DESC`,
        )
        .all(ownerId)
        .map((row) => {
          const summary = { ...row } as unknown as CaseSummary;
          return { ...summary, next_action: NEXT_ACTION[summary.status] };
        });
    },

    detail,

    /** The stored alert's file name, for its owner only. */
    alertFile(ownerId: string, id: string): string | null {
      findCase(ownerId, id);
      const upload = eventsFor(id).find((event) => event.type === 'alert_uploaded');
      return typeof upload?.data?.file === 'string' ? upload.data.file : null;
    },

    /** Opens a case from an alert the reader accepted. The user checks every field next. */
    open(ownerId: string, id: string, extraction: AlertExtraction, file: string, now: Date) {
      return transaction(() => {
        const last = db
          .prepare(`SELECT MAX(CAST(substr(code, 4) AS INTEGER)) AS n FROM cases`)
          .get() as { n: number | null };
        const code = `CH-${String((last.n ?? 0) + 1).padStart(4, '0')}`;
        const f = extraction.fields;
        const sending = f.sending_bank.value;
        const receiving = f.receiving_bank.value;
        const at = now.toISOString();
        db.prepare(
          `INSERT INTO cases (id, code, owner_id, status, transfer_type, amount_kobo, transfer_time,
             sending_bank, receiving_bank, reference, recipient_last4, opened_at)
           VALUES (?, ?, ?, 'needs_review', ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          code,
          ownerId,
          sending && receiving ? (sending === receiving ? 'same_bank' : 'interbank') : null,
          f.amount_kobo.value,
          f.transfer_time.value,
          sending,
          receiving,
          f.reference.value,
          f.recipient_last4.value,
          at,
        );
        addEvent(
          id,
          at,
          'alert_uploaded',
          'user',
          'You uploaded the debit alert.',
          { file },
          `/api/cases/${id}/alert`,
        );
        const read = Object.values(f).filter((field) => field.value !== null).length;
        addEvent(
          id,
          at,
          'fields_extracted',
          'agent',
          `Chaser read ${read} of ${Object.keys(f).length} details from the alert. Check each one.`,
          { fields: f },
        );
        return findCase(ownerId, id);
      });
    },

    correct(ownerId: string, id: string, fields: CaseCorrection, now: Date): Case {
      return transaction(() => {
        const c = findCase(ownerId, id);
        if (c.status !== 'needs_review') {
          throw new CaseActionError(
            'transition_not_allowed',
            'These details are confirmed and can no longer be changed.',
          );
        }
        if (fields.transfer_time) {
          notInFuture(fields.transfer_time, now, 'transfer_time', 'transfer date');
        }

        const changed = (Object.keys(fields) as (keyof CaseCorrection)[]).filter(
          (key) => fields[key] !== undefined && fields[key] !== c[key],
        );
        if (changed.length === 0) return c;

        const next = { ...c, ...fields };
        // Same bank on both sides is an F007 case; anything else is J019.
        const transferType =
          next.sending_bank && next.receiving_bank
            ? next.sending_bank === next.receiving_bank
              ? 'same_bank'
              : 'interbank'
            : null;
        db.prepare(
          `UPDATE cases SET amount_kobo = ?, transfer_time = ?, sending_bank = ?, receiving_bank = ?,
             reference = ?, recipient_last4 = ?, transfer_type = ? WHERE id = ?`,
        ).run(
          next.amount_kobo,
          next.transfer_time,
          next.sending_bank,
          next.receiving_bank,
          next.reference,
          next.recipient_last4,
          transferType,
          id,
        );
        addEvent(
          id,
          now.toISOString(),
          'fields_corrected',
          'user',
          `You corrected the ${changed.map((key) => FIELD_NAMES[key]).join(', ')}.`,
          { fields: changed },
        );
        return findCase(ownerId, id);
      });
    },

    confirm(user: User, id: string, now: Date): { case: Case; draft: Draft } {
      return transaction(() => {
        const c = findCase(user.id, id);
        const missing = REQUIRED.find((key) => c[key] === null);
        if (missing && c.status === 'needs_review') {
          throw new CaseActionError(
            'invalid_field',
            'Fill in every detail before you confirm.',
            missing,
          );
        }
        // The banks decide the clock (J019 or F007), whatever the alert reader guessed. Set first:
        // the table refuses a ready_to_send case without it. A refused move rolls this back.
        db.prepare('UPDATE cases SET transfer_type = ? WHERE id = ?').run(
          c.sending_bank === c.receiving_bank ? 'same_bank' : 'interbank',
          id,
        );
        move(c, 'ready_to_send');
        const at = now.toISOString();
        addEvent(id, at, 'fields_confirmed', 'user', 'You confirmed the transfer details.');
        const draft = addDraft(id, 'complaint', complaintLetter(c, user), at);
        return { case: findCase(user.id, id), draft };
      });
    },

    markSent(ownerId: string, id: string, sentAt: string, now: Date): Case {
      return transaction(() => {
        const c = findCase(ownerId, id);
        notInFuture(sentAt, now, 'sent_at', 'date you sent the complaint');
        const approved = draftsFor(id).some(
          (draft) => draft.kind === 'complaint' && draft.approved_at !== null,
        );
        if (c.status === 'ready_to_send' && !approved) {
          throw new CaseActionError('conflict', 'Approve the complaint letter before you send it.');
        }
        move(c, 'awaiting_ack');
        addEvent(id, sentAt, 'complaint_sent', 'user', 'You sent the complaint to the bank.');
        refreshDeadline(id, now);
        return findCase(ownerId, id);
      });
    },

    recordTrackingNumber(ownerId: string, id: string, trackingNumber: string, now: Date): Case {
      return transaction(() => {
        const c = findCase(ownerId, id);
        move(c, 'first_review');
        db.prepare('UPDATE cases SET tracking_number = ? WHERE id = ?').run(trackingNumber, id);
        addEvent(
          id,
          now.toISOString(),
          'tracking_number_recorded',
          'user',
          `The bank gave tracking number ${trackingNumber}.`,
          { tracking_number: trackingNumber },
        );
        refreshDeadline(id, now);
        return findCase(ownerId, id);
      });
    },

    requestSecondReview(user: User, id: string, now: Date): { case: Case; draft: Draft } {
      return transaction(() => {
        const c = findCase(user.id, id);
        move(c, 'second_review');
        const at = now.toISOString();
        addEvent(id, at, 'second_review_requested', 'user', 'You asked for a second review.');
        const draft = addDraft(id, 'second_review', secondReviewLetter(c, user), at);
        refreshDeadline(id, now);
        return { case: findCase(user.id, id), draft };
      });
    },

    recordBankDecision(ownerId: string, id: string, decidedAt: string, now: Date): Case {
      return transaction(() => {
        const c = findCase(ownerId, id);
        if (c.status !== 'first_review' && c.status !== 'second_review') {
          throw new CaseActionError(
            'transition_not_allowed',
            'A bank decision can only be recorded while the bank is reviewing the case.',
          );
        }
        notInFuture(decidedAt, now, 'decided_at', 'decision date');
        addEvent(
          id,
          now.toISOString(),
          'bank_decision_recorded',
          'user',
          'You recorded the date of the bank decision.',
          { decided_at: decidedAt },
        );
        refreshDeadline(id, now);
        return findCase(ownerId, id);
      });
    },

    close(ownerId: string, id: string, reason: ClosedReason, at: string, now: Date): Case {
      return transaction(() => {
        const c = findCase(ownerId, id);
        if (reason === 'credited') notInFuture(at, now, 'credited_at', 'credit date');
        const allowed = canTransition({ ...c, closed_reason: reason }, 'closed');
        if (!allowed.ok) throw new CaseActionError('transition_not_allowed', allowed.reason);

        const closedAt = now.toISOString();
        db.prepare(
          `UPDATE cases SET status = 'closed', closed_reason = ?, closed_at = ?,
             next_deadline_at = NULL, next_deadline_rule = NULL WHERE id = ?`,
        ).run(reason, closedAt, id);
        if (reason === 'credited') {
          addEvent(id, closedAt, 'credit_confirmed', 'user', 'You confirmed the money arrived.', {
            credited_at: at,
          });
        } else {
          addEvent(id, closedAt, 'case_withdrawn', 'user', 'You withdrew the case.');
        }
        return findCase(ownerId, id);
      });
    },

    editDraft(ownerId: string, draftId: string, body: string): Draft {
      return transaction(() => {
        const draft = findDraft(ownerId, draftId);
        if (draft.approved_at) {
          throw new CaseActionError(
            'conflict',
            'This letter is approved and can no longer change.',
          );
        }
        db.prepare('UPDATE drafts SET body = ? WHERE id = ?').run(body, draftId);
        return findDraft(ownerId, draftId);
      });
    },

    approveDraft(user: User, draftId: string, now: Date): { draft: Draft; send: SendInstructions } {
      return transaction(() => {
        const draft = findDraft(user.id, draftId);
        const c = findCase(user.id, draft.case_id);
        // An address checked after the letter was written still counts.
        const to = draft.to_address || BANKS[c.sending_bank].complaint_email || '';
        if (!to) {
          throw new CaseActionError(
            'conflict',
            `We have not checked ${BANKS[c.sending_bank].name}'s complaint address yet, so this letter cannot be approved.`,
          );
        }
        if (!draft.approved_at) {
          const at = now.toISOString();
          db.prepare(
            'UPDATE drafts SET to_address = ?, approved_by = ?, approved_at = ? WHERE id = ?',
          ).run(to, user.id, at, draftId);
          addEvent(c.id, at, 'draft_approved', 'user', 'You approved the letter.', {
            draft_id: draftId,
            kind: draft.kind,
          });
        }
        const approved = findDraft(user.id, draftId);
        return {
          draft: approved,
          send: { to, cc: caseInbox, subject: approved.subject, body: approved.body },
        };
      });
    },
  };

  function findDraft(ownerId: string, draftId: string): Draft {
    const row = db
      .prepare(
        `SELECT drafts.* FROM drafts JOIN cases ON cases.id = drafts.case_id
         WHERE drafts.id = ? AND cases.owner_id = ?`,
      )
      .get(draftId, ownerId);
    if (!row) throw new CaseActionError('not_found', 'We could not find that letter.');
    return { ...row } as unknown as Draft;
  }
}

export type CaseStore = ReturnType<typeof createCaseStore>;
