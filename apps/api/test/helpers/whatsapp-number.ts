import { randomInt } from 'node:crypto';

const used = new Set<string>();

/**
 * Fields for POST /v1/businesses: a random Gambian-style test number.
 * Random rather than time-based, because e2e suites run in parallel worker
 * processes and two of them can start in the same millisecond.
 */
export function uniqueWhatsAppNumber(): {
  whatsappCountryCode: string;
  whatsappPhoneNumber: string;
} {
  let number: string;
  do {
    number = `9${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
  } while (used.has(number));
  used.add(number);
  return { whatsappCountryCode: '220', whatsappPhoneNumber: number };
}
