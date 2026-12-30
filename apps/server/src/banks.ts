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

const checked = (
  id: BankId,
  name: string,
  complaint_email: string,
  source_url: string,
  checked_at: string,
): Bank => ({ id, name, complaint_email, source_url, checked_at });

// Each address was read on the page given, in a browser, on the date given.
const DEC_30 = '2026-12-30';

export const BANKS: Record<BankId, Bank> = {
  // "For all other issues ... send email to": the ombudsman address is only for cases unresolved after 90 days.
  access: checked(
    'access',
    'Access Bank',
    'contactcenter@accessbankplc.com',
    'https://www.accessbankplc.com/contact-us/we-care',
    DEC_30,
  ),
  fcmb: checked(
    'fcmb',
    'FCMB',
    'customerservice@fcmb.com',
    'https://www.fcmb.com/customer-service.php',
    DEC_30,
  ),
  fidelity: checked(
    'fidelity',
    'Fidelity Bank',
    'true.serve@fidelitybank.ng',
    'https://www.fidelitybank.ng/',
    DEC_30,
  ),
  firstbank: checked(
    'firstbank',
    'First Bank',
    'firstcontactcomplaints@firstbankgroup.com',
    'https://firstbankgroup.com/ng/contact/feedback-complaints/',
    DEC_30,
  ),
  gtbank: checked(
    'gtbank',
    'GTBank',
    'gtbankmailsupport@gtbank.com',
    'https://www.gtbank.com/help-centre/complaints-enquiries',
    DEC_30,
  ),
  kuda: checked(
    'kuda',
    'Kuda',
    'help@kuda.com',
    'https://help.kuda.com/en/articles/8954609-contact-support',
    DEC_30,
  ),
  moniepoint: checked(
    'moniepoint',
    'Moniepoint',
    'support@moniepoint.com',
    'https://moniepoint.com/ng/contact',
    DEC_30,
  ),
  // OPay's site gives no complaints email (only the app, phone and a report form), so none is used.
  opay: unchecked('opay', 'OPay'),
  palmpay: checked(
    'palmpay',
    'PalmPay',
    'support@palmpay.com',
    'https://www.palmpay.com/complaints/?channel=users',
    DEC_30,
  ),
  providus: checked(
    'providus',
    'Providus Bank',
    'businessconcierge@providusunitybank.com',
    'https://providusunitybank.com/complaints',
    DEC_30,
  ),
  sterling: checked(
    'sterling',
    'Sterling Bank',
    'customercare@sterling.ng',
    'https://sterling.ng/complaint/',
    DEC_30,
  ),
  uba: checked('uba', 'UBA', 'cfc@ubagroup.com', 'https://www.ubagroup.com/nigeria/help/', DEC_30),
  union: checked(
    'union',
    'Union Bank',
    'customerservice@unionbankng.com',
    'https://www.unionbankng.com/support/',
    DEC_30,
  ),
  wema: checked(
    'wema',
    'Wema Bank',
    'purpleconnect@wemabank.com',
    'https://wemabank.com/contact-us',
    DEC_30,
  ),
  zenith: checked(
    'zenith',
    'Zenith Bank',
    'zenithdirect@zenithbank.com',
    'https://www.zenithbank.com/zenithdirect/',
    DEC_30,
  ),
};
