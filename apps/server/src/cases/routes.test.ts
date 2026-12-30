import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { ApiError } from '../contracts/api.js';
import type { Case, CaseSummary } from '../contracts/case.js';
import type { Draft } from '../contracts/draft.js';
import type { CaseEvent } from '../contracts/event.js';
import { BANKS } from '../banks.js';
import { createSession } from '../auth/sessions.js';
import { openDatabase } from '../db/database.js';

// Every field any of these routes can answer with; each test checks the ones it cares about.
type Reply = {
  items: CaseSummary[];
  case: Case;
  draft: Draft;
  events: CaseEvent[];
  send: unknown;
  error: ApiError['error'];
};

const OPENED = '2026-12-29T08:00:00.000Z';
const TRANSFER = '2026-12-29T07:30:00.000Z';

describe('case actions', () => {
  let db: DatabaseSync;
  let server: Server;
  let base: string;
  let now: Date;
  let musa: string;
  let ada: string;

  beforeEach(async () => {
    now = new Date('2026-12-29T10:00:00.000Z');
    db = openDatabase(':memory:');
    for (const [id, email, name] of [
      ['user-1', 'musa@example.com', 'Musa Test'],
      ['user-2', 'ada@example.com', 'Ada Test'],
    ]) {
      db.prepare(
        `INSERT INTO users (id, email, name, password_hash, consent_at) VALUES (?, ?, ?, 'x', ?)`,
      ).run(id as string, email as string, name as string, OPENED);
    }
    // A case as the alert reader leaves it: the reference was not read.
    db.prepare(
      `INSERT INTO cases (id, code, owner_id, status, amount_kobo, transfer_time, sending_bank,
         receiving_bank, opened_at) VALUES ('case-1', 'CH-0001', 'user-1', 'needs_review',
         2000000, ?, 'opay', 'gtbank', ?)`,
    ).run(TRANSFER, OPENED);
    musa = `session=${createSession(db, 'user-1', now)}`;
    ada = `session=${createSession(db, 'user-2', now)}`;

    await new Promise<void>((resolve) => {
      server = createApp(db, () => now, { caseInbox: 'cases@inbox.example' }).listen(
        0,
        '127.0.0.1',
        () => resolve(),
      );
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    BANKS.opay.complaint_email = 'complaints@opay.example';
  });

  afterEach(async () => {
    BANKS.opay.complaint_email = null;
    await new Promise((resolve) => server.close(resolve));
  });

  async function call(method: string, path: string, body?: unknown, cookie = musa) {
    const response = await fetch(base + path, {
      method,
      headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: (await response.json()) as Reply };
  }

  async function confirmed() {
    await call('PATCH', '/api/cases/case-1', { reference: 'REF-0001' });
    return call('POST', '/api/cases/case-1/confirm');
  }

  async function sent() {
    const { body } = await confirmed();
    await call('POST', `/api/drafts/${body.draft.id}/approve`);
    return call('POST', '/api/cases/case-1/mark-sent', { sent_at: now.toISOString() });
  }

  it('lists only the user’s own cases, with the next step', async () => {
    expect((await call('GET', '/api/cases')).body.items).toEqual([
      expect.objectContaining({ code: 'CH-0001', next_action: expect.any(String) }),
    ]);
    expect((await call('GET', '/api/cases', undefined, ada)).body.items).toEqual([]);
  });

  it('hides another user’s case behind the same 404 as a missing one', async () => {
    const theirs = await call('GET', '/api/cases/case-1', undefined, ada);
    const missing = await call('GET', '/api/cases/case-999');

    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual(missing.body);
    expect((await call('POST', '/api/cases/case-1/withdraw', undefined, ada)).status).toBe(404);
  });

  it('records a correction on the timeline', async () => {
    const { status, body } = await call('PATCH', '/api/cases/case-1', {
      reference: 'REF-0001',
      recipient_last4: '1234',
    });

    expect(status).toBe(200);
    expect(body.case).toMatchObject({ reference: 'REF-0001', transfer_type: 'interbank' });
    const detail = await call('GET', '/api/cases/case-1');
    expect(detail.body.events.map((event) => event.type)).toEqual(['fields_corrected']);
  });

  it('refuses a bad or future correction, naming the field', async () => {
    const full = await call('PATCH', '/api/cases/case-1', { recipient_last4: '0123456789' });
    const future = await call('PATCH', '/api/cases/case-1', {
      transfer_time: '2027-01-05T10:00:00.000Z',
    });
    const unknown = await call('PATCH', '/api/cases/case-1', { status: 'closed' });

    expect(full.body.error).toMatchObject({ code: 'invalid_field', field: 'recipient_last4' });
    expect(future.body.error).toMatchObject({ code: 'invalid_field', field: 'transfer_time' });
    expect(unknown.status).toBe(400);
  });

  it('will not confirm until every detail is filled in', async () => {
    const { status, body } = await call('POST', '/api/cases/case-1/confirm');

    expect(status).toBe(400);
    expect(body.error).toMatchObject({ field: 'reference' });
  });

  it('confirms the details and writes the complaint to the checked address', async () => {
    const { status, body } = await confirmed();

    expect(status).toBe(200);
    expect(body.case.status).toBe('ready_to_send');
    expect(body.draft).toMatchObject({
      kind: 'complaint',
      to_address: 'complaints@opay.example',
      approved_at: null,
    });
    expect(body.draft.subject).toContain('CH-0001');
    expect(body.draft.body).toContain('REF-0001');
    expect((await call('PATCH', '/api/cases/case-1', { reference: 'X' })).status).toBe(409);
  });

  it('approves a letter and copies the case inbox', async () => {
    const { body } = await confirmed();
    await call('PATCH', `/api/drafts/${body.draft.id}`, { body: 'My own words. CH-0001' });
    const approved = await call('POST', `/api/drafts/${body.draft.id}/approve`);

    expect(approved.body.send).toEqual({
      to: 'complaints@opay.example',
      cc: 'cases@inbox.example',
      subject: body.draft.subject,
      body: 'My own words. CH-0001',
    });
    expect(approved.body.draft.approved_by).toBe('user-1');
    const edit = await call('PATCH', `/api/drafts/${body.draft.id}`, { body: 'Too late' });
    expect(edit.status).toBe(409);
  });

  it('will not approve a letter while the bank address is unchecked', async () => {
    BANKS.opay.complaint_email = null;
    const { body } = await confirmed();
    const approved = await call('POST', `/api/drafts/${body.draft.id}/approve`);

    expect(approved.status).toBe(409);
    expect(approved.body.error.message).toContain('OPay');
  });

  it('needs an approved complaint before it is marked sent', async () => {
    await confirmed();
    const early = await call('POST', '/api/cases/case-1/mark-sent', { sent_at: now.toISOString() });

    expect(early.status).toBe(409);
  });

  it('starts the 24-hour clock when the complaint is sent', async () => {
    const { status, body } = await sent();

    expect(status).toBe(200);
    expect(body.case).toMatchObject({
      status: 'awaiting_ack',
      next_deadline_at: '2026-12-30T10:00:00.000Z',
      next_deadline_rule: 'cpr-6-3-2-acknowledgement',
    });
  });

  it('moves through the reviews and records the bank decision', async () => {
    await sent();
    const tracked = await call('POST', '/api/cases/case-1/tracking-number', {
      tracking_number: 'TRK-77',
    });
    expect(tracked.body.case).toMatchObject({ status: 'first_review', tracking_number: 'TRK-77' });
    expect(tracked.body.case.next_deadline_rule).toBe('annex-d-j019-first-review');

    const decided = await call('POST', '/api/cases/case-1/bank-decision', {
      decided_at: now.toISOString(),
    });
    expect(decided.status).toBe(200);
    const future = await call('POST', '/api/cases/case-1/bank-decision', {
      decided_at: '2027-02-01T00:00:00.000Z',
    });
    expect(future.body.error).toMatchObject({ code: 'invalid_field', field: 'decided_at' });

    const second = await call('POST', '/api/cases/case-1/second-review');
    expect(second.body.case.status).toBe('second_review');
    expect(second.body.draft).toMatchObject({ kind: 'second_review' });
    expect(second.body.draft.subject).toContain('TRK-77');
  });

  it('refuses a step the rules do not allow', async () => {
    const { status, body } = await call('POST', '/api/cases/case-1/tracking-number', {
      tracking_number: 'TRK-77',
    });

    expect(status).toBe(409);
    expect(body.error.code).toBe('transition_not_allowed');
    const decision = await call('POST', '/api/cases/case-1/bank-decision', {
      decided_at: now.toISOString(),
    });
    expect(decision.status).toBe(409);
  });

  it('closes a case when the money arrives, and never reopens it', async () => {
    await sent();
    const closed = await call('POST', '/api/cases/case-1/confirm-credit', {
      credited_at: now.toISOString(),
    });

    expect(closed.body.case).toMatchObject({
      status: 'closed',
      closed_reason: 'credited',
      next_deadline_at: null,
    });
    const again = await call('POST', '/api/cases/case-1/withdraw');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('transition_not_allowed');
  });

  it('lets the user withdraw a case before anything is sent', async () => {
    const { body } = await call('POST', '/api/cases/case-1/withdraw');

    expect(body.case).toMatchObject({ status: 'closed', closed_reason: 'withdrawn' });
    const events = (await call('GET', '/api/cases/case-1')).body.events;
    expect(events.at(-1)).toMatchObject({ type: 'case_withdrawn', actor: 'user' });
  });
});
