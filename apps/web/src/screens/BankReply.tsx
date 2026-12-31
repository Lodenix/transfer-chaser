import type { CaseDetail } from '../api';
import { formatDateTime } from '../format';
import { Card } from '../ui';

type Event = CaseDetail['events'][number];

/** What the daily summary asks the user to check next. Wording only: nothing here acts. */
const NEXT_STEP: Record<string, string> = {
  record_tracking_number: 'Check the tracking number below, then add it under the next steps.',
  ask_user_to_check_credit:
    'Check your account. If the money is there, mark the case as money received. Only you can close it.',
  send_info: 'The bank is asking for more details. Read its email and reply from your own email.',
  wait: 'Nothing to do yet. Chaser keeps watching the deadline.',
  none: 'This email does not look like an answer to your complaint.',
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function trackingNumber(data: Event['data']): string | null {
  const field = data?.tracking_number;
  return typeof field === 'object' && field !== null && 'value' in field ? text(field.value) : null;
}

/** The latest bank reply Chaser summarised, shown as a suggestion. */
export function BankReply({ events }: { events: Event[] }) {
  const latest = events
    .filter((event) => event.type === 'reply_summarised')
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!latest) return null;

  const tracking = trackingNumber(latest.data);
  const step = text(latest.data?.suggested_next_step);
  const saysResolved = latest.data?.says_resolved === true;

  return (
    <Card className="space-y-3 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">The bank replied</h2>
        <span className="text-xs text-muted">Summarised {formatDateTime(latest.at)}</span>
      </div>
      <p className="text-sm">{latest.text}</p>
      {tracking && (
        <p className="text-sm">
          Tracking number in the email: <span className="font-mono">{tracking}</span>
        </p>
      )}
      {saysResolved && (
        <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          The bank says this is resolved. That is only its claim: check your account before you
          close the case.
        </p>
      )}
      {step && NEXT_STEP[step] && <p className="text-sm text-muted">{NEXT_STEP[step]}</p>}
      <p className="text-xs text-muted">
        Suggested by Chaser from the bank&apos;s email. It has not changed your case.
      </p>
    </Card>
  );
}
