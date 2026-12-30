import { openDatabase } from './db/database.js';
import { runTick } from './inbox/tick.js';
import { createSqliteTickStore } from './inbox/tick-store.js';

// `npm run tick`: the daily check. A Sprites Automation runs it at 07:00 Lagos time.
// It never sends anything, and running it twice changes nothing the second time.
const db = openDatabase(process.env.DATABASE_PATH || './data/chaser.sqlite');
const now = new Date();
const report = await runTick(createSqliteTickStore(db), now);
db.close();

console.log(
  `[tick] ${now.toISOString()}: checked ${report.checked}, changed ${report.changed}, failed ${report.failed.length}`,
);
if (report.failed.length > 0) {
  console.log(`[tick] failed cases: ${report.failed.join(', ')}`);
  process.exitCode = 1;
}
