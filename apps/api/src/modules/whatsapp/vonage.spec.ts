import type { AppConfig } from '../../common/config';
import {
  isVonageNumberId,
  vonageDigits,
  vonageNumberId,
  vonageTokenMatches,
} from './vonage';
import { VonageWhatsAppClient } from './vonage.client';

describe('Vonage helpers', () => {
  it('builds number ids and Vonage-style numbers', () => {
    expect(vonageNumberId('14157386102')).toBe('vonage:+14157386102');
    expect(vonageNumberId('+1 415 738 6102')).toBe('vonage:+14157386102');
    expect(isVonageNumberId('vonage:+14157386102')).toBe(true);
    expect(isVonageNumberId('twilio:+14155238886')).toBe(false);
    expect(vonageDigits('+220 765 4321')).toBe('2207654321');
  });

  it('checks the webhook token', () => {
    const token = 'a-long-secret-token-123';
    expect(vonageTokenMatches(token, token)).toBe(true);
    expect(vonageTokenMatches(token, 'a-long-secret-token-124')).toBe(false);
    expect(vonageTokenMatches(token, undefined)).toBe(false);
    expect(vonageTokenMatches(token, ['x'])).toBe(false);
    expect(vonageTokenMatches(undefined, token)).toBe(false);
  });
});

describe('VonageWhatsAppClient', () => {
  const config = {
    VONAGE_API_KEY: 'key1',
    VONAGE_API_SECRET: 'secret1',
    VONAGE_WHATSAPP_NUMBER: '+14157386102',
    VONAGE_WEBHOOK_TOKEN: 'a-long-secret-token-123',
    VONAGE_MESSAGES_URL: 'https://messages-sandbox.nexmo.com/v1/messages',
  } as AppConfig;

  afterEach(() => jest.restoreAllMocks());

  it('needs all four settings', () => {
    expect(new VonageWhatsAppClient(config).numberId()).toBe(
      'vonage:+14157386102',
    );
    expect(
      new VonageWhatsAppClient({
        ...config,
        VONAGE_WEBHOOK_TOKEN: undefined,
      } as AppConfig).numberId(),
    ).toBeNull();
  });

  it('sends a WhatsApp text through the Messages API', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({ message_uuid: 'uuid-1' }),
    } as Response);

    await expect(
      new VonageWhatsAppClient(config).send({
        phoneNumberId: 'vonage:+14157386102',
        to: '2207654321',
        body: 'Hello',
      }),
    ).resolves.toEqual({ waMessageId: 'uuid-1' });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://messages-sandbox.nexmo.com/v1/messages');
    expect(JSON.parse(init!.body as string)).toEqual({
      channel: 'whatsapp',
      message_type: 'text',
      from: '14157386102',
      to: '2207654321',
      text: 'Hello',
    });
    expect((init!.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('key1:secret1').toString('base64')}`,
    );
  });

  it('reports Vonage errors', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        title: 'Invalid sender',
        detail: 'The number is not allow-listed',
      }),
    } as Response);
    await expect(
      new VonageWhatsAppClient(config).send({
        phoneNumberId: 'vonage:+14157386102',
        to: '2207654321',
        body: 'Hello',
      }),
    ).rejects.toThrow('The number is not allow-listed');
  });
});
