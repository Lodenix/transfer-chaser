import { useEffect, useState } from 'react';
import type { CaseDetail } from '../../../server/src/contracts/api';
import { CbnFileDocument } from '../cbn-file/CbnFileDocument';
import { buildCbnFile } from '../cbn-file/build';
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
import { fetchDemoCaseDetail } from './api';

type Quote = { field: string; value: string; quote: string; confidence: number };

function extractedQuotes(detail: CaseDetail): Quote[] {
  const event = detail.events.find((item) => item.type === 'fields_extracted');
  const raw = event?.data?.quotes;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (q): q is Quote =>
      typeof q === 'object' &&
      q !== null &&
      typeof q.field === 'string' &&
      typeof q.value === 'string' &&
      typeof q.quote === 'string' &&
      typeof q.confidence === 'number',
  );
}

/** Read-only view of one simulated case, with direct access to its Stage 1 CBN file view. */
export function DemoCaseDetail({ id, now, onBack }: { id: string; now: Date; onBack: () => void }) {
  const [detail, setDetail] = useState<CaseDetail | null | undefined>(undefined);
  const [tab, setTab] = useState<'overview' | 'cbn'>('overview');

  useEffect(() => {
    let active = true;
    fetchDemoCaseDetail(id).then((loaded) => {
      if (active) setDetail(loaded);
    });
    return () => {
      active = false;
    };
  }, [id]);

  if (detail === undefined) return <Loading what="the simulated case" />;
  if (detail === null) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="text-sm text-muted hover:text-ink">
          ← Back to all demo cases
        </button>
        <Notice>We could not find that simulated case. Pick another one from the demo list.</Notice>
      </div>
    );
  }

  const c = detail.case;
  const quotes = extractedQuotes(detail);
  const events = [...detail.events].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const cbnFile = buildCbnFile(detail, now, { simulated: true });

  const facts: [string, string][] = [
    ['Amount', formatMoney(c.amount_kobo)],
    ['From', bankName(c.sending_bank)],
    ['To', `${bankName(c.receiving_bank)}, ${maskAccount(c.recipient_last4)}`],
    ['Sent', `${formatDateTime(c.transfer_time)} (Lagos)`],
    ['Reference', c.reference],
    ['Bank tracking number', c.tracking_number ?? 'Not given yet'],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button type="button" onClick={onBack} className="text-sm text-muted hover:text-ink">
          ← All simulated cases
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`rounded-lg border px-3 py-1.5 text-sm ${
              tab === 'overview'
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-line text-muted hover:text-ink'
            }`}
          >
            Case overview
          </button>
          <button
            type="button"
            onClick={() => setTab('cbn')}
            className={`rounded-lg border px-3 py-1.5 text-sm ${
              tab === 'cbn'
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-line text-muted hover:text-ink'
            }`}
          >
            CBN escalation file
          </button>
        </div>
      </div>

      {tab === 'cbn' ? (
        <CbnFileDocument file={cbnFile} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold">{c.code}</h1>
            <StatusBadge status={c.status} />
            <span className="rounded-full border border-warn/40 px-2.5 py-0.5 text-xs font-medium text-warn">
              Simulated
            </span>
          </div>

          {c.status === 'cbn_ready' && (
            <Card className="flex flex-col gap-3 border-accent/40 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-medium">The bank ran out of time (simulated clock).</p>
                <p className="text-sm text-muted">
                  Open the printable CBN file with every date, rule citation and letter in order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('cbn')}
                className="shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-page hover:bg-accent/90"
              >
                Open CBN file
              </button>
            </Card>
          )}

          {c.next_deadline_at && (
            <Card
              className={`p-5 ${isPast(c.next_deadline_at, now) ? 'border-danger/40' : 'border-accent/30'}`}
            >
              <p className="text-sm text-muted">
                {isPast(c.next_deadline_at, now)
                  ? 'Deadline passed (simulated clock)'
                  : 'Next date the bank must meet'}
              </p>
              <p className="mt-1 text-xl font-medium">
                <time dateTime={c.next_deadline_at}>{formatDateTime(c.next_deadline_at)}</time>{' '}
                <span className={isPast(c.next_deadline_at, now) ? 'text-danger' : 'text-muted'}>
                  ({formatDueIn(c.next_deadline_at, now)})
                </span>
              </p>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
            <div className="space-y-6">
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

              {quotes.length > 0 && (
                <Card className="p-5">
                  <h2 className="mb-3 font-medium">What Chaser read (with proof)</h2>
                  <ul className="space-y-3 text-sm">
                    {quotes.map((item) => (
                      <li key={item.field} className="rounded-lg border border-line p-3">
                        <div className="flex justify-between gap-2">
                          <span className="text-muted">{item.field}</span>
                          <span className="text-xs text-accent">
                            {Math.round(item.confidence * 100)}% confident
                          </span>
                        </div>
                        <p className="mt-1 font-medium">{item.value}</p>
                        <p className="mt-1 font-mono text-xs text-muted">“{item.quote}”</p>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>

            <Card className="p-5">
              <h2 className="mb-4 font-medium">Timeline (oldest first)</h2>
              {events.length === 0 ? (
                <p className="text-sm text-muted">No events recorded on this simulated case yet.</p>
              ) : (
                <ol className="relative space-y-5 border-l border-line pl-5">
                  {events.map((event) => (
                    <li key={event.id} className="relative">
                      <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-accent" />
                      <p className="text-sm">{event.text}</p>
                      <p className="text-xs text-muted">
                        {ACTOR[event.actor]} ·{' '}
                        <time dateTime={event.at}>{formatDateTime(event.at)}</time>
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <Notice tone="muted">
            Only the user can close a case. A bank email saying “resolved” is shown as a suggestion,
            never acted on automatically.
          </Notice>

          {detail.drafts.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-4 font-medium">Letters</h2>
              <ul className="space-y-4">
                {detail.drafts.map((draft) => (
                  <li key={draft.id} className="rounded-lg border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{draft.subject}</p>
                      <span className="text-xs text-muted">
                        {draft.approved_at ? (
                          <>
                            Approved{' '}
                            <time dateTime={draft.approved_at}>
                              {formatDateTime(draft.approved_at)}
                            </time>
                          </>
                        ) : (
                          'Waiting for approval'
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">To {draft.to_address}</p>
                    <p className="mt-3 text-sm whitespace-pre-line text-ink/90">{draft.body}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
