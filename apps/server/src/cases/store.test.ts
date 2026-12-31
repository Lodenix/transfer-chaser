import { describe, expect, it } from 'vitest';
import { seedUsers } from '../auth/seed-users.js';
import { openDatabase } from '../db/database.js';
import { sampleCaseDetails } from './sample-case-details.js';
import { seedCases } from './seed-cases.js';
import { findCaseDetail, insertEvent, listCases } from './store.js';

async function openSeeded() {
  const db = openDatabase(':memory:');
  await seedUsers(db, 'a-long-test-password', new Date('2026-12-28T08:00:00.000Z'));
  seedCases(db);
  return db;
}

describe('case store', () => {
  it('lists open cases by deadline first, and closed cases last', async () => {
    const db = await openSeeded();

    expect(listCases(db, 'user-1').map((item) => item.code)).toEqual([
      'CH-0001',
      'CH-0002',
      'CH-0003',
    ]);
  });

  it('gives back exactly what was saved', async () => {
    const db = await openSeeded();

    expect(findCaseDetail(db, 'user-1', 'case-1')).toEqual(sampleCaseDetails[0]);
  });

  it("never shows one user another user's cases", async () => {
    const db = await openSeeded();

    expect(listCases(db, 'user-2')).toEqual([]);
    expect(findCaseDetail(db, 'user-2', 'case-1')).toBeNull();
  });

  it('keeps the extra data of an event', async () => {
    const db = await openSeeded();
    insertEvent(db, {
      id: 'event-9',
      case_id: 'case-2',
      at: '2026-12-28T11:00:00.000Z',
      type: 'fields_corrected',
      actor: 'user',
      text: 'Amount corrected',
      evidence_url: null,
      data: { field: 'amount_kobo' },
    });

    expect(findCaseDetail(db, 'user-1', 'case-2')?.events[0]?.data).toEqual({
      field: 'amount_kobo',
    });
  });

  it('can add the sample cases twice without making copies', async () => {
    const db = await openSeeded();

    expect(seedCases(db)).toBe(0);
  });
});
