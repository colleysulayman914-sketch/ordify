import { BadRequestException } from '@nestjs/common';
import { normalizeWhatsAppPhone } from '../whatsapp/whatsapp.signature';

export interface ParsedWhatsAppPhone {
  /** Digits only, e.g. "220". */
  countryCode: string;
  /** Digits only, without the country code, e.g. "7654321". */
  nationalNumber: string;
  /** Country code + national number, e.g. "2207654321". */
  fullNumber: string;
}

/**
 * Validate and normalise a shop WhatsApp number entered as a country code
 * plus a local number. Accepts spaces, dashes, "+", a repeated country code
 * or a leading trunk 0 in the local part.
 */
export function parseWhatsAppPhone(
  countryCodeInput: string,
  numberInput: string,
): ParsedWhatsAppPhone {
  const countryCode = normalizeWhatsAppPhone(countryCodeInput);
  if (!/^[1-9]\d{0,2}$/.test(countryCode)) {
    throw new BadRequestException(
      'Enter a valid country code, for example +220.',
    );
  }

  let nationalNumber = normalizeWhatsAppPhone(numberInput);
  if (
    nationalNumber.startsWith(countryCode) &&
    nationalNumber.length - countryCode.length >= 6
  ) {
    nationalNumber = nationalNumber.slice(countryCode.length);
  }
  nationalNumber = nationalNumber.replace(/^0+/, '');

  const fullNumber = `${countryCode}${nationalNumber}`;
  if (
    nationalNumber.length < 6 ||
    nationalNumber.length > 12 ||
    fullNumber.length < 8 ||
    fullNumber.length > 15
  ) {
    throw new BadRequestException('Enter a valid WhatsApp phone number.');
  }

  return { countryCode, nationalNumber, fullNumber };
}

/** "2207654321" with country code "220" becomes "+220 765 4321". */
export function formatWhatsAppPhone(
  countryCode: string | null,
  fullNumber: string | null,
): string | null {
  if (fullNumber === null) return null;
  if (countryCode === null || !fullNumber.startsWith(countryCode)) {
    return `+${fullNumber}`;
  }
  const national = fullNumber.slice(countryCode.length);
  const grouped =
    national.length === 7
      ? `${national.slice(0, 3)} ${national.slice(3)}`
      : national;
  return `+${countryCode} ${grouped}`;
}
