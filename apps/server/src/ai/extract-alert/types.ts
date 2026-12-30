import type { BankId } from '../../contracts/bank.js';

export type AlertFile = {
  bytes: Buffer;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'application/pdf';
};

export type Field<T> = {
  value: T | null;
  confidence: number;
  quote: string | null;
};

export type AlertExtraction = {
  fields: {
    amount_kobo: Field<number>;
    currency: Field<'NGN'>;
    transfer_time: Field<string>;
    sending_bank: Field<BankId>;
    receiving_bank: Field<BankId>;
    reference: Field<string>;
    recipient_last4: Field<string>;
    transfer_type: Field<'interbank' | 'same_bank'>;
  };
  rejected: null | {
    reason: 'sensitive_data' | 'not_a_transfer' | 'unreadable';
    detail: string;
  };
  source_text: string;
};
