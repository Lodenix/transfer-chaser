import { useState } from 'react';
import { ApiRequestError } from './api';

/** Runs one server action at a time and keeps its error in words the user can act on. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (caught: unknown) {
      setError(caught instanceof ApiRequestError ? caught.message : 'Something went wrong.');
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}
