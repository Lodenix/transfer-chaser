// Each entry runs once, in order. Never edit one that has been merged: add a new one.
export const migrations: string[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    consent_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE cases (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    owner_id TEXT NOT NULL REFERENCES users (id),
    status TEXT NOT NULL CHECK (status IN (
      'needs_review', 'ready_to_send', 'awaiting_ack', 'first_review',
      'second_review', 'cbn_ready', 'closed'
    )),
    transfer_type TEXT CHECK (transfer_type IN ('interbank', 'same_bank')),
    amount_kobo INTEGER CHECK (amount_kobo > 0),
    currency TEXT NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
    transfer_time TEXT,
    sending_bank TEXT,
    receiving_bank TEXT,
    reference TEXT,
    recipient_last4 TEXT CHECK (length(recipient_last4) = 4),
    tracking_number TEXT,
    next_deadline_at TEXT,
    next_deadline_rule TEXT,
    box_folder_id TEXT,
    opened_at TEXT NOT NULL,
    closed_at TEXT,
    closed_reason TEXT CHECK (closed_reason IN ('credited', 'withdrawn')),
    -- The alert reader can miss a field, so these may be empty until the user confirms.
    CHECK (status IN ('needs_review', 'closed') OR (
      transfer_type IS NOT NULL AND amount_kobo IS NOT NULL AND transfer_time IS NOT NULL
      AND sending_bank IS NOT NULL AND receiving_bank IS NOT NULL AND reference IS NOT NULL
    )),
    CHECK ((status = 'closed') = (closed_reason IS NOT NULL)),
    CHECK ((status = 'closed') = (closed_at IS NOT NULL))
  ) STRICT;

  CREATE INDEX cases_by_owner ON cases (owner_id, status, next_deadline_at);

  CREATE TABLE case_events (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
    at TEXT NOT NULL,
    type TEXT NOT NULL,
    actor TEXT NOT NULL CHECK (actor IN ('user', 'agent', 'bank', 'system')),
    text TEXT NOT NULL,
    evidence_url TEXT,
    data TEXT
  ) STRICT;

  CREATE INDEX case_events_by_case ON case_events (case_id, at);

  CREATE TRIGGER case_events_never_change BEFORE UPDATE ON case_events
  BEGIN
    SELECT RAISE(ABORT, 'case events cannot be edited');
  END;

  CREATE TRIGGER case_events_never_deleted BEFORE DELETE ON case_events
  BEGIN
    SELECT RAISE(ABORT, 'case events cannot be deleted');
  END;

  CREATE TABLE drafts (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL REFERENCES cases (id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('complaint', 'follow_up', 'second_review', 'cbn_file')),
    to_address TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    approved_by TEXT REFERENCES users (id),
    approved_at TEXT
  ) STRICT;

  CREATE INDEX drafts_by_case ON drafts (case_id, created_at);
  `,
  `
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- Webhook event IDs already handled, so an AgentMail retry is not filed twice.
  CREATE TABLE inbox_events (
    event_id TEXT PRIMARY KEY,
    claimed_at TEXT NOT NULL
  ) STRICT;

  -- Every bank email, matched or not. The text is untrusted: shown, never acted on.
  CREATE TABLE inbox_messages (
    message_id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    inbox_id TEXT NOT NULL,
    from_address TEXT NOT NULL,
    subject TEXT NOT NULL,
    text TEXT NOT NULL,
    received_at TEXT NOT NULL,
    attachment_count INTEGER NOT NULL CHECK (attachment_count >= 0),
    case_id TEXT REFERENCES cases (id),
    matched_by TEXT NOT NULL CHECK (matched_by IN ('code', 'reference', 'none')),
    unmatched_reason TEXT,
    CHECK ((matched_by = 'none') = (case_id IS NULL))
  ) STRICT;

  CREATE INDEX inbox_messages_by_case ON inbox_messages (case_id, received_at);
  `,
];
