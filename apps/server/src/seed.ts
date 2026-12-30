import { seedUsers } from './auth/seed-users.js';
import { openDatabase } from './db/database.js';

const db = openDatabase(process.env.DATABASE_PATH || './data/chaser.sqlite');
const count = await seedUsers(db, process.env.SEED_PASSWORD ?? '', new Date());
db.close();

console.log(`Saved ${count} test users.`);
