let counter = 0;

/**
 * Fields for POST /v1/businesses: a unique Gambian-style test number so
 * repeated e2e runs never collide on the unique WhatsApp number.
 */
export function uniqueWhatsAppNumber(): {
  whatsappCountryCode: string;
  whatsappPhoneNumber: string;
} {
  counter += 1;
  const suffix = `${Date.now()}${counter}`.slice(-8);
  return { whatsappCountryCode: '220', whatsappPhoneNumber: `9${suffix}` };
}
