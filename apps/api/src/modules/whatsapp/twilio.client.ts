import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { numberFromTwilioId, toE164, twilioNumberId } from './twilio';

const MOCK_TOKEN = 'test-mock-token';

/** Sends WhatsApp messages through Twilio (e.g. its WhatsApp sandbox). */
@Injectable()
export class TwilioWhatsAppClient {
  private readonly logger = new Logger(TwilioWhatsAppClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return (
      (this.config.TWILIO_ACCOUNT_SID ?? '') !== '' &&
      (this.config.TWILIO_AUTH_TOKEN ?? '') !== '' &&
      (this.config.TWILIO_WHATSAPP_NUMBER ?? '') !== ''
    );
  }

  /** "twilio:+14155238886" for the configured number, or null. */
  numberId(): string | null {
    const number = this.config.TWILIO_WHATSAPP_NUMBER;
    return this.isConfigured() && number !== undefined
      ? twilioNumberId(number)
      : null;
  }

  async send(input: {
    phoneNumberId: string;
    to: string;
    body: string;
  }): Promise<{ waMessageId: string }> {
    const sid = this.config.TWILIO_ACCOUNT_SID;
    const token = this.config.TWILIO_AUTH_TOKEN;
    if (!this.isConfigured() || sid === undefined || token === undefined) {
      throw new ServiceUnavailableException('Twilio is not configured.');
    }
    if (token === MOCK_TOKEN) {
      return { waMessageId: `twilio.mock.${Date.now()}.${randomUUID()}` };
    }

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          From: `whatsapp:${numberFromTwilioId(input.phoneNumberId)}`,
          To: `whatsapp:${toE164(input.to)}`,
          Body: input.body,
        }),
      },
    );
    const payload = (await response.json().catch(() => ({}))) as {
      sid?: string;
      code?: number;
      message?: string;
    };
    if (!response.ok || payload.sid === undefined) {
      this.logger.error(
        {
          status: response.status,
          code: payload.code,
          message: payload.message,
        },
        'Twilio WhatsApp send failed',
      );
      throw new ServiceUnavailableException(
        payload.message ?? 'Twilio WhatsApp send failed.',
      );
    }
    return { waMessageId: payload.sid };
  }
}
