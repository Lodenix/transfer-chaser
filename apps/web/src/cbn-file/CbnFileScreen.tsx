import { useEffect, useState } from 'react';
import { ApiRequestError, api } from '../api';
import { Loading, Notice } from '../ui';
import { buildCbnFile, parseCbnFileResponse, type CbnFile } from './build';
import { CbnFileDocument } from './CbnFileDocument';

/**
 * Asks the server for the file first. The server does not build it yet (GET /cbn-file is in the
 * contract but not written), so until then the file is built here from the case record.
 */
async function loadCbnFile(id: string, now: Date): Promise<CbnFile> {
  const path = `/api/cases/${encodeURIComponent(id)}`;
  const response = await fetch(`${path}/cbn-file`, { credentials: 'same-origin' }).catch(
    () => null,
  );
  if (response?.status === 401) {
    throw new ApiRequestError(
      401,
      'unauthenticated',
      'You are logged out. Log in to see this file.',
    );
  }
  if (response?.ok) {
    const file = parseCbnFileResponse(await response.json().catch(() => null));
    if (file) return file;
  }
  const detail = await api.case(id);
  return buildCbnFile(detail, now, { alertUrl: `${path}/alert` });
}

/** The CBN file for one of the logged-in user's cases, for the route `#/cases/:id/cbn-file`. */
export function CbnFileScreen({ id, now }: { id: string; now: Date }) {
  const [file, setFile] = useState<CbnFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    loadCbnFile(id, now).then(
      (loaded) => {
        if (current) setFile(loaded);
      },
      (caught: unknown) => {
        if (!current) return;
        setError(
          caught instanceof ApiRequestError
            ? caught.message
            : 'We could not load the CBN file. Check your connection and try again.',
        );
      },
    );
    return () => {
      current = false;
    };
  }, [id, now]);

  if (error) return <Notice>{error}</Notice>;
  if (!file) return <Loading what="the CBN file" />;
  return <CbnFileDocument file={file} backHref={`#/cases/${encodeURIComponent(id)}`} />;
}
