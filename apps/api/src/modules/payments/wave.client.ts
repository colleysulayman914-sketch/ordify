import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import type { CreateWaveSessionInput, WaveCheckoutSession } from './wave.types';

@Injectable()
export class WaveClient {
  private readonly logger = new Logger(WaveClient.name);
  private readonly mockSessions = new Map<string, WaveCheckoutSession>();

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isMock(): boolean {
    return this.config.WAVE_API_KEY === 'test-mock-token';
  }

  /** Test helper: override mock session state (no-op when not in mock mode). */
  mockSetSessionState(
    sessionId: string,
    state: {
      checkout_status?: WaveCheckoutSession['checkout_status'];
      payment_status?: string;
      amount?: string;
      currency?: string;
    },
  ): void {
    if (!this.isMock()) {
      return;
    }
    const existing = this.mockSessions.get(sessionId);
    if (existing === undefined) {
      return;
    }
    this.mockSessions.set(sessionId, {
      ...existing,
      ...(state.checkout_status !== undefined
        ? { checkout_status: state.checkout_status }
        : {}),
      ...(state.payment_status !== undefined
        ? { payment_status: state.payment_status }
        : {}),
      ...(state.amount !== undefined ? { amount: state.amount } : {}),
      ...(state.currency !== undefined ? { currency: state.currency } : {}),
    });
  }

  async createSession(
    input: CreateWaveSessionInput,
  ): Promise<WaveCheckoutSession> {
    const key = this.config.WAVE_API_KEY;
    if (key === undefined || key.length === 0) {
      throw new ServiceUnavailableException('WAVE_API_KEY is not configured.');
    }

    if (this.isMock()) {
      const id = `cos-mock-${Date.now()}`;
      const ttlMs = this.config.PAYMENT_SESSION_TTL_MINUTES * 60_000;
      const expires = new Date(Date.now() + ttlMs).toISOString();
      const session: WaveCheckoutSession = {
        id,
        amount: input.amount,
        currency: input.currency,
        checkout_status: 'open',
        payment_status: 'pending',
        client_reference: input.clientReference,
        wave_launch_url: `https://pay.wave.com/c/${id}`,
        when_expires: expires,
      };
      this.mockSessions.set(id, session);
      return session;
    }

    const body: Record<string, string> = {
      amount: input.amount,
      currency: input.currency,
      client_reference: input.clientReference,
    };
    if (input.successUrl !== undefined) {
      body.success_url = input.successUrl;
    }
    if (input.errorUrl !== undefined) {
      body.error_url = input.errorUrl;
    }
    if (input.restrictPayerMobile !== undefined) {
      body.restrict_payer_mobile = input.restrictPayerMobile;
    }

    return this.requestJson<WaveCheckoutSession>(
      'POST',
      '/v1/checkout/sessions',
      body,
    );
  }

  async getSession(sessionId: string): Promise<WaveCheckoutSession> {
    const key = this.config.WAVE_API_KEY;
    if (key === undefined || key.length === 0) {
      throw new ServiceUnavailableException('WAVE_API_KEY is not configured.');
    }

    if (this.isMock()) {
      const stored = this.mockSessions.get(sessionId);
      if (stored !== undefined) {
        return stored;
      }
      return {
        id: sessionId,
        amount: '0',
        currency: 'GMD',
        checkout_status: 'open',
        payment_status: 'pending',
        wave_launch_url: `https://pay.wave.com/c/${sessionId}`,
      };
    }

    return this.requestJson<WaveCheckoutSession>(
      'GET',
      `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    );
  }

  async expireSession(sessionId: string): Promise<void> {
    const key = this.config.WAVE_API_KEY;
    if (key === undefined || key.length === 0) {
      return;
    }
    if (this.isMock()) {
      const stored = this.mockSessions.get(sessionId);
      if (stored !== undefined) {
        this.mockSessions.set(sessionId, {
          ...stored,
          checkout_status: 'expired',
          payment_status: 'cancelled',
        });
      }
      return;
    }

    await this.requestJson<unknown>(
      'POST',
      `/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
    );
  }

  private async requestJson<T>(
    method: string,
    path: string,
    body?: Record<string, string>,
  ): Promise<T> {
    const key = this.config.WAVE_API_KEY!;
    const base = this.config.WAVE_API_BASE_URL.replace(/\/$/, '');
    const url = `${base}${path}`;

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const payload = (await response.json()) as T & {
      error?: { message?: string };
      message?: string;
    };

    if (!response.ok) {
      const message =
        payload.error?.message ??
        payload.message ??
        `Wave API ${method} ${path} failed (${String(response.status)})`;
      this.logger.error({ status: response.status, path }, message);
      throw new ServiceUnavailableException(message);
    }

    return payload;
  }
}
