import { useEffect, useState } from 'react';
import type { CaseSummary } from '../../../server/src/contracts/case';
import { bankName, formatDay, formatDueIn, formatMoney, isPast } from '../format';
import { Card, Loading, Notice, StatusBadge } from '../ui';
import { DemoCaseDetail } from './DemoCaseDetail';
import { fetchDemoCases } from './api';
import { DEMO_DISCLAIMER, FLOW_STEPS, SHOWCASE_SUMMARY } from './data';
import { computeDemoStats } from './stats';

export type DemoPageProps = {
  initialCaseId?: string | null;
  now: Date;
};

/** Public demo page (no login required). Every case and number shown here is simulated. */
export function DemoPage({ initialCaseId = null, now }: DemoPageProps) {
  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialCaseId);
  const [seenInitial, setSeenInitial] = useState<string | null>(initialCaseId);
  const [fromServer, setFromServer] = useState(true);

  if (initialCaseId !== seenInitial) {
    setSeenInitial(initialCaseId);
    setSelectedId(initialCaseId);
  }

  useEffect(() => {
    let active = true;
    fetchDemoCases().then(({ items, fromServer: ok }) => {
      if (!active) return;
      setCases(items);
      setFromServer(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  function openCase(id: string) {
    setSelectedId(id);
    window.location.hash = `#/demo/${encodeURIComponent(id)}`;
  }

  function backToList() {
    setSelectedId(null);
    window.location.hash = '#/demo';
  }

  const stats = computeDemoStats(cases ?? []);
  const statCards: { label: string; value: string }[] = [
    { label: 'Money stuck', value: formatMoney(stats.stuckKobo) },
    { label: 'Open cases', value: String(stats.openCases) },
    { label: 'Ready for CBN', value: String(stats.cbnReadyCases) },
    { label: 'Returned', value: formatMoney(stats.returnedKobo) },
  ];

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="border-b border-line print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <a href="#/demo" className="text-lg font-semibold tracking-tight">
              Chaser<span className="text-accent">.</span>
            </a>
            <span className="rounded-full border border-warn/40 bg-warn/10 px-2.5 py-0.5 text-xs font-medium text-warn">
              Public demo · Simulated
            </span>
          </div>
          <a href="#/" className="text-sm text-muted hover:text-ink">
            Operator log in →
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
        {selectedId ? (
          <DemoCaseDetail id={selectedId} now={now} onBack={backToList} />
        ) : (
          <>
            <section className="space-y-4">
              <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
                Chase failed bank transfers without losing track of the deadline.
              </h1>
              <p className="max-w-2xl text-muted">
                When a transfer is debited but never arrives, this agent runs the complaint for you,
                tracks the bank’s legal deadline and prepares the Central Bank file.
              </p>
              <button
                type="button"
                onClick={() => openCase(SHOWCASE_SUMMARY.id)}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-page hover:bg-accent/90"
              >
                Walk through a full case ({SHOWCASE_SUMMARY.code}) →
              </button>
            </section>

            <section className="grid gap-3 sm:grid-cols-5">
              {FLOW_STEPS.map((item) => (
                <Card key={item.step} className="p-4">
                  <p className="font-mono text-xs text-accent">Step {item.step}</p>
                  <p className="mt-1 text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs text-muted">{item.detail}</p>
                </Card>
              ))}
            </section>

            <section aria-label="Simulated results summary" className="grid gap-4 sm:grid-cols-4">
              {statCards.map((card) => (
                <Card key={card.label} className="p-5">
                  <p className="text-xs text-warn">Simulated</p>
                  <p className="mt-1 text-sm text-muted">{card.label}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight">{card.value}</p>
                </Card>
              ))}
            </section>

            {!fromServer && (
              <Notice tone="muted">
                Showing the built-in simulated walkthrough case while the demo API is offline.
              </Notice>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-medium">Simulated cases</h2>
                <p className="text-xs text-muted">Made-up data only · Select a case to inspect</p>
              </div>
              {cases === null ? (
                <Loading what="simulated cases" />
              ) : (
                <Card>
                  <ul className="divide-y divide-line">
                    {cases.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => openCase(c.id)}
                          className="flex w-full flex-col gap-3 px-5 py-4 text-left transition hover:bg-white/[0.02] sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm text-muted">{c.code}</span>
                              <StatusBadge status={c.status} />
                              <span className="rounded-full border border-warn/40 px-2 py-0.5 text-xs text-warn">
                                Simulated
                              </span>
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
                                className={`text-sm ${
                                  isPast(c.next_deadline_at, now) ? 'text-danger' : 'text-muted'
                                }`}
                              >
                                {isPast(c.next_deadline_at, now) ? 'Date missed' : 'Next date'}{' '}
                                {formatDay(c.next_deadline_at)} (
                                {formatDueIn(c.next_deadline_at, now)})
                              </p>
                            )}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-line print:hidden">
        <div className="mx-auto max-w-5xl px-4 py-6 text-xs text-muted">{DEMO_DISCLAIMER}</div>
      </footer>
    </div>
  );
}
