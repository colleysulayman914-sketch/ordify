import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { isTwilioNumberId } from './twilio';
import { TwilioWhatsAppClient } from './twilio.client';
import { isVonageNumberId } from './vonage';
import { VonageWhatsAppClient } from './vonage.client';

export interface SendTextInput {
  phoneNumberId: string;
  to: string;
  body: string;
}

export interface SendTextResult {
  waMessageId: string;
}

@Injectable()
export class WhatsAppClient {
  private readonly logger = new Logger(WhatsAppClient.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly twilio: TwilioWhatsAppClient,
    private readonly vonage: VonageWhatsAppClient,
  ) {}

  /** Whether a message can be sent from this shop number id right now. */
  canSend(phoneNumberId: string): boolean {
    if (isTwilioNumberId(phoneNumberId)) return this.twilio.isConfigured();
    if (isVonageNumberId(phoneNumberId)) return this.vonage.isConfigured();
    return (this.config.WHATSAPP_ACCESS_TOKEN ?? '') !== '';
  }

  async sendText(input: SendTextInput): Promise<SendTextResult> {
    // Shops connected through Twilio or Vonage (e.g. their WhatsApp sandboxes).
    if (isTwilioNumberId(input.phoneNumberId)) {
      return this.twilio.send(input);
    }
    if (isVonageNumberId(input.phoneNumberId)) {
      return this.vonage.send(input);
    }

    const token = this.config.WHATSAPP_ACCESS_TOKEN;
    if (token === undefined || token.length === 0) {
      throw new ServiceUnavailableException(
        'WHATSAPP_ACCESS_TOKEN is not configured.',
      );
    }

    // Test/CI mock — no Graph HTTP call.
    if (token === 'test-mock-token') {
      // Unique even when two messages go out in the same millisecond.
      return { waMessageId: `wamid.mock.${Date.now()}.${randomUUID()}` };
    }

    const version = this.config.WHATSAPP_API_VERSION;
    const url = `https://graph.facebook.com/${version}/${input.phoneNumberId}/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: input.to,
        type: 'text',
        text: { body: input.body },
      }),
    });

    const payload = (await response.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      this.logger.error(
        { status: response.status, error: payload.error },
        'WhatsApp Graph API send failed',
      );
      throw new ServiceUnavailableException(
        payload.error?.message ?? 'WhatsApp send failed.',
      );
    }

    const waMessageId = payload.messages?.[0]?.id;
    if (waMessageId === undefined || waMessageId.length === 0) {
      throw new ServiceUnavailableException(
        'WhatsApp send returned no message id.',
      );
    }

    return { waMessageId };
  }
}
