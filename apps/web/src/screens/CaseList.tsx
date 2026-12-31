import { useEffect, useState } from 'react';
import { ApiRequestError, api, type CaseSummary } from '../api';
import { bankName, formatDay, formatDueIn, formatMoney, isPast } from '../format';
import { Card, Loading, Notice, StatusBadge } from '../ui';

export function CaseList({ now }: { now: Date }) {
  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .cases()
      .then(({ items }) => setCases(items))
      .catch((caught: unknown) =>
        setError(caught instanceof ApiRequestError ? caught.message : 'Could not load your cases.'),
      );
  }, []);

  if (error) return <Notice>{error}</Notice>;
  if (!cases) return <Loading what="your cases" />;

  const open = cases.filter((c) => c.status !== 'closed');
  // A case still being checked may not have its amount yet.
  const stuck = open.reduce((sum, c) => sum + (c.amount_kobo ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Your cases</h1>
        <a
          href="#/new"
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-black hover:bg-accent/90"
        >
          Add a stuck transfer
        </a>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm text-muted">Money stuck</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight">{formatMoney(stuck)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted">Open cases</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight">{open.length}</p>
        </Card>
      </div>

      {cases.length === 0 ? (
        <Notice tone="muted">
          No cases yet. When a transfer is debited but not received, add it here.
        </Notice>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {cases.map((c) => (
              <li key={c.id}>
                <a
                  href={`#/cases/${encodeURIComponent(c.id)}`}
                  className="flex flex-col gap-3 px-5 py-4 transition hover:bg-white/[0.02] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm text-muted">{c.code}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-1 text-lg font-medium">{formatMoney(c.amount_kobo)}</p>
                    <p className="text-sm text-muted">
                      {bankName(c.sending_bank)} to {bankName(c.receiving_bank)}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    {c.next_action && <p className="text-sm">{c.next_action}</p>}
                    {c.next_deadline_at && (
                      <p
                        className={`text-sm ${isPast(c.next_deadline_at, now) ? 'text-danger' : 'text-muted'}`}
                      >
                        {isPast(c.next_deadline_at, now) ? 'Date missed' : 'Next date'}{' '}
                        {formatDay(c.next_deadline_at)} ({formatDueIn(c.next_deadline_at, now)})
                      </p>
                    )}
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
