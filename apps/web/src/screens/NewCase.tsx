import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { Button, Card, Notice } from '../ui';
import { useAction } from '../useAction';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,application/pdf';
const MAX_BYTES = 10 * 1024 * 1024;

export function NewCase() {
  const [file, setFile] = useState<File | null>(null);
  const [tooBig, setTooBig] = useState(false);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    const result = await run(() => api.upload(file));
    if (result) window.location.hash = `#/cases/${encodeURIComponent(result.case.id)}`;
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <a href="#/" className="text-sm text-muted hover:text-ink">
        ← All cases
      </a>
      <div>
        <h1 className="text-2xl font-semibold">Add a stuck transfer</h1>
        <p className="mt-1 text-sm text-muted">
          Upload the debit alert or receipt. Chaser reads it, then you check every detail.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={submit} className="space-y-4">
          <label className="block cursor-pointer rounded-lg border border-dashed border-line p-6 text-center hover:border-accent/50">
            <input
              type="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                setTooBig(chosen !== null && chosen.size > MAX_BYTES);
                setFile(chosen);
              }}
            />
            <span className="block text-sm">
              {file ? file.name : 'Choose a photo, screenshot or PDF'}
            </span>
            <span className="mt-1 block text-xs text-muted">
              JPG, PNG, WebP, HEIC or PDF, up to 10 MB
            </span>
          </label>

          <Notice tone="muted">
            Crop out your PIN, BVN, card number and any one-time code before you upload. Chaser
            refuses an image that shows one.
          </Notice>

          {tooBig && <Notice>This file is over 10 MB. Upload a smaller one.</Notice>}
          {error && <Notice>{error}</Notice>}

          <Button type="submit" busy={busy} disabled={!file || tooBig}>
            Read the alert
          </Button>
        </form>
      </Card>
    </div>
  );
}
