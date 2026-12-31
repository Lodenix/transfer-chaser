import { useState, type ReactNode } from 'react';
import { api, type Case } from '../api';
import { fromLagosInput, toLagosInput } from '../format';
import { Button, Card, Field, INPUT, Notice } from '../ui';
import { useAction } from '../useAction';

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </div>
  );
}

/** A Lagos date and time box that starts at "now". */
function useTimeInput(now: Date) {
  const [value, setValue] = useState(toLagosInput(now.toISOString()));
  const input = (
    <input
      className={INPUT}
      type="datetime-local"
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  );
  return { iso: () => fromLagosInput(value), input, empty: value === '' };
}

/** The steps the user can take next, for the case's status. The server checks every one. */
export function CaseActions({ c, now, onDone }: { c: Case; now: Date; onDone: () => void }) {
  const sentAt = useTimeInput(now);
  const decidedAt = useTimeInput(now);
  const creditedAt = useTimeInput(now);
  const [tracking, setTracking] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const { busy, error, run } = useAction();

  async function act(action: () => Promise<unknown>) {
    if (await run(action)) onDone();
  }

  if (c.status === 'closed' || c.status === 'needs_review') return null;

  return (
    <Card className="space-y-6 p-5">
      <h2 className="font-medium">What happened next?</h2>

      {c.status === 'ready_to_send' && (
        <Step title="I sent the complaint">
          <p className="text-sm text-muted">
            Approve the letter below and send it from your email first. The bank's 24 hours start
            from when you sent it.
          </p>
          <Field label="When you sent it (Lagos time)">{sentAt.input}</Field>
          <Button busy={busy} onClick={() => void act(() => api.markSent(c.id, sentAt.iso()))}>
            Mark the complaint as sent
          </Button>
        </Step>
      )}

      {c.status === 'awaiting_ack' && (
        <Step title="The bank gave me a tracking number">
          <Field label="Tracking number">
            <input
              className={INPUT}
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
            />
          </Field>
          <Button
            busy={busy}
            disabled={!tracking.trim()}
            onClick={() => void act(() => api.trackingNumber(c.id, tracking.trim()))}
          >
            Save the tracking number
          </Button>
        </Step>
      )}

      {(c.status === 'first_review' || c.status === 'second_review') && (
        <Step title="The bank gave its decision">
          <p className="text-sm text-muted">
            Only you record this. A bank email that sounds like a decision does not count until you
            confirm it.
          </p>
          <Field label="Date of the decision (Lagos time)">{decidedAt.input}</Field>
          <Button
            kind="secondary"
            busy={busy}
            onClick={() => void act(() => api.bankDecision(c.id, decidedAt.iso()))}
          >
            Record the decision date
          </Button>
        </Step>
      )}

      {c.status === 'first_review' && (
        <Step title="The bank refused, or did not decide in time">
          <Button busy={busy} onClick={() => void act(() => api.secondReview(c.id))}>
            Ask for a second review
          </Button>
        </Step>
      )}

      {c.status === 'cbn_ready' && (
        <Notice tone="muted">
          The bank ran out of time. Your CBN file lists every date and letter, ready for you to send
          to the CBN.{' '}
          <a
            href={`#/cases/${encodeURIComponent(c.id)}/cbn-file`}
            className="text-accent underline"
          >
            View the CBN file
          </a>
        </Notice>
      )}

      <div className="grid gap-6 border-t border-line pt-6 sm:grid-cols-2">
        <Step title="The money arrived">
          <Field label="When it arrived (Lagos time)">{creditedAt.input}</Field>
          <Button
            kind="secondary"
            busy={busy}
            onClick={() => void act(() => api.confirmCredit(c.id, creditedAt.iso()))}
          >
            Close the case: money received
          </Button>
        </Step>
        <Step title="Stop chasing">
          <p className="text-sm text-muted">Withdraw the case. It cannot be opened again.</p>
          {withdrawing ? (
            <div className="flex gap-3">
              <Button kind="danger" busy={busy} onClick={() => void act(() => api.withdraw(c.id))}>
                Yes, withdraw it
              </Button>
              <Button kind="secondary" onClick={() => setWithdrawing(false)}>
                Keep it open
              </Button>
            </div>
          ) : (
            <Button kind="danger" onClick={() => setWithdrawing(true)}>
              Withdraw the case
            </Button>
          )}
        </Step>
      </div>

      {error && <Notice>{error}</Notice>}
    </Card>
  );
}
