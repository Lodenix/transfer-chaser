import { seedUsers } from './auth/seed-users.js';
import { seedCases } from './cases/seed-cases.js';
import { openDatabase } from './db/database.js';

const db = openDatabase(process.env.DATABASE_PATH || './data/chaser.sqlite');
const users = await seedUsers(db, process.env.SEED_PASSWORD ?? '', new Date());
const cases = seedCases(db);
db.close();

console.log(`Saved ${users} test users and ${cases} new sample cases.`);
