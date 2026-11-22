import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';

export const MOCK_ACCESS_TOKEN = 'test-mock-token';
/** In mock mode this is the only verification code that is accepted. */
export const MOCK_VERIFICATION_CODE = '123456';

export type CodeMethod = 'SMS' | 'VOICE';

export interface AddPhoneNumberInput {
  countryCode: string;
  /** National number, digits only, without the country code. */
  nationalNumber: string;
  verifiedName: string;
}

export interface AddedPhoneNumber {
  phoneNumberId: string;
  /** The number was already in the WABA and its ownership code confirmed. */
  alreadyVerified: boolean;
}

export interface PhoneNumberInfo {
  displayPhoneNumber?: string;
  verifiedName?: string;
  nameStatus?: string;
  codeVerificationStatus?: string;
}

interface GraphError {
  message?: string;
  code?: number;
  error_user_msg?: string;
}

/** Graph error codes caused by Ordify's own setup, not by what the owner typed. */
const PLATFORM_ERROR_CODES = new Set([
  0, // AuthException
  10, // permission denied
  190, // invalid or expired access token
  200, // permission error
]);

/**
 * Adds, verifies and registers shop phone numbers in Ordify's WhatsApp
 * Business Account via the Cloud API.
 *
 * With WHATSAPP_ACCESS_TOKEN=test-mock-token no HTTP calls are made.
 */
@Injectable()
export class WhatsAppOnboardingClient {
  private readonly logger = new Logger(WhatsAppOnboardingClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isMock(): boolean {
    return this.config.WHATSAPP_ACCESS_TOKEN === MOCK_ACCESS_TOKEN;
  }

  /**
   * Adds the number to the WABA, or reuses it when it is already there (for
   * example added by hand in WhatsApp Manager). Meta rejects adding it twice.
   */
  async addPhoneNumber(input: AddPhoneNumberInput): Promise<AddedPhoneNumber> {
    if (this.isMock()) {
      return {
        phoneNumberId: `mock-${input.countryCode}${input.nationalNumber}`,
        alreadyVerified: false,
      };
    }
    const wabaId = this.wabaId();
    const existing = await this.findPhoneNumber(
      wabaId,
      `${input.countryCode}${input.nationalNumber}`,
    );
    if (existing !== undefined) {
      return existing;
    }
    const result = await this.request<{ id?: string }>(
      'POST',
      `${wabaId}/phone_numbers`,
      {
        cc: input.countryCode,
        phone_number: input.nationalNumber,
        verified_name: input.verifiedName,
      },
    );
    if (result.id === undefined || result.id.length === 0) {
      throw new ServiceUnavailableException(
        'WhatsApp did not return a phone number id.',
      );
    }
    return { phoneNumberId: result.id, alreadyVerified: false };
  }

  /**
   * Subscribes this Meta app to the WABA's webhooks. Without it Meta never
   * delivers inbound messages for the WABA's numbers. Safe to repeat.
   */
  async subscribeApp(): Promise<void> {
    if (this.isMock()) return;
    await this.request('POST', `${this.wabaId()}/subscribed_apps`);
  }

  private async findPhoneNumber(
    wabaId: string,
    fullNumber: string,
  ): Promise<AddedPhoneNumber | undefined> {
    const result = await this.request<{
      data?: Array<{
        id?: string;
        display_phone_number?: string;
        code_verification_status?: string;
      }>;
    }>(
      'GET',
      `${wabaId}/phone_numbers?fields=id,display_phone_number,code_verification_status&limit=100`,
    );
    const match = (result.data ?? []).find(
      (row) =>
        row.id !== undefined &&
        (row.display_phone_number ?? '').replace(/\D/g, '') === fullNumber,
    );
    if (match?.id === undefined) return undefined;
    return {
      phoneNumberId: match.id,
      alreadyVerified: match.code_verification_status === 'VERIFIED',
    };
  }

  private wabaId(): string {
    const wabaId = this.config.WHATSAPP_BUSINESS_ACCOUNT_ID;
    if (wabaId === undefined) {
      throw new ServiceUnavailableException(
        'WHATSAPP_BUSINESS_ACCOUNT_ID is not configured.',
      );
    }
    return wabaId;
  }

  async requestCode(phoneNumberId: string, method: CodeMethod): Promise<void> {
    if (this.isMock()) return;
    await this.request('POST', `${phoneNumberId}/request_code`, {
      code_method: method,
      language: 'en',
    });
  }

  async verifyCode(phoneNumberId: string, code: string): Promise<void> {
    if (this.isMock()) {
      if (code !== MOCK_VERIFICATION_CODE) {
        throw new BadRequestException('That code is not correct.');
      }
      return;
    }
    await this.request('POST', `${phoneNumberId}/verify_code`, { code });
  }

  async register(phoneNumberId: string): Promise<void> {
    if (this.isMock()) return;
    const pin = this.config.WHATSAPP_TWO_STEP_PIN;
    if (pin === undefined) {
      throw new ServiceUnavailableException(
        'WHATSAPP_TWO_STEP_PIN is not configured.',
      );
    }
    await this.request('POST', `${phoneNumberId}/register`, {
      messaging_product: 'whatsapp',
      pin,
    });
  }

  async getPhoneNumber(phoneNumberId: string): Promise<PhoneNumberInfo> {
    if (this.isMock()) {
      // No codeVerificationStatus: mock mode keeps no state, so a wrong code
      // must never be treated as "already verified".
      return { nameStatus: 'APPROVED' };
    }
    const result = await this.request<{
      display_phone_number?: string;
      verified_name?: string;
      name_status?: string;
      code_verification_status?: string;
    }>(
      'GET',
      `${phoneNumberId}?fields=display_phone_number,verified_name,name_status,code_verification_status`,
    );
    return {
      displayPhoneNumber: result.display_phone_number,
      verifiedName: result.verified_name,
      nameStatus: result.name_status,
      codeVerificationStatus: result.code_verification_status,
    };
  }

  private async request<T = unknown>(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const token = this.config.WHATSAPP_ACCESS_TOKEN;
    if (token === undefined) {
      throw new ServiceUnavailableException(
        'WHATSAPP_ACCESS_TOKEN is not configured.',
      );
    }

    const url = `https://graph.facebook.com/${this.config.WHATSAPP_API_VERSION}/${path}`;
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch (error) {
      this.logger.error(
        { err: error instanceof Error ? error.message : String(error), path },
        'WhatsApp Graph API request failed',
      );
      throw new ServiceUnavailableException(
        'Could not reach WhatsApp. Please try again.',
      );
    }

    const payload = (await response.json().catch(() => ({}))) as T & {
      error?: GraphError;
    };

    if (!response.ok) {
      const error = payload.error ?? {};
      this.logger.warn(
        { status: response.status, code: error.code, message: error.message },
        'WhatsApp Graph API returned an error',
      );
      const message =
        error.error_user_msg ?? error.message ?? 'WhatsApp request failed.';
      // Problems the owner can fix (wrong code, number already on WhatsApp,
      // number cap reached) come back as 400. Setup or Meta-side problems
      // are 503 so the dashboard says "try again later".
      if (
        response.status >= 500 ||
        (error.code !== undefined && PLATFORM_ERROR_CODES.has(error.code))
      ) {
        throw new ServiceUnavailableException(message);
      }
      throw new BadRequestException(message);
    }

    return payload;
  }
}
