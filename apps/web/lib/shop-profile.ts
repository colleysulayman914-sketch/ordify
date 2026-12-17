import type {
  AcceptedPayment,
  BusinessProfile,
  ShopLanguage,
} from './types';

export const MAX_FAQS = 10;

export const PAYMENT_OPTIONS: { value: AcceptedPayment; label: string }[] = [
  { value: 'PAYMENT_LINK', label: 'Payment link in the chat (Modem Pay)' },
  { value: 'CASH_ON_DELIVERY', label: 'Cash on delivery or pickup' },
  { value: 'MOBILE_MONEY', label: 'Mobile money transfer' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
];

export const LANGUAGE_OPTIONS: { value: ShopLanguage; label: string }[] = [
  { value: 'ENGLISH', label: 'English' },
  { value: 'WOLOF', label: 'Wolof' },
  { value: 'MANDINKA', label: 'Mandinka' },
  { value: 'FULA', label: 'Fula' },
  { value: 'JOLA', label: 'Jola' },
  { value: 'SERAHULE', label: 'Serahule' },
  { value: 'FRENCH', label: 'French' },
  { value: 'ARABIC', label: 'Arabic' },
];

const filled = (value: string | null) => value !== null && value.trim().length > 0;

/** The parts of the profile customers ask about most, for the progress nudge. */
const CHECKS: ((p: BusinessProfile) => boolean)[] = [
  (p) => filled(p.description),
  (p) => filled(p.address),
  (p) => filled(p.deliveryInfo),
  (p) => p.acceptedPayments.length > 0,
  (p) => filled(p.policies),
  (p) => p.languages.length > 0,
  (p) => p.faqs.length > 0,
];

/** 0-100. */
export function profileCompleteness(profile: BusinessProfile): number {
  const done = CHECKS.filter((check) => check(profile)).length;
  return Math.round((done / CHECKS.length) * 100);
}
