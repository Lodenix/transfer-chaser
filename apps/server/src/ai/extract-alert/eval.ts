import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { z } from 'zod';
import { ConnectorRequestError } from '../../connectors.js';
import { GeminiClient, type GeminiInput, type GeminiJsonClient } from '../client.js';
import { extractAlert } from './index.js';
import type { AlertExtraction } from './types.js';

class RecordingClient implements GeminiJsonClient {
  lastResponse: unknown;

  constructor(private readonly client: GeminiJsonClient) {}

  async generateJson(input: GeminiInput): Promise<unknown> {
    this.lastResponse = await this.client.generateJson(input);
    return this.lastResponse;
  }
}

const fixtureSchema = z.array(
  z.object({
    id: z.string(),
    amount_kobo: z.number().int().positive(),
    amount_text: z.string(),
    reference: z.string(),
    transfer_time: z.string(),
    sending_bank: z.string(),
    sending_bank_text: z.string(),
    receiving_bank: z.string(),
    receiving_bank_text: z.string(),
    recipient_last4: z.string(),
  }),
);

const fixtures = fixtureSchema.parse(
  JSON.parse(
    await readFile(new URL('./fixtures/receipts.json', import.meta.url), 'utf8'),
  ) as unknown,
);
const fixturesToRun = process.env.AI_EVAL_FIXTURE_ID
  ? fixtures.filter((fixture) => fixture.id === process.env.AI_EVAL_FIXTURE_ID)
  : fixtures;
if (fixturesToRun.length === 0) throw new Error('AI_EVAL_FIXTURE_ID did not match a fixture.');

const fields = [
  'amount_kobo',
  'currency',
  'transfer_time',
  'sending_bank',
  'receiving_bank',
  'reference',
  'recipient_last4',
  'transfer_type',
] as const;

const scores = Object.fromEntries(fields.map((field) => [field, 0])) as Record<
  (typeof fields)[number],
  number
>;
let quoteCount = 0;
let nonNullQuoteCount = 0;
let invalidQuoteCount = 0;
let failedCases = 0;

for (const fixture of fixturesToRun) {
  const textLines = [
    'TRANSFER RECEIPT',
    `Amount: ${fixture.amount_text}`,
    `From: ${fixture.sending_bank_text}`,
    `To: ${fixture.receiving_bank_text}`,
    `Date: ${fixture.transfer_time}`,
    `Reference: ${fixture.reference}`,
    `Recipient account ending: ${fixture.recipient_last4}`,
  ];
  const svg = Buffer.from(
    `<svg width="1200" height="500" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="36" fill="#111">${textLines.map((line, index) => `<text x="55" y="${65 + index * 58}">${line}</text>`).join('')}</g></svg>`,
  );
  const bytes = await sharp(svg).png().toBuffer();
  const client = new RecordingClient(new GeminiClient());
  let extraction: AlertExtraction;
  try {
    extraction = await extractAlert({ bytes, mime_type: 'image/png' }, client);
  } catch (error: unknown) {
    const status =
      error instanceof ConnectorRequestError ? `HTTP ${error.status}` : 'provider error';
    process.stdout.write(`${fixture.id}: request failed (${status})\n`);
    failedCases += 1;
    continue;
  }
  const expected = {
    amount_kobo: fixture.amount_kobo,
    currency: 'NGN',
    transfer_time: fixture.transfer_time,
    sending_bank: fixture.sending_bank,
    receiving_bank: fixture.receiving_bank,
    reference: fixture.reference,
    recipient_last4: fixture.recipient_last4,
    transfer_type: 'interbank',
  } as const;

  for (const field of fields) {
    if (extraction.fields[field].value === expected[field]) scores[field] += 1;
    const quote = extraction.fields[field].quote;
    if (quote !== null) {
      nonNullQuoteCount += 1;
      if (extraction.source_text.includes(quote)) quoteCount += 1;
      else invalidQuoteCount += 1;
    }
  }
  if (
    extraction.fields.amount_kobo.value !== expected.amount_kobo ||
    extraction.fields.reference.value !== expected.reference
  ) {
    failedCases += 1;
  }
  process.stdout.write(
    `${fixture.id}: amount ${extraction.fields.amount_kobo.value === expected.amount_kobo ? 'ok' : `miss (${String(extraction.fields.amount_kobo.value)} != ${expected.amount_kobo}; quote=${JSON.stringify(extraction.fields.amount_kobo.quote)}; confidence=${extraction.fields.amount_kobo.confidence})`}, reference ${extraction.fields.reference.value === expected.reference ? 'ok' : 'miss'}\n`,
  );
  if (
    process.env.AI_EVAL_DEBUG === '1' &&
    extraction.fields.amount_kobo.value !== expected.amount_kobo
  ) {
    const rawAmount = z
      .object({
        fields: z.object({
          amount_kobo: z.object({
            value: z.unknown(),
            confidence: z.number(),
            quote: z.string().nullable(),
          }),
        }),
      })
      .safeParse(client.lastResponse);
    process.stdout.write(
      `${fixture.id}: raw amount ${rawAmount.success ? JSON.stringify(rawAmount.data.fields.amount_kobo) : 'invalid model field'}\n`,
    );
  }
}

for (const field of fields)
  process.stdout.write(`${field}: ${scores[field]}/${fixturesToRun.length}\n`);
process.stdout.write(`evidence quotes in source_text: ${quoteCount}/${nonNullQuoteCount}\n`);
if (failedCases > 0 || invalidQuoteCount > 0) process.exitCode = 1;
