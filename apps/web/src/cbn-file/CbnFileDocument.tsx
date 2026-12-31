import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ACTOR, formatDateTime } from '../format';
import { StatusBadge } from '../ui';
import { LETTER_KIND, cbnFileText, transferFacts, type CbnFile } from './build';

// On paper the dark theme turns into black on white, and the buttons disappear.
const MUTED = 'text-muted print:text-neutral-600';
const BUTTON =
  'min-h-9 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent hover:text-accent';

function When({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-line pt-6 print:border-neutral-300">
      <h2 className="font-medium">{title}</h2>
      {children}
    </section>
  );
}

/** Copies the file as text. The message sits outside the button so screen readers announce it. */
function CopyButton({ text }: { text: string }) {
  const [message, setMessage] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const last = useRef('');

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    let next: string;
    try {
      await navigator.clipboard.writeText(text);
      next = 'Copied';
    } catch {
      next = 'Could not copy. Select the text and copy it yourself.';
    }
    // VoiceOver skips a message identical to the last one, so make a repeat differ.
    if (next === last.current) next += '\u00A0';
    last.current = next;
    window.clearTimeout(timer.current);
    setMessage(next);
    timer.current = window.setTimeout(() => setMessage(''), 2500);
  }

  return (
    <>
      <button type="button" className={BUTTON} onClick={() => void copy()}>
        Copy as text
      </button>
      <span role="status" className={`text-sm ${MUTED}`}>
        {message}
      </span>
    </>
  );
}

/** The CBN escalation file, ready to print. Used by the case screen and the public demo. */
export function CbnFileDocument({ file, backHref }: { file: CbnFile; backHref?: string }) {
  const c = file.case;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        {backHref && (
          <a href={backHref} className="mr-auto text-sm text-muted hover:text-ink">
            ← Back to the case
          </a>
        )}
        <button type="button" className={BUTTON} onClick={() => window.print()}>
          Print or save as PDF
        </button>
        <CopyButton text={cbnFileText(file)} />
      </div>

      <article className="space-y-6 rounded-xl border border-line bg-surface p-6 print:rounded-none print:border-0 print:bg-white print:p-0 print:text-black">
        <header className="space-y-2">
          <p className={`text-sm ${MUTED}`}>CBN escalation file</p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold">{c.code}</h1>
            <StatusBadge status={c.status} />
            {file.simulated && (
              <span className="rounded-full border border-warn/40 px-2.5 py-0.5 text-xs font-medium text-warn print:border-black print:text-black">
                Simulated
              </span>
            )}
          </div>
          <p className={`text-sm ${MUTED}`}>
            Prepared <When iso={file.generated_at} /> (Lagos time)
          </p>
          {!file.ready && (
            <p className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn print:border-black print:bg-white print:text-black">
              Preview. This file is not ready to send to the CBN yet.
            </p>
          )}
        </header>

        <Section title="Why this goes to the CBN">
          <p className="text-sm">{file.basis}</p>
          {file.missed.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {file.missed.map((m) => (
                <li key={`${m.source}-${m.due_at}`}>
                  Missed: {m.source}, due <When iso={m.due_at} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="The transfer">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
            {transferFacts(c).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className={MUTED}>{label}</dt>
                <dd className="break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Timeline (Lagos time)">
          {file.timeline.length === 0 ? (
            <p className={`text-sm ${MUTED}`}>Nothing has been recorded on this case yet.</p>
          ) : (
            <ol className="space-y-3 text-sm">
              {file.timeline.map((e) => (
                <li key={e.id} className="grid gap-1 sm:grid-cols-[11rem_1fr]">
                  <span className={MUTED}>
                    <When iso={e.at} />
                  </span>
                  <span>
                    <span className="font-medium">{ACTOR[e.actor]}:</span> {e.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section title="Letters">
          {file.letters.length === 0 ? (
            <p className={`text-sm ${MUTED}`}>No letters have been written yet.</p>
          ) : (
            file.letters.map((d) => (
              <article
                key={d.id}
                className="break-inside-avoid space-y-1 rounded-lg border border-line p-4 text-sm print:border-neutral-300"
              >
                <p className="font-medium">
                  {LETTER_KIND[d.kind]}
                  <span className={`font-normal ${MUTED}`}>
                    {' · '}
                    {d.approved_at ? (
                      <>
                        approved <When iso={d.approved_at} />
                      </>
                    ) : (
                      'not approved yet'
                    )}
                  </span>
                </p>
                <p className={MUTED}>To: {d.to_address || 'No checked address for this bank'}</p>
                <p className={MUTED}>Subject: {d.subject}</p>
                <p className="pt-2 whitespace-pre-line">{d.body}</p>
              </article>
            ))
          )}
        </Section>

        <Section title="Evidence">
          {file.evidence.length === 0 ? (
            <p className={`text-sm ${MUTED}`}>No evidence has been recorded yet.</p>
          ) : (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {file.evidence.map((item) => (
                <li key={`${item.label}-${item.at ?? ''}`}>
                  {item.url ? (
                    <a href={item.url} className="text-accent underline print:text-black">
                      {item.label}
                    </a>
                  ) : (
                    item.label
                  )}
                  {item.at && (
                    <span className={MUTED}>
                      {', '}
                      <When iso={item.at} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Rules this file relies on">
          <ul className="space-y-2 text-sm">
            {file.rules.map((r) => (
              <li key={r.id}>
                <span className="font-medium">{r.source}</span>
                <span className={MUTED}>
                  {' '}
                  ({r.limit}). {r.meaning}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <footer className={`border-t border-line pt-4 text-xs ${MUTED} print:border-neutral-300`}>
          {file.disclaimer}
        </footer>
      </article>
    </div>
  );
}
