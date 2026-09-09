export const STUB_ACK_REPLY =
  'Thanks — we got your message. Our shopping assistant is coming soon.';

export interface WhatsAppReplyJobData {
  conversationId: string;
  inboundMessageId: string;
  phoneNumberId: string;
  to: string;
}

/** Minimal shapes from Meta Cloud API webhook payloads. */
export interface WhatsAppWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: {
          display_phone_number?: string;
          phone_number_id?: string;
        };
        contacts?: Array<{
          profile?: { name?: string };
          wa_id?: string;
        }>;
        messages?: Array<{
          from?: string;
          id?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
          location?: {
            latitude?: number;
            longitude?: number;
            name?: string;
            address?: string;
          };
          interactive?: unknown;
        }>;
      };
    }>;
  }>;
}
