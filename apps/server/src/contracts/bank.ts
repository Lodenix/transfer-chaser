export const BANK_IDS = [
  'access',
  'fcmb',
  'fidelity',
  'firstbank',
  'gtbank',
  'kuda',
  'moniepoint',
  'opay',
  'palmpay',
  'providus',
  'sterling',
  'uba',
  'union',
  'wema',
  'zenith',
] as const;

export type BankId = (typeof BANK_IDS)[number];
