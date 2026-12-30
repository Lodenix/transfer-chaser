import { mkdtemp, readdir, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlertExtraction, AlertFile } from '../ai/extract-alert/types.js';
import type { ApiError, CaseDetail } from '../contracts/api.js';
import type { Case } from '../contracts/case.js';
import { createApp } from '../app.js';
import { createSession } from '../auth/sessions.js';
import { openDatabase } from '../db/database.js';

const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(64, 1)]);

type Reply = { case: Case; extraction: AlertExtraction; error: ApiError['error'] };
const json = async <T = Reply>(response: Response) => (await response.json()) as T;

const field = <T>(value: T | null, quote: string | null = null) => ({
  value,
  confidence: value === null ? 0 : 0.95,
  quote,
});

// Made-up alert: the account number and reference are not real.
const readOk: AlertExtraction = {
  fields: {
    amount_kobo: field(2000000, 'NGN 20,000.00'),
    currency: field('NGN' as const, 'NGN'),
    transfer_time: field('2026-12-29T07:30:00.000Z', '29/12/2026 08:30'),
    sending_bank: field('opay' as const, 'OPay'),
    receiving_bank: field('gtbank' as const, 'To: GTBank 0123456789'),
    reference: field(null),
    recipient_last4: field('6789', '6789'),
    transfer_type: field('interbank' as const, 'OPay'),
  },
  rejected: null,
  source_text: 'OPay debit NGN 20,000.00 To: GTBank 0123456789 29/12/2026 08:30',
};

describe('alert upload', () => {
  let db: DatabaseSync;
  let server: Server;
  let base: string;
  let evidenceDir: string;
  let musa: string;
  let ada: string;
  let readAlert: ReturnType<typeof vi.fn<(file: AlertFile, now: Date) => Promise<AlertExtraction>>>;
  const now = new Date('2026-12-29T10:00:00.000Z');

  beforeEach(async () => {
    db = openDatabase(':memory:');
    for (const id of ['user-1', 'user-2']) {
      db.prepare(
        `INSERT INTO users (id, email, name, password_hash, consent_at) VALUES (?, ?, 'Test', 'x', ?)`,
      ).run(id, `${id}@example.com`, now.toISOString());
    }
    musa = `session=${createSession(db, 'user-1', now)}`;
    ada = `session=${createSession(db, 'user-2', now)}`;
    evidenceDir = await mkdtemp(join(tmpdir(), 'chaser-evidence-'));
    readAlert = vi.fn(async () => readOk);

    await new Promise<void>((resolve) => {
      server = createApp(db, () => now, { evidenceDir, readAlert }).listen(0, '127.0.0.1', () =>
        resolve(),
      );
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(evidenceDir, { recursive: true, force: true });
  });

  function upload(bytes: Buffer | null, cookie = musa) {
    const form = new FormData();
    if (bytes) form.append('alert', new Blob([new Uint8Array(bytes)]), 'alert.png');
    return fetch(`${base}/api/cases`, { method: 'POST', headers: { cookie }, body: form });
  }

  it('opens a case to check, keeps the original and hides the full account number', async () => {
    const response = await upload(PNG);
    const body = await json(response);

    expect(response.status).toBe(201);
    expect(body.case).toMatchObject({
      code: 'CH-0001',
      status: 'needs_review',
      amount_kobo: 2000000,
      transfer_type: 'interbank',
      reference: null,
      recipient_last4: '6789',
    });
    expect(body.extraction.source_text).toBe('');
    expect(JSON.stringify(body)).not.toContain('0123456789');
    expect(readAlert).toHaveBeenCalledWith({ bytes: PNG, mime_type: 'image/png' }, now);

    const detail = await json<CaseDetail>(
      await fetch(`${base}/api/cases/${body.case.id}`, { headers: { cookie: musa } }),
    );
    expect(detail.events.map((event) => event.type)).toEqual([
      'alert_uploaded',
      'fields_extracted',
    ]);
    expect(JSON.stringify(detail)).not.toContain('0123456789');

    const alert = await fetch(`${base}/api/cases/${body.case.id}/alert`, {
      headers: { cookie: musa },
    });
    expect(alert.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await alert.arrayBuffer())).toEqual(PNG);
    const theirs = await fetch(`${base}/api/cases/${body.case.id}/alert`, {
      headers: { cookie: ada },
    });
    expect(theirs.status).toBe(404);
  });

  it('numbers cases in order', async () => {
    await upload(PNG);
    const second = await json(await upload(PNG, ada));

    expect(second.case.code).toBe('CH-0002');
  });

  it('refuses and never stores an upload that shows sensitive data', async () => {
    readAlert.mockResolvedValueOnce({
      ...readOk,
      rejected: { reason: 'sensitive_data', detail: 'This upload shows sensitive information.' },
    });
    const response = await upload(PNG);

    expect(response.status).toBe(422);
    expect((await json(response)).error).toMatchObject({ code: 'upload_rejected' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM cases').get()).toEqual({ n: 0 });
    expect(await readdir(evidenceDir)).toEqual([]);
  });

  it('refuses a file that is not an image or PDF without reading it', async () => {
    const response = await upload(Buffer.from('#!/bin/sh\necho not an alert'));

    expect(response.status).toBe(422);
    expect(readAlert).not.toHaveBeenCalled();
  });

  it('asks for a file when none is sent, and a login before anything', async () => {
    const empty = await upload(null);
    expect(empty.status).toBe(400);
    expect((await json(empty)).error).toMatchObject({ field: 'alert' });

    expect((await upload(PNG, 'session=nobody')).status).toBe(401);
  });
});
