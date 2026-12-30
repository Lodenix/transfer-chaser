import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AlertExtraction, AlertFile } from '../ai/extract-alert/types.js';

type MimeType = AlertFile['mime_type'];

const EXTENSION: Record<MimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
};

/**
 * The file type from its first bytes. The name and the browser's type are not trusted, so a
 * renamed file is refused.
 */
export function sniffMimeType(bytes: Buffer): MimeType | null {
  const ascii = (start: number, end: number) => bytes.subarray(start, end).toString('latin1');
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(0, 5) === '%PDF-') return 'application/pdf';
  if (ascii(4, 8) === 'ftyp' && ['heic', 'heix', 'mif1', 'msf1'].includes(ascii(8, 12))) {
    return 'image/heic';
  }
  return null;
}

/** A full Nigerian account number (NUBAN) is 10 digits; only the last 4 may be shown or stored. */
export function maskAccountNumbers(text: string): string {
  return text.replace(/(?<!\d)\d{6}(\d{4})(?!\d)/g, '••••••$1');
}

/** What is kept and sent back: no source text, and no full account number in any quote. */
export function safeExtraction(extraction: AlertExtraction): AlertExtraction {
  const fields = Object.fromEntries(
    Object.entries(extraction.fields).map(([name, field]) => [
      name,
      { ...field, quote: field.quote === null ? null : maskAccountNumbers(field.quote) },
    ]),
  ) as AlertExtraction['fields'];
  return { ...extraction, fields, source_text: '' };
}

/** The original upload, kept untouched as evidence on the Sprite's disk. Never served publicly. */
export function createEvidenceFolder(root: string) {
  return {
    async save(caseId: string, bytes: Buffer, mimeType: MimeType): Promise<string> {
      const folder = join(root, caseId);
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const name = `alert.${EXTENSION[mimeType]}`;
      await writeFile(join(folder, name), bytes, { mode: 0o600, flag: 'wx' });
      return name;
    },

    async read(caseId: string, name: string): Promise<{ bytes: Buffer; mimeType: MimeType }> {
      const mimeType = (Object.keys(EXTENSION) as MimeType[]).find(
        (type) => name === `alert.${EXTENSION[type]}`,
      );
      if (!mimeType) throw new Error(`Unknown evidence file ${name}`);
      return { bytes: await readFile(join(root, caseId, name)), mimeType };
    },
  };
}

export type EvidenceFolder = ReturnType<typeof createEvidenceFolder>;
