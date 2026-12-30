import { useState } from 'react';
import { api, type Draft, type SendInstructions } from '../api';
import { formatDateTime } from '../format';
import { Button, Card, INPUT, Notice } from '../ui';
import { useAction } from '../useAction';

const KIND: Record<Draft['kind'], string> = {
  complaint: 'Complaint',
  follow_up: 'Follow-up',
  second_review: 'Second review request',
  cbn_file: 'CBN file',
};

function mailto(send: SendInstructions): string {
  const query = new URLSearchParams({ cc: send.cc, subject: send.subject, body: send.body });
  // URLSearchParams writes spaces as "+", which mail apps show literally.
  return `mailto:${send.to}?${query.toString().replace(/\+/g, '%20')}`;
}

function Copy({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="truncate text-sm">{text}</p>
      </div>
      <button
        type="button"
        className="shrink-0 text-xs text-accent hover:underline"
        onClick={() => {
          void navigator.clipboard.writeText(text).then(() => setCopied(true));
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/** How to send an approved letter from the user's own email. Chaser never sends it. */
function SendBox({ send }: { send: SendInstructions }) {
  return (
    <div className="mt-4 space-y-2 rounded-lg border border-accent/30 bg-accent/5 p-4">
      <p className="text-sm font-medium">Send it from your own email</p>
      <p className="text-xs text-muted">
        Use the email address your bank has for you. Keep the copy to Chaser, so the bank's reply
        reaches this case.
      </p>
      <Copy label="To" text={send.to} />
      <Copy label="Copy (Cc)" text={send.cc} />
      <Copy label="Subject" text={send.subject} />
      <Copy label="Letter" text={send.body} />
      <a
        href={mailto(send)}
        className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-black"
      >
        Open in my email app
      </a>
    </div>
  );
}

function Letter({ draft, onChanged }: { draft: Draft; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(draft.body);
  const [send, setSend] = useState<SendInstructions | null>(null);
  const { busy, error, run } = useAction();

  async function saveEdit() {
    const saved = await run(() => api.editDraft(draft.id, body));
    if (saved) {
      setEditing(false);
      onChanged();
    }
  }

  async function approve() {
    const approved = await run(() => api.approveDraft(draft.id));
    if (approved) {
      setSend(approved.send);
      onChanged();
    }
  }

  return (
    <li className="rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          <span className="text-muted">{KIND[draft.kind]}: </span>
          {draft.subject}
        </p>
        <span className="text-xs text-muted">
          {draft.approved_at ? `Approved ${formatDateTime(draft.approved_at)}` : 'Waiting for you'}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">
        To {draft.to_address || 'the bank (we have not checked its complaint address yet)'}
      </p>

      {editing ? (
        <textarea
          className={`${INPUT} mt-3 h-72 font-mono`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      ) : (
        <p className="mt-3 text-sm whitespace-pre-line text-ink/90">{draft.body}</p>
      )}

      {error && (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {!draft.approved_at && editing && (
          <>
            <Button busy={busy} onClick={() => void saveEdit()}>
              Save the letter
            </Button>
            <Button kind="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </>
        )}
        {!draft.approved_at && !editing && (
          <>
            <Button busy={busy} onClick={() => void approve()}>
              Approve this letter
            </Button>
            <Button kind="secondary" onClick={() => setEditing(true)}>
              Change the wording
            </Button>
          </>
        )}
        {draft.approved_at && !send && (
          <Button kind="secondary" busy={busy} onClick={() => void approve()}>
            Show how to send it
          </Button>
        )}
      </div>

      {send && <SendBox send={send} />}
    </li>
  );
}

export function Letters({ drafts, onChanged }: { drafts: Draft[]; onChanged: () => void }) {
  if (drafts.length === 0) return null;
  const newestFirst = [...drafts].reverse();
  return (
    <Card className="p-5">
      <h2 className="mb-4 font-medium">Letters</h2>
      <ul className="space-y-4">
        {newestFirst.map((draft) => (
          <Letter key={draft.id} draft={draft} onChanged={onChanged} />
        ))}
      </ul>
    </Card>
  );
}
