import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { vonageDigits, vonageNumberId } from './vonage';

const MOCK_SECRET = 'test-mock-token';

/** Sends WhatsApp messages through the Vonage Messages API (or its sandbox). */
@Injectable()
export class VonageWhatsAppClient {
  private readonly logger = new Logger(VonageWhatsAppClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return (
      (this.config.VONAGE_API_KEY ?? '') !== '' &&
      (this.config.VONAGE_API_SECRET ?? '') !== '' &&
      (this.config.VONAGE_WHATSAPP_NUMBER ?? '') !== '' &&
      (this.config.VONAGE_WEBHOOK_TOKEN ?? '') !== ''
    );
  }

  /** "vonage:+14157386102" for the configured number, or null. */
  numberId(): string | null {
    const number = this.config.VONAGE_WHATSAPP_NUMBER;
    return this.isConfigured() && number !== undefined
      ? vonageNumberId(number)
      : null;
  }

  async send(input: {
    phoneNumberId: string;
    to: string;
    body: string;
  }): Promise<{ waMessageId: string }> {
    const key = this.config.VONAGE_API_KEY;
    const secret = this.config.VONAGE_API_SECRET;
    const from = this.config.VONAGE_WHATSAPP_NUMBER;
    if (
      !this.isConfigured() ||
      key === undefined ||
      secret === undefined ||
      from === undefined
    ) {
      throw new ServiceUnavailableException('Vonage is not configured.');
    }
    if (secret === MOCK_SECRET) {
      return { waMessageId: `vonage.mock.${Date.now()}.${randomUUID()}` };
    }

    const response = await fetch(this.config.VONAGE_MESSAGES_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        channel: 'whatsapp',
        message_type: 'text',
        from: vonageDigits(from),
        to: vonageDigits(input.to),
        text: input.body,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      message_uuid?: string;
      title?: string;
      detail?: string;
    };
    if (!response.ok || payload.message_uuid === undefined) {
      this.logger.error(
        {
          status: response.status,
          title: payload.title,
          detail: payload.detail,
        },
        'Vonage WhatsApp send failed',
      );
      throw new ServiceUnavailableException(
        payload.detail ?? payload.title ?? 'Vonage WhatsApp send failed.',
      );
    }
    return { waMessageId: payload.message_uuid };
  }
}
