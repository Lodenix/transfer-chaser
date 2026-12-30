import { describe, expect, it } from 'vitest';
import { BANKS } from './banks.js';
import { BANK_IDS } from './contracts/bank.js';

describe('checked bank list', () => {
  it('has every bank in the contract, under its own id', () => {
    expect(Object.keys(BANKS).sort()).toEqual([...BANK_IDS].sort());
    for (const [id, bank] of Object.entries(BANKS)) expect(bank.id).toBe(id);
  });

  it('never has an address without the official page and date it was checked on', () => {
    for (const bank of Object.values(BANKS)) {
      if (bank.complaint_email === null) {
        expect(bank.source_url).toBeNull();
        continue;
      }
      expect(bank.complaint_email).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/);
      expect(bank.source_url).toMatch(/^https:\/\//);
      expect(bank.checked_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
