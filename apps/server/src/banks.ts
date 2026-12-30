import type { BankId } from './contracts/bank.js';

export type Bank = {
  id: BankId;
  name: string;
  /** Only from the bank's official site, with the page it came from. Null until checked. */
  complaint_email: string | null;
  source_url: string | null;
  checked_at: string | null;
};

// The checked bank list (docs/contracts/data-model.md#bank). A complaint address is never taken
// from an email or from the AI. Fill one in only after checking it on the bank's own site.
const unchecked = (id: BankId, name: string): Bank => ({
  id,
  name,
  complaint_email: null,
  source_url: null,
  checked_at: null,
});

export const BANKS: Record<BankId, Bank> = {
  access: unchecked('access', 'Access Bank'),
  fcmb: unchecked('fcmb', 'FCMB'),
  fidelity: unchecked('fidelity', 'Fidelity Bank'),
  firstbank: unchecked('firstbank', 'First Bank'),
  gtbank: unchecked('gtbank', 'GTBank'),
  kuda: unchecked('kuda', 'Kuda'),
  moniepoint: unchecked('moniepoint', 'Moniepoint'),
  opay: unchecked('opay', 'OPay'),
  palmpay: unchecked('palmpay', 'PalmPay'),
  providus: unchecked('providus', 'Providus Bank'),
  sterling: unchecked('sterling', 'Sterling Bank'),
  uba: unchecked('uba', 'UBA'),
  union: unchecked('union', 'Union Bank'),
  wema: unchecked('wema', 'Wema Bank'),
  zenith: unchecked('zenith', 'Zenith Bank'),
};
