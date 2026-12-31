import type { DatabaseSync } from 'node:sqlite';
import { sampleCaseDetails } from './sample-case-details.js';
import { insertCase, insertDraft, insertEvent } from './store.js';

export function seedCases(db: DatabaseSync): number {
  const exists = db.prepare('SELECT 1 FROM cases WHERE id = ?');
  const missing = sampleCaseDetails.filter((detail) => !exists.get(detail.case.id));

  for (const detail of missing) {
    insertCase(db, detail.case);
    detail.events.forEach((event) => insertEvent(db, event));
    detail.drafts.forEach((draft) => insertDraft(db, draft));
  }

  return missing.length;
}
