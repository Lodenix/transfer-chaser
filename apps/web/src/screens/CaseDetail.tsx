import { useEffect, useState } from 'react';
import { ApiRequestError, api, type CaseDetail as Detail } from '../api';
import {
  ACTOR,
  bankName,
  formatDateTime,
  formatDueIn,
  formatMoney,
  isPast,
  maskAccount,
} from '../format';
import { Card, Loading, Notice, StatusBadge } from '../ui';

export function CaseDetail({ id, now }: { id: string; now: Date }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .case(id)
      .then(setDetail)
      .catch((caught: unknown) =>
        setError(caught instanceof ApiRequestError ? caught.message : 'Could not load this case.'),
      );
  }, [id]);

  if (error) return <Notice>{error}</Notice>;
  if (!detail) return <Loading what="the case" />;

  const c = detail.case;
  const facts: [string, string][] = [
    ['Amount', formatMoney(c.amount_kobo)],
    ['From', bankName(c.sending_bank)],
    ['To', `${bankName(c.receiving_bank)}, ${maskAccount(c.recipient_last4)}`],
    ['Sent', formatDateTime(c.transfer_time)],
    ['Reference', c.reference],
    ['Bank tracking number', c.tracking_number ?? 'Not given yet'],
  ];
  const events = [...detail.events].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="space-y-6">
      <a href="#/" className="text-sm text-muted hover:text-ink">
        ← All cases
      </a>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold">{c.code}</h1>
        <StatusBadge status={c.status} />
      </div>

      {c.next_deadline_at && (
        <Card
          className={`p-5 ${isPast(c.next_deadline_at, now) ? 'border-danger/40' : 'border-accent/30'}`}
        >
          <p className="text-sm text-muted">
            {isPast(c.next_deadline_at, now)
              ? 'The bank missed this date. The daily check will prepare the next step.'
              : 'Next date the bank must meet'}
          </p>
          <p className="mt-1 text-xl font-medium">
            {formatDateTime(c.next_deadline_at)}{' '}
            <span className={isPast(c.next_deadline_at, now) ? 'text-danger' : 'text-muted'}>
              ({formatDueIn(c.next_deadline_at, now)})
            </span>
          </p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="p-5">
          <h2 className="mb-4 font-medium">Transfer</h2>
          <dl className="space-y-3">
            {facts.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 text-sm">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 font-medium">Timeline</h2>
          {events.length === 0 ? (
            <p className="text-sm text-muted">Nothing has happened on this case yet.</p>
          ) : (
            <ol className="relative space-y-5 border-l border-line pl-5">
              {events.map((event) => (
                <li key={event.id} className="relative">
                  <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-accent" />
                  <p className="text-sm">{event.text}</p>
                  <p className="text-xs text-muted">
                    {ACTOR[event.actor]} · {formatDateTime(event.at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {detail.drafts.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-4 font-medium">Letters</h2>
          <ul className="space-y-4">
            {detail.drafts.map((draft) => (
              <li key={draft.id} className="rounded-lg border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{draft.subject}</p>
                  <span className="text-xs text-muted">
                    {draft.approved_at
                      ? `Approved ${formatDateTime(draft.approved_at)}`
                      : 'Waiting for you'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">To {draft.to_address}</p>
                <p className="mt-3 text-sm whitespace-pre-line text-ink/90">{draft.body}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
