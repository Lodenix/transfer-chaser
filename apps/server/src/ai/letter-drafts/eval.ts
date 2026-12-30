import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { GeminiClient, type GeminiInput, type GeminiJsonClient } from '../client.js';
import { LetterAssistant } from './index.js';
import type { BankEmail, DraftCase, DraftEvent, LetterKind } from './types.js';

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
    email: z.object({
      from: z.string(),
      subject: z.string(),
      body: z.string(),
      received_at: z.string(),
    }),
    expected: z.object({
      kind: z.enum(['acknowledgement', 'decision', 'request_for_info', 'auto_reply', 'other']),
      tracking_number: z.string().nullable(),
      says_resolved: z.boolean(),
      suggested_next_step: z.enum([
        'record_tracking_number',
        'ask_user_to_check_credit',
        'send_info',
        'wait',
        'none',
      ]),
    }),
  }),
);

const caseFixture = z.object({
  id: z.string(),
  code: z.string(),
  owner_id: z.string(),
  status: z.enum([
    'needs_review',
    'ready_to_send',
    'awaiting_ack',
    'first_review',
    'second_review',
    'cbn_ready',
    'closed',
  ]),
  transfer_type: z.enum(['interbank', 'same_bank']),
  amount_kobo: z.number().int().positive(),
  currency: z.literal('NGN'),
  transfer_time: z.string(),
  sending_bank: z.string(),
  receiving_bank: z.string(),
  reference: z.string(),
  recipient_last4: z.string().nullable(),
  tracking_number: z.string().nullable(),
  next_deadline_at: z.string().nullable(),
  next_deadline_rule: z.string().nullable(),
  box_folder_id: z.string().nullable(),
  opened_at: z.string(),
  closed_at: z.string().nullable(),
  closed_reason: z.enum(['credited', 'withdrawn']).nullable(),
  events: z.array(z.object({ type: z.string(), at: z.string() })),
});

const replies = fixtureSchema.parse(
  JSON.parse(
    await readFile(new URL('./fixtures/replies.json', import.meta.url), 'utf8'),
  ) as unknown,
);
const rawCase = caseFixture.parse(
  JSON.parse(await readFile(new URL('./fixtures/case.json', import.meta.url), 'utf8')) as unknown,
);
const events = rawCase.events as DraftEvent[];
const caseData = rawCase as DraftCase;
const client = new RecordingClient(new GeminiClient());
const assistant = new LetterAssistant(client);
const now = new Date('2026-12-30T12:00:00.000Z');
const letterKinds: LetterKind[] = ['complaint', 'follow_up', 'second_review', 'cbn_file'];
let letterFailures = 0;

for (const kind of letterKinds) {
  try {
    const draft = await assistant.draftLetter(kind, caseData, events, now);
    process.stdout.write(
      `${kind}: ${draft.subject.includes(caseData.code) ? 'case code ok' : 'case code miss'}, validated dates and sections\n`,
    );
    process.stdout.write(`${JSON.stringify({ letter: draft }, null, 2)}\n`);
  } catch (error: unknown) {
    process.stdout.write(
      `${kind}: failed (${error instanceof Error ? error.message : 'provider error'})\n`,
    );
    if (process.env.AI_EVAL_DEBUG === '1') {
      process.stdout.write(`${kind}: last model response ${JSON.stringify(client.lastResponse)}\n`);
    }
    letterFailures += 1;
  }
}

const fields = ['kind', 'tracking_number', 'says_resolved', 'suggested_next_step'] as const;
const scores = Object.fromEntries(fields.map((field) => [field, 0])) as Record<
  (typeof fields)[number],
  number
>;
let quoteCount = 0;
let quoteTotal = 0;
let replyFailures = 0;

for (const fixture of replies) {
  try {
    const summary = await assistant.summariseReply(fixture.email as BankEmail);
    for (const field of fields) {
      const actual = field === 'tracking_number' ? summary.tracking_number.value : summary[field];
      if (actual === fixture.expected[field]) scores[field] += 1;
    }
    if (summary.tracking_number.quote !== null) {
      quoteTotal += 1;
      const source = `${fixture.email.from}\n${fixture.email.subject}\n${fixture.email.received_at}\n\n${fixture.email.body}`;
      if (source.includes(summary.tracking_number.quote)) quoteCount += 1;
    }
    process.stdout.write(
      `${fixture.id}: kind ${summary.kind === fixture.expected.kind ? 'ok' : 'miss'}\n`,
    );
    process.stdout.write(`${JSON.stringify({ reply: summary }, null, 2)}\n`);
    if (process.env.AI_EVAL_DEBUG === '1') {
      const mismatches = fields.flatMap((field) => {
        const actual = field === 'tracking_number' ? summary.tracking_number.value : summary[field];
        return actual === fixture.expected[field] ? [] : [[field, actual]];
      });
      if (mismatches.length > 0) {
        process.stdout.write(`${fixture.id}: mismatches ${JSON.stringify(mismatches)}\n`);
      }
    }
  } catch (error: unknown) {
    process.stdout.write(
      `${fixture.id}: failed (${error instanceof Error ? error.message : 'provider error'})\n`,
    );
    replyFailures += 1;
  }
}

for (const field of fields)
  process.stdout.write(`reply ${field}: ${scores[field]}/${replies.length}\n`);
process.stdout.write(`tracking evidence quotes in email: ${quoteCount}/${quoteTotal}\n`);
if (
  letterFailures > 0 ||
  replyFailures > 0 ||
  fields.some((field) => scores[field] !== replies.length)
) {
  process.exitCode = 1;
}
