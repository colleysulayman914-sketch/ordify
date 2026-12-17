import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AppConfig } from '../../common/config';
import { WhatsAppOnboardingClient } from './whatsapp-onboarding.client';

function client(overrides: Partial<AppConfig> = {}) {
  return new WhatsAppOnboardingClient({
    WHATSAPP_ACCESS_TOKEN: 'real-token',
    WHATSAPP_API_VERSION: 'v21.0',
    WHATSAPP_BUSINESS_ACCOUNT_ID: 'waba-1',
    WHATSAPP_TWO_STEP_PIN: '654321',
    ...overrides,
  } as AppConfig);
}

function mockFetch(status: number, body: unknown) {
  return jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response);
}

describe('WhatsAppOnboardingClient', () => {
  afterEach(() => jest.restoreAllMocks());

  describe('mock mode', () => {
    const mock = client({ WHATSAPP_ACCESS_TOKEN: 'test-mock-token' });

    it('makes no HTTP calls and only accepts 123456', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch');
      await expect(
        mock.addPhoneNumber({
          countryCode: '220',
          nationalNumber: '7654321',
          verifiedName: 'Shop',
        }),
      ).resolves.toEqual({
        phoneNumberId: 'mock-2207654321',
        alreadyVerified: false,
      });
      await mock.subscribeApp();
      await mock.requestCode('mock-1', 'SMS');
      await expect(mock.verifyCode('mock-1', '000000')).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        mock.verifyCode('mock-1', '123456'),
      ).resolves.toBeUndefined();
      await mock.register('mock-1');
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  it('adds a number to the WhatsApp Business Account', async () => {
    const fetchSpy = mockFetch(200, { data: [] });
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    } as Response);
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 'pn-9' }),
    } as Response);
    await expect(
      client().addPhoneNumber({
        countryCode: '220',
        nationalNumber: '7654321',
        verifiedName: 'Fatou Shop',
      }),
    ).resolves.toEqual({ phoneNumberId: 'pn-9', alreadyVerified: false });
    expect(fetchSpy.mock.calls[0][0]).toBe(
      'https://graph.facebook.com/v21.0/waba-1/phone_numbers?fields=id,display_phone_number,code_verification_status&limit=100',
    );
    const [url, init] = fetchSpy.mock.calls[1];
    expect(url).toBe('https://graph.facebook.com/v21.0/waba-1/phone_numbers');
    expect(JSON.parse(init!.body as string)).toEqual({
      cc: '220',
      phone_number: '7654321',
      verified_name: 'Fatou Shop',
    });
  });

  it('reuses a number that is already in the WhatsApp Business Account', async () => {
    const fetchSpy = mockFetch(200, {
      data: [
        { id: 'pn-other', display_phone_number: '+220 300 0000' },
        {
          id: 'pn-7',
          display_phone_number: '+220 765 4321',
          code_verification_status: 'VERIFIED',
        },
      ],
    });
    await expect(
      client().addPhoneNumber({
        countryCode: '220',
        nationalNumber: '7654321',
        verifiedName: 'Fatou Shop',
      }),
    ).resolves.toEqual({ phoneNumberId: 'pn-7', alreadyVerified: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('subscribes the app to the WhatsApp Business Account webhooks', async () => {
    const fetchSpy = mockFetch(200, { success: true });
    await client().subscribeApp();
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v21.0/waba-1/subscribed_apps');
    expect(init!.method).toBe('POST');
  });

  it('registers with the configured PIN', async () => {
    const fetchSpy = mockFetch(200, { success: true });
    await client().register('pn-9');
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v21.0/pn-9/register');
    expect(JSON.parse(init!.body as string)).toEqual({
      messaging_product: 'whatsapp',
      pin: '654321',
    });
  });

  it('turns owner-fixable Graph errors into 400', async () => {
    mockFetch(400, { error: { code: 136025, message: 'Verify code error' } });
    await expect(client().verifyCode('pn-9', '111111')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('turns token problems and Meta outages into 503', async () => {
    mockFetch(401, { error: { code: 190, message: 'Invalid token' } });
    await expect(client().requestCode('pn-9', 'SMS')).rejects.toThrow(
      ServiceUnavailableException,
    );
    mockFetch(500, {});
    await expect(client().requestCode('pn-9', 'SMS')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('needs the account id and PIN to be configured', async () => {
    await expect(
      client({ WHATSAPP_BUSINESS_ACCOUNT_ID: undefined }).addPhoneNumber({
        countryCode: '220',
        nationalNumber: '7654321',
        verifiedName: 'Shop',
      }),
    ).rejects.toThrow('WHATSAPP_BUSINESS_ACCOUNT_ID');
    await expect(
      client({ WHATSAPP_TWO_STEP_PIN: undefined }).register('pn-9'),
    ).rejects.toThrow('WHATSAPP_TWO_STEP_PIN');
  });
});
