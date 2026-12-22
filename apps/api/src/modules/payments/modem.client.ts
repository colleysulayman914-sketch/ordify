import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import type { ModemChargeInput, ModemChargeResult } from './modem.types';

/** The request may have reached Modem. Do not send another charge. */
export class ModemChargeUnknownError extends Error {
  constructor(
    message = 'Modem Pay did not confirm whether the charge was sent.',
  ) {
    super(message);
    this.name = 'ModemChargeUnknownError';
  }
}

/** Modem refused the charge before taking money. A corrected number can be tried. */
export class ModemChargeRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModemChargeRejectedError';
  }
}

const CHARGE_TIMEOUT_MS = 20_000;

@Injectable()
export class ModemClient {
  private readonly logger = new Logger(ModemClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isMock(): boolean {
    return this.config.MODEM_SECRET_KEY === 'test-mock-token';
  }

  async createDirectCharge(
    input: ModemChargeInput,
  ): Promise<ModemChargeResult> {
    const key = this.config.MODEM_SECRET_KEY;
    if (key === undefined || key.length === 0) {
      throw new ServiceUnavailableException(
        'MODEM_SECRET_KEY is not configured.',
      );
    }

    if (this.isMock()) {
      const ttlMs = this.config.PAYMENT_SESSION_TTL_MINUTES * 60_000;
      return {
        paymentIntentId: `mpi-mock-${input.clientReference}`,
        expiresAt: new Date(Date.now() + ttlMs).toISOString(),
        paymentLink: null,
      };
    }

    const base = this.config.MODEM_API_BASE_URL.replace(/\/$/, '');
    const url = `${base}/v1/payments`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data: {
            amount: input.amountDalasis,
            currency: input.currency,
            network: input.network,
            account_number: input.accountNumber,
            metadata: { client_reference: input.clientReference },
            from_sdk: false,
          },
        }),
        signal: AbortSignal.timeout(CHARGE_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        { err: error instanceof Error ? error.message : String(error) },
        'Modem Pay charge request failed before a response',
      );
      throw new ModemChargeUnknownError();
    }

    let body: {
      message?: string;
      data?: {
        id?: string;
        payment_intent_id?: string;
        payment_link?: string;
        expires_at?: string;
      };
    };
    try {
      body = (await response.json()) as typeof body;
    } catch {
      if (response.status >= 500) {
        throw new ModemChargeUnknownError();
      }
      throw new ModemChargeRejectedError(
        'Modem Pay rejected the charge request.',
      );
    }

    if (response.status >= 500) {
      this.logger.error(
        { status: response.status },
        'Modem Pay charge returned a server error',
      );
      throw new ModemChargeUnknownError();
    }

    if (!response.ok) {
      throw new ModemChargeRejectedError(
        'Modem Pay rejected the mobile-money number.',
      );
    }

    const data = body.data;
    const paymentIntentId = intentId(data);
    if (paymentIntentId === undefined) {
      this.logger.error(
        { status: response.status },
        'Modem Pay charge response missing a payment intent id',
      );
      throw new ModemChargeUnknownError(
        'Modem Pay accepted the request without a payment intent id.',
      );
    }

    return {
      paymentIntentId,
      expiresAt: data?.expires_at ?? null,
      paymentLink: safeLink(data?.payment_link),
    };
  }
}

/** Only an https link is followed from our checkout page. */
function safeLink(value: string | undefined): string | null {
  if (value === undefined) return null;
  try {
    return new URL(value).protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}

function intentId(
  data:
    | {
        id?: string;
        payment_intent_id?: string;
        payment_link?: string;
      }
    | undefined,
): string | undefined {
  if (data === undefined) {
    return undefined;
  }
  if (
    data.payment_intent_id !== undefined &&
    data.payment_intent_id.length > 0
  ) {
    return data.payment_intent_id;
  }
  if (data.id !== undefined && data.id.length > 0) {
    return data.id;
  }
  if (data.payment_link === undefined) {
    return undefined;
  }
  const match =
    /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(
      data.payment_link,
    );
  return match?.[1];
}
