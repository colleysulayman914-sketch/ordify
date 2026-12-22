// Plain helpers for the WhatsApp sandbox labels. Kept out of the 'use client'
// SandboxPanel so server components (the WhatsApp page) can call them.

export type SandboxProvider = 'vonage' | 'twilio' | null;

/** "Vonage" / "Twilio" for labels. */
export function sandboxProviderName(provider: SandboxProvider): string {
  return provider === 'vonage' ? 'Vonage' : 'Twilio';
}

/** "+14157386102" → "+1 415 738 6102" (other numbers stay as they are). */
export function formatSandboxNumber(number: string | null): string {
  if (number === null) return '—';
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(number);
  return us !== null ? `+1 ${us[1]} ${us[2]} ${us[3]}` : number;
}
