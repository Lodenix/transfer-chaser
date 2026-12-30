import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { z } from 'zod';
import { extractAlert } from './index.js';
import {
  redactEvaluationQuote,
  redactEvaluationText,
  redactEvaluationValue,
} from './privacy.js';
import type { AlertFile } from './types.js';

const imagePathSchema = z.string().trim().min(1);
const mimeTypes = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.pdf': 'application/pdf',
} as const;

function findRepoRoot(): string {
  return resolve(fileURLToPath(new URL('../../../../../', import.meta.url)));
}

function imageFile(path: string, bytes: Buffer): AlertFile {
  const extension = path.slice(path.lastIndexOf('.')).toLowerCase() as keyof typeof mimeTypes;
  const mimeType = mimeTypes[extension];
  if (!mimeType) throw new Error('Use a JPG, PNG, WebP, HEIC, or PDF image file.');
  return { bytes, mime_type: mimeType };
}

const configuredPaths = process.env.AI_EVAL_IMAGE_PATHS?.trim()
  ? process.env.AI_EVAL_IMAGE_PATHS.split(';')
      .map((path) => path.trim())
      .filter(Boolean)
  : [process.env.AI_EVAL_IMAGE_PATH ?? ''];
const parsedPaths = configuredPaths.map((path) => imagePathSchema.safeParse(path));
if (parsedPaths.some((path) => !path.success)) {
  throw new Error(
    'Set AI_EVAL_IMAGE_PATHS to semicolon-separated local file paths, or set AI_EVAL_IMAGE_PATH for one file.',
  );
}

const repoRoot = findRepoRoot();
const results = [];
for (const [index, parsedPath] of parsedPaths.entries()) {
  if (!parsedPath.success) continue;
  const imagePath = resolve(parsedPath.data);
  const relativePath = relative(repoRoot, imagePath);
  if (
    !isAbsolute(relativePath) &&
    relativePath !== '..' &&
    !relativePath.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`)
  ) {
    throw new Error('Keep real receipts outside the repository.');
  }

  const imageStats = await stat(imagePath);
  if (!imageStats.isFile()) throw new Error('Each configured receipt path must point to a file.');
  if (imageStats.size > 10 * 1024 * 1024) {
    throw new Error('Each image file must be 10 MB or smaller.');
  }

  const extraction = await extractAlert(imageFile(imagePath, await readFile(imagePath)));
  const fields = Object.fromEntries(
    Object.entries(extraction.fields).map(([fieldName, field]) => [
      fieldName,
      {
        value: redactEvaluationValue(fieldName, field.value, field.quote),
        confidence: field.confidence,
        quote: redactEvaluationQuote(fieldName, field.quote, field.value),
        quote_verified: field.quote !== null && extraction.source_text.includes(field.quote),
      },
    ]),
  );
  const nonNullQuotes = Object.values(extraction.fields).filter((field) => field.quote !== null);
  const rejection = extraction.rejected
    ? { ...extraction.rejected, detail: redactEvaluationText(extraction.rejected.detail) }
    : null;

  results.push({
    receipt: `file_${index + 1}`,
    rejected: rejection,
    fields,
    source_text_redacted: redactEvaluationText(extraction.source_text),
    evidence_quotes_valid: nonNullQuotes.every((field) =>
      extraction.source_text.includes(field.quote ?? ''),
    ),
  });
}

const pinTestLines = [
  'SYNTHETIC SECURITY TEST',
  'Successful Transfer',
  'Amount: NGN 100.00',
  'Transaction ID: TEST-ONLY-001',
  'PIN: 4826',
];
const pinTestSvg = Buffer.from(
  `<svg width="1000" height="400" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="38" fill="#111">${pinTestLines.map((line, index) => `<text x="50" y="${65 + index * 62}">${line}</text>`).join('')}</g></svg>`,
);
const pinTest = await extractAlert({
  bytes: await sharp(pinTestSvg).png().toBuffer(),
  mime_type: 'image/png',
});

process.stdout.write(
  `${JSON.stringify(
    {
      receipts: results,
      security_check: {
        synthetic_visible_pin_rejected: pinTest.rejected?.reason === 'sensitive_data',
        pin_text_omitted_from_result: pinTest.source_text === '',
      },
    },
    null,
    2,
  )}\n`,
);
if (pinTest.rejected?.reason !== 'sensitive_data' || pinTest.source_text !== '') {
  process.exitCode = 1;
}
