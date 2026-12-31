import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { AlertReader, extractAlert } from './index.js';
import type { AlertFile, AlertExtraction } from './types.js';
import type { GeminiInput, GeminiJsonClient } from '../client.js';

const now = new Date('2026-12-30T12:00:00.000Z');
let file: AlertFile;

function validExtraction(
  sourceText = 'Amount NGN 25,000.00\nReference: REF12345\nDate: 2026-12-29T10:00:00Z\nGTBank to OPay\nAccount ending 4321',
): AlertExtraction {
  return {
    fields: {
      amount_kobo: { value: 2_500_000, confidence: 0.98, quote: 'NGN 25,000.00' },
      currency: { value: 'NGN', confidence: 0.98, quote: 'NGN' },
      transfer_time: {
        value: '2026-12-29T10:00:00Z',
        confidence: 0.92,
        quote: '2026-12-29T10:00:00Z',
      },
      sending_bank: { value: 'gtbank', confidence: 0.9, quote: 'GTBank' },
      receiving_bank: { value: 'opay', confidence: 0.9, quote: 'OPay' },
      reference: { value: 'REF12345', confidence: 0.99, quote: 'REF12345' },
      recipient_last4: { value: '4321', confidence: 0.8, quote: 'Account ending 4321' },
      transfer_type: { value: 'interbank', confidence: 0.9, quote: 'GTBank to OPay' },
    },
    rejected: null,
    source_text: sourceText,
  };
}

class FakeClient implements GeminiJsonClient {
  input: GeminiInput | undefined;

  constructor(private readonly response: unknown) {}

  async generateJson(input: GeminiInput): Promise<unknown> {
    this.input = input;
    return this.response;
  }
}

describe('AlertReader', () => {
  beforeAll(async () => {
    file = {
      bytes: await sharp({ create: { width: 10, height: 10, channels: 3, background: '#ffffff' } })
        .png()
        .toBuffer(),
      mime_type: 'image/png',
    };
  });

  it('returns extracted values and exact evidence', async () => {
    const client = new FakeClient(validExtraction());
    const result = await extractAlert(file, client, now);

    expect(result.fields.amount_kobo.value).toBe(2_500_000);
    expect(result.fields.reference).toEqual({
      value: 'REF12345',
      confidence: 0.9,
      quote: 'Reference: REF12345',
    });
    expect(result.fields.reference.quote).not.toBeNull();
    expect(result.source_text).toContain(result.fields.reference.quote ?? '');
    expect(result.fields.recipient_last4.quote).toBe('4321');
  });

  it('clears a value when its quote is missing from source_text', async () => {
    const extraction = validExtraction(
      'Amount NGN 25,000.00\nDate: 2026-12-29T10:00:00Z\nGTBank to OPay\nAccount ending 4321',
    );
    extraction.fields.reference.quote = 'NOT IN RECEIPT';
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.reference).toEqual({ value: null, confidence: 0, quote: null });
  });

  it('keeps the model amount and confidence when its own quote agrees', async () => {
    const sourceText = 'Fee: NGN 10.00\nAmount: NGN 20,000.00';
    const extraction = validExtraction(sourceText);
    extraction.fields.amount_kobo = {
      value: 2_000_000,
      confidence: 0.95,
      quote: 'NGN 20,000.00',
    };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.amount_kobo).toEqual({
      value: 2_000_000,
      confidence: 0.95,
      quote: 'NGN 20,000.00',
    });
  });

  it('clears the amount when its quoted value disagrees with the model amount', async () => {
    const extraction = validExtraction();
    extraction.fields.amount_kobo.value = 1_000_000_000;
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.amount_kobo).toEqual({ value: null, confidence: 0, quote: null });
  });

  it('derives transfer type from the quoted sending and receiving banks', async () => {
    const extraction = validExtraction();
    extraction.fields.transfer_type.value = 'same_bank';
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.transfer_type.value).toBe('interbank');
    expect(result.source_text).toContain(result.fields.transfer_type.quote ?? '');
  });

  it('accepts a checked bank only when its checked name appears in the quote', async () => {
    const sourceText = 'Receiving bank: Moniepoint Microfinance Bank';
    const extraction = validExtraction(sourceText);
    extraction.fields.receiving_bank = {
      value: 'moniepoint',
      confidence: 0.95,
      quote: 'Moniepoint Microfinance Bank',
    };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.receiving_bank.value).toBe('moniepoint');
  });

  it('leaves an OCR bank name unresolved when it is not a checked alias', async () => {
    const sourceText = 'Receiving bank: Nombank MFB';
    const extraction = validExtraction(sourceText);
    extraction.fields.receiving_bank = {
      value: 'moniepoint',
      confidence: 0.7,
      quote: 'Nombank MFB',
    };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.receiving_bank).toEqual({ value: null, confidence: 0, quote: null });
  });

  it('clears a future transfer time', async () => {
    const extraction = validExtraction(
      'Amount NGN 25,000.00\nReference: REF12345\nDate: 2027-01-01T10:00:00Z',
    );
    extraction.fields.transfer_time = {
      value: '2027-01-01T10:00:00Z',
      confidence: 0.9,
      quote: '2027-01-01T10:00:00Z',
    };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.transfer_time).toEqual({ value: null, confidence: 0, quote: null });
  });

  it('rejects a visible PIN without returning its text', async () => {
    const sourceText = 'Transfer amount NGN 25,000.00. PIN: 1234';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.rejected?.reason).toBe('sensitive_data');
    expect(result.source_text).toBe('');
    expect(JSON.stringify(result)).not.toContain('1234');
  });

  it('rejects a full card number detected by its checksum', async () => {
    const sourceText = 'Transfer amount NGN 25,000.00. 4111 1111 1111 1111';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.rejected?.reason).toBe('sensitive_data');
  });

  it.each(['Transaction ID', 'Reference No', 'Session ID'])(
    'does not reject a Luhn-valid numeric %s as a card number',
    async (label) => {
      const sourceText = `${label}: 4111111111111111`;
      const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

      expect(result.rejected).toBeNull();
      expect(result.fields.reference.value).toBe('4111111111111111');
    },
  );

  it.each(['BVN: 12345678901', 'Password: private-test-value', 'One-time code: 123456'])(
    'rejects an upload that shows a protected credential',
    async (credential) => {
      const result = await extractAlert(
        file,
        new FakeClient(validExtraction(`Transfer receipt. ${credential}`)),
        now,
      );

      expect(result.rejected?.reason).toBe('sensitive_data');
      expect(result.source_text).toBe('');
    },
  );

  it('rejects PDFs with more than three pages before calling Gemini', async () => {
    const document = await PDFDocument.create();
    document.addPage();
    document.addPage();
    document.addPage();
    document.addPage();
    const bytes = Buffer.from(await document.save());
    const client = new FakeClient(validExtraction());
    const result = await new AlertReader(client).extractAlert(
      { bytes, mime_type: 'application/pdf' },
      now,
    );

    expect(result.rejected?.reason).toBe('not_a_transfer');
    expect(client.input).toBeUndefined();
  });

  it('rejects a document that contains more than one transfer reference', async () => {
    const sourceText = 'Reference: REF12345\nAmount: NGN 25,000.00\nReference: REF67890';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.rejected?.reason).toBe('not_a_transfer');
  });

  it('ignores a prose mention of reference when checking for multiple transfers', async () => {
    const sourceText =
      'Reference: ABC123XYZ\nQuote this reference when you contact support.\nAmount: NGN 25,000.00';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.rejected).toBeNull();
    expect(result.fields.reference.value).toBe('ABC123XYZ');
  });

  it('reads a reference label with an optional number word', async () => {
    const sourceText = 'Reference No: ABC123XYZ';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.fields.reference).toEqual({
      value: 'ABC123XYZ',
      confidence: 0.9,
      quote: 'Reference No: ABC123XYZ',
    });
  });

  it('does not accept a reference label without a digit in its value', async () => {
    const sourceText = 'Reference No: ABCXYZ';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.fields.reference).toEqual({ value: null, confidence: 0, quote: null });
  });

  it('accepts one transaction id and one session id for the same transfer', async () => {
    const sourceText = 'Transaction ID: TX12345\nSession ID: SESSION67890';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.rejected).toBeNull();
  });

  it('uses a transaction id as the reference ahead of a session id', async () => {
    const sourceText = 'Transaction ID: TX12345\nSession ID: SESSION67890';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.fields.reference).toEqual({
      value: 'TX12345',
      confidence: 0.9,
      quote: 'Transaction ID: TX12345',
    });
  });

  it('converts a Lagos receipt timestamp to UTC', async () => {
    const sourceText = 'Amount NGN 25,000.00\nReference: REF12345\nDec 23, 2026 1:37:52 AM';
    const extraction = validExtraction(sourceText);
    extraction.fields.transfer_time = { value: null, confidence: 0, quote: null };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.transfer_time).toEqual({
      value: '2026-12-23T00:37:52.000Z',
      confidence: 0.9,
      quote: 'Dec 23, 2026 1:37:52 AM',
    });
  });

  it('reads a day-first date and an OCR-read naira symbol', async () => {
    const sourceText =
      'N6,400.00\nPaid on: 23 Dec. 2026 | 02:47 PM\nIn Words: Six Thousand Four Hundred Naira Only.';
    const extraction = validExtraction(sourceText);
    extraction.fields.amount_kobo = {
      value: 640_000,
      confidence: 0.98,
      quote: 'N6,400.00',
    };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.amount_kobo).toEqual({
      value: 640_000,
      confidence: 0.98,
      quote: 'N6,400.00',
    });
    expect(result.fields.currency).toEqual({
      value: 'NGN',
      confidence: 0.9,
      quote: 'Naira',
    });
    expect(result.fields.transfer_time).toEqual({
      value: '2026-12-23T13:47:00.000Z',
      confidence: 0.9,
      quote: '23 Dec. 2026 | 02:47 PM',
    });
  });

  it('prefers a transaction number over the session ID as the reference', async () => {
    const sourceText =
      'Transaction No. 261223020100344880697858\nSession ID 100004261223183517181818695344';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.fields.reference).toEqual({
      value: '261223020100344880697858',
      confidence: 0.9,
      quote: 'Transaction No. 261223020100344880697858',
    });
  });

  it('reads an ordinal month-first date with a 24-hour clock', async () => {
    const sourceText = '₦50,000.00\nDec 23rd, 2026 19:35:00';
    const result = await extractAlert(file, new FakeClient(validExtraction(sourceText)), now);

    expect(result.fields.transfer_time).toEqual({
      value: '2026-12-23T18:35:00.000Z',
      confidence: 0.9,
      quote: 'Dec 23rd, 2026 19:35:00',
    });
  });

  it.each([
    ['29-Dec-2026 09:40', '2026-12-29T08:40:00.000Z'],
    ['29/12/2026 09:40', '2026-12-29T08:40:00.000Z'],
    ['29-12-2026 9:40 AM', '2026-12-29T08:40:00.000Z'],
    ['2026-12-29 09:40:12', '2026-12-29T08:40:12.000Z'],
  ])('reads a Lagos receipt time written as %s', async (quote, value) => {
    const extraction = validExtraction(`Amount NGN 25,000.00\nReference: REF12345\nDate: ${quote}`);
    extraction.fields.transfer_time = { value: null, confidence: 0, quote: null };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.transfer_time).toEqual({ value, confidence: 0.9, quote });
  });

  it('reads numeric dates day first, as Nigerian banks write them', async () => {
    const extraction = validExtraction(
      'Amount NGN 25,000.00\nReference: REF12345\n03/12/2026 10:00',
    );
    extraction.fields.transfer_time = { value: null, confidence: 0, quote: null };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.transfer_time.value).toBe('2026-12-03T09:00:00.000Z');
  });

  it('does not invent a date that does not exist', async () => {
    const extraction = validExtraction(
      'Amount NGN 25,000.00\nReference: REF12345\n31/11/2026 10:00',
    );
    extraction.fields.transfer_time = { value: null, confidence: 0, quote: null };
    const result = await extractAlert(file, new FakeClient(extraction), now);

    expect(result.fields.transfer_time).toEqual({ value: null, confidence: 0, quote: null });
  });

  it('sends PDFs as PDF and converts/resizes images to JPEG', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const pdfBytes = Buffer.from(await pdf.save());
    const pdfClient = new FakeClient(validExtraction());
    await new AlertReader(pdfClient).extractAlert(
      { bytes: pdfBytes, mime_type: 'application/pdf' },
      now,
    );
    expect(pdfClient.input?.file?.mimeType).toBe('application/pdf');

    const imageBytes = await sharp({
      create: { width: 2200, height: 1000, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    const imageClient = new FakeClient(validExtraction());
    await new AlertReader(imageClient).extractAlert(
      { bytes: imageBytes, mime_type: 'image/png' },
      now,
    );
    expect(imageClient.input?.file?.mimeType).toBe('image/jpeg');
    const resized = await sharp(
      Buffer.from(imageClient.input?.file?.data ?? '', 'base64'),
    ).metadata();
    expect(resized.width).toBe(1600);
  });

  it('sends HEIC files to Gemini without passing them through sharp', async () => {
    const bytes = Buffer.from('synthetic heic bytes');
    const client = new FakeClient(validExtraction());
    await new AlertReader(client).extractAlert({ bytes, mime_type: 'image/heic' }, now);

    expect(client.input?.file?.mimeType).toBe('image/heic');
    expect(client.input?.file?.data).toBe(bytes.toString('base64'));
  });

  it('returns unreadable for malformed model output', async () => {
    const result = await extractAlert(
      file,
      new FakeClient({ source_text: 'not enough fields' }),
      now,
    );

    expect(result.rejected?.reason).toBe('unreadable');
  });
});
