import { useState, type FormEvent } from 'react';
import { api, type BankId, type CaseCorrection, type CaseDetail } from '../api';
import { BANK_OPTIONS, fromLagosInput, nairaInput, parseNaira, toLagosInput } from '../format';
import { Button, Card, Field, INPUT, Notice } from '../ui';
import { useAction } from '../useAction';

type Evidence = { value: unknown; confidence: number; quote: string | null };

// Below this, the reader was unsure and the field is flagged for a closer look.
const SURE = 0.8;

/** Where each value came from, as the alert reader recorded it on the timeline. */
function evidenceFrom(detail: CaseDetail): Record<string, Evidence> {
  const read = detail.events.find((event) => event.type === 'fields_extracted');
  const fields = read?.data?.fields;
  return fields && typeof fields === 'object' ? (fields as Record<string, Evidence>) : {};
}

function Source({ evidence }: { evidence?: Evidence }) {
  if (!evidence || evidence.value === null) {
    return <span className="text-warn">Not found on the alert. Type it in.</span>;
  }
  return (
    <span className={evidence.confidence < SURE ? 'text-warn' : undefined}>
      {evidence.confidence < SURE && 'Check this. '}
      {evidence.quote ? `Read from "${evidence.quote}"` : 'Read from the alert'}
    </span>
  );
}

export function ReviewDetails({ detail, onSaved }: { detail: CaseDetail; onSaved: () => void }) {
  const c = detail.case;
  const evidence = evidenceFrom(detail);
  const upload = detail.events.find((event) => event.type === 'alert_uploaded');
  const isPdf = String(upload?.data?.file ?? '').endsWith('.pdf');
  const [amount, setAmount] = useState(nairaInput(c.amount_kobo));
  const [time, setTime] = useState(toLagosInput(c.transfer_time));
  const [sending, setSending] = useState<BankId | ''>(c.sending_bank ?? '');
  const [receiving, setReceiving] = useState<BankId | ''>(c.receiving_bank ?? '');
  const [reference, setReference] = useState(c.reference ?? '');
  const [last4, setLast4] = useState(c.recipient_last4 ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  /** Only the fields the user changed, checked before they leave the page. */
  function changes(): CaseCorrection | null {
    const fields: CaseCorrection = {};
    const kobo = amount ? parseNaira(amount) : null;
    if (amount && kobo === null) return fail('Enter the amount in naira, such as 20000.00.');
    if (kobo !== null && kobo !== c.amount_kobo) fields.amount_kobo = kobo;
    if (time && time !== toLagosInput(c.transfer_time)) fields.transfer_time = fromLagosInput(time);
    if (sending && sending !== c.sending_bank) fields.sending_bank = sending;
    if (receiving && receiving !== c.receiving_bank) fields.receiving_bank = receiving;
    if (reference.trim() && reference.trim() !== c.reference) fields.reference = reference.trim();
    if (last4 && !/^\d{4}$/.test(last4)) return fail('Enter only the last 4 digits.');
    if ((last4 || null) !== c.recipient_last4) fields.recipient_last4 = last4 || null;
    setProblem(null);
    return fields;
  }

  function fail(message: string): null {
    setProblem(message);
    return null;
  }

  async function save(confirm: boolean) {
    const fields = changes();
    if (!fields) return;
    const done = await run(async () => {
      if (Object.keys(fields).length > 0) await api.correct(c.id, fields);
      if (confirm) await api.confirm(c.id);
      return true;
    });
    if (done) onSaved();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(true);
  }

  return (
    <Card className="p-5">
      <h2 className="font-medium">Check the details</h2>
      <p className="mt-1 mb-5 text-sm text-muted">
        Chaser read these from your alert. Fix anything wrong. The complaint uses exactly what you
        confirm here.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₦)" hint={<Source evidence={evidence.amount_kobo} />}>
            <input
              className={INPUT}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Date and time (Lagos)" hint={<Source evidence={evidence.transfer_time} />}>
            <input
              className={INPUT}
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </Field>
          <Field label="Your bank (sent from)" hint={<Source evidence={evidence.sending_bank} />}>
            <select
              className={INPUT}
              value={sending}
              onChange={(e) => setSending(e.target.value as BankId)}
            >
              <option value="">Choose a bank</option>
              {BANK_OPTIONS.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Receiving bank" hint={<Source evidence={evidence.receiving_bank} />}>
            <select
              className={INPUT}
              value={receiving}
              onChange={(e) => setReceiving(e.target.value as BankId)}
            >
              <option value="">Choose a bank</option>
              {BANK_OPTIONS.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reference or session ID" hint={<Source evidence={evidence.reference} />}>
            <input
              className={INPUT}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <Field
            label="Recipient account, last 4 digits"
            hint={<Source evidence={evidence.recipient_last4} />}
          >
            <input
              className={INPUT}
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
            />
          </Field>

          <div className="space-y-3 sm:col-span-2">
            {(problem ?? error) && <Notice>{problem ?? error}</Notice>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" busy={busy}>
                These are correct, write the complaint
              </Button>
              <Button kind="secondary" busy={busy} onClick={() => void save(false)}>
                Save for later
              </Button>
            </div>
          </div>
        </form>

        <figure className="space-y-2">
          {isPdf ? (
            <a
              href={api.alertUrl(c.id)}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-accent"
            >
              Open the PDF you uploaded
            </a>
          ) : (
            <img
              src={api.alertUrl(c.id)}
              alt="The alert you uploaded"
              className="w-full rounded-lg border border-line"
            />
          )}
          <figcaption className="text-xs text-muted">The alert you uploaded</figcaption>
        </figure>
      </div>
    </Card>
  );
}
