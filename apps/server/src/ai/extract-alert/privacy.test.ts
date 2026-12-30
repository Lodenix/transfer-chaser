import { describe, expect, it } from 'vitest';
import {
  redactEvaluationQuote,
  redactEvaluationText,
  redactEvaluationValue,
} from './privacy.js';

describe('image evaluation redaction', () => {
  it('redacts names in app/recipient/sender detail lines and long numbers', () => {
    const redacted = redactEvaluationText(
      'PIGGYVEST/REAL PERSON NAME\nRecipient Details\nREAL PERSON NAME\nFrom: REAL PERSON NAME\nSession ID 12345678901234567890',
    );

    expect(redacted).not.toContain('REAL PERSON NAME');
    expect(redacted).not.toContain('12345678901234567890');
    expect(redacted).toContain('[number redacted]');
  });

  it('shows a numeric transaction number with its transaction label', () => {
    const value = '261223020100344880697858';
    const quote = `Transaction No. ${value}`;

    expect(redactEvaluationValue('reference', value, quote)).toBe(value);
    expect(redactEvaluationQuote('reference', quote, value)).toBe(quote);
  });

  it('continues to redact numeric session IDs and unlabeled references', () => {
    expect(redactEvaluationValue('reference', '12345678901234567890')).toBe('[number redacted]');
    expect(
      redactEvaluationValue(
        'reference',
        '12345678901234567890',
        'Session ID: 12345678901234567890',
      ),
    ).toBe('[number redacted]');
    expect(redactEvaluationValue('reference', 'FTN123456')).toBe('FTN123456');
  });
});
