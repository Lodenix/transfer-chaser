import { type FormEvent, useState } from 'react';
import { ApiRequestError, api, type User } from '../api';
import { Notice } from '../ui';

export function Login({ onLoggedIn }: { onLoggedIn: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await api.logIn(email, password);
      onLoggedIn(user);
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-2xl font-semibold tracking-tight">
            Chaser<span className="text-accent">.</span>
          </p>
          <p className="mt-2 text-sm text-muted">
            Your failed transfers, followed up until the money is back.
          </p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-line bg-surface p-6">
          <label className="block">
            <span className="text-sm text-muted">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-page px-3 py-2 outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="text-sm text-muted">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-page px-3 py-2 outline-none focus:border-accent"
            />
          </label>
          {error && <Notice>{error}</Notice>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-accent px-4 py-2 font-medium text-page transition hover:bg-accent/90 disabled:opacity-60"
          >
            {busy ? 'Logging in...' : 'Log in'}
          </button>
        </form>
        <p className="mt-6 text-center text-xs text-muted">
          Chaser never asks for your PIN, bank password, one-time code or BVN.
        </p>
        <p className="mt-3 text-center text-sm">
          <a href="#/demo" className="text-accent hover:underline">
            See the public demo (made-up cases, no login)
          </a>
        </p>
      </div>
    </main>
  );
}
