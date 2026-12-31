import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Router } from 'express';
import { createApp } from './app.js';
import { summariseReply } from './ai/letter-drafts/index.js';
import { createConnectorClient } from './connectors.js';
import { openDatabase } from './db/database.js';
import { getMessage } from './inbox/agentmail.js';
import { createSqliteInboxStore } from './inbox/sqlite-store.js';
import { createReplySummariser } from './inbox/summarise.js';
import { createAgentMailWebhookRouter } from './inbox/webhook.js';

const port = Number(process.env.PORT || 3000);
const databasePath = process.env.DATABASE_PATH || './data/chaser.sqlite';
const db = openDatabase(databasePath);

const secret = process.env.AGENTMAIL_WEBHOOK_SECRET?.trim();
const inboxId = process.env.AGENTMAIL_INBOX_ID?.trim();
let agentMailWebhook: Router | undefined;
if (secret && inboxId) {
  const agentmail = createConnectorClient('agentmail');
  agentMailWebhook = createAgentMailWebhookRouter({
    secret,
    inboxId,
    store: createSqliteInboxStore(db),
    fetchMessage: (inbox, messageId) => getMessage(agentmail, inbox, messageId),
    onReply: createReplySummariser({ db, summarise: (email) => summariseReply(email) }),
  });
} else {
  console.log('AgentMail webhook is off: set AGENTMAIL_WEBHOOK_SECRET and AGENTMAIL_INBOX_ID.');
}

// apps/server/dist/index.js -> apps/web/dist
const webDir = fileURLToPath(new URL('../../web/dist', import.meta.url));
if (!existsSync(join(webDir, 'index.html'))) {
  console.log('The web app is not built, so only the API is served: run npm run build.');
}

createApp(db, () => new Date(), {
  agentMailWebhook,
  caseInbox: inboxId || undefined,
  // Next to the database, so the Sprite's disk keeps both.
  evidenceDir: join(dirname(databasePath), 'evidence'),
  webDir: existsSync(join(webDir, 'index.html')) ? webDir : undefined,
}).listen(port, (error) => {
  if (error) throw error;
  console.log(`Chaser server listening on port ${port}`);
});
