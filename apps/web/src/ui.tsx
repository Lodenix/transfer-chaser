import type { ReactNode } from 'react';
import type { CaseStatus } from '../../server/src/contracts/case';
import { STATUS, type Tone } from './format';

const TONE: Record<Tone, string> = {
  neutral: 'border-line text-muted',
  active: 'border-accent/30 bg-accent/10 text-accent',
  warn: 'border-warn/30 bg-warn/10 text-warn',
  done: 'border-line bg-surface text-muted',
};

export function StatusBadge({ status }: { status: CaseStatus }) {
  const { label, tone } = STATUS[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE[tone]}`}
    >
      {label}
    </span>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-surface ${className}`}>
      {children}
    </section>
  );
}

export function Notice({
  children,
  tone = 'danger',
}: {
  children: ReactNode;
  tone?: 'danger' | 'muted';
}) {
  const style =
    tone === 'danger' ? 'border-danger/30 bg-danger/10 text-danger' : 'border-line text-muted';
  return (
    <p
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm ${style}`}
    >
      {children}
    </p>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="py-16 text-center text-sm text-muted">
      Loading {what}...
    </p>
  );
}

const BUTTON = {
  primary: 'bg-accent text-black hover:bg-accent/90',
  secondary: 'border border-line text-ink hover:bg-white/[0.04]',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
};

export function Button({
  children,
  kind = 'primary',
  busy = false,
  type = 'button',
  onClick,
  disabled,
}: {
  children: ReactNode;
  kind?: keyof typeof BUTTON;
  busy?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || disabled}
      className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${BUTTON[kind]}`}
    >
      {busy ? 'Working...' : children}
    </button>
  );
}

/** A labelled form control. Put the input, select or textarea inside. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm text-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const INPUT =
  'w-full rounded-lg border border-line bg-page px-3 py-2 text-sm text-ink outline-none focus:border-accent/60';
