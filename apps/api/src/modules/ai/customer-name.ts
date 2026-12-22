/** Longest name we keep; the column allows 80, a name never needs more. */
export const MAX_CUSTOMER_NAME = 40;

/**
 * A name as a customer typed it ("call me Fatou", a WhatsApp profile name),
 * reduced to letters, spaces, apostrophes, dots and hyphens, and kept short.
 * It goes into the AI's instructions, so nothing else (quotes, brackets,
 * line breaks, digits) survives. Null when nothing usable is left.
 */
export function cleanCustomerName(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\s'’.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CUSTOMER_NAME)
    .trim();
  return /\p{L}/u.test(cleaned) ? cleaned : null;
}

/**
 * What the assistant knows about how to address this customer at this shop.
 * With no remembered name, the welcome asks for one; with a name, it greets
 * them by it and does not ask again.
 */
export function customerPromptLines(customer: {
  preferredName?: string | null;
  profileName?: string | null;
}): string[] {
  const preferred = cleanCustomerName(customer.preferredName);
  if (preferred !== null) {
    return [
      `The customer asked to be called ${preferred}. Greet them by that name (for example "Salaam ${preferred}, welcome back to <shop name>. How may I help you today?") and use it now and then, not in every message. Do not ask for their name again.`,
    ];
  }
  const profile = cleanCustomerName(customer.profileName);
  return [
    `You do not know yet how this customer would like to be addressed${profile !== null ? ` (their WhatsApp profile name is ${profile}, which may not be what they prefer)` : ''}. In your first reply, after welcoming them to the shop, ask "How would you like me to address you?" instead of "How may I help you?". If their first message already asks for something, answer it first and ask for their name at the end. When they tell you their name, call rememberCustomerName with just the name, thank them using it, and ask how you can help. If they would rather not say, carry on and do not ask again.`,
  ];
}
