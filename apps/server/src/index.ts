import { createApp } from './app.js';
import { openDatabase } from './db/database.js';

const port = Number(process.env.PORT || 3000);
const db = openDatabase(process.env.DATABASE_PATH || './data/chaser.sqlite');

createApp(db).listen(port, (error) => {
  if (error) throw error;
  console.log(`Chaser server listening on port ${port}`);
});
