import { createHmac } from 'node:crypto';
import type { AppConfig } from '../../common/config';
import {
  isTwilioNumberId,
  numberFromTwilioId,
  twilioNumberId,
  verifyTwilioSignature,
} from './twilio';
import { TwilioWhatsAppClient } from './twilio.client';

function sign(token: string, url: string, params: Record<string, string>) {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return createHmac('sha1', token).update(data).digest('base64');
}

describe('Twilio helpers', () => {
  it('builds and reads twilio number ids', () => {
    expect(twilioNumberId('whatsapp:+1 415 523 8886')).toBe(
      'twilio:+14155238886',
    );
    expect(numberFromTwilioId('twilio:+14155238886')).toBe('+14155238886');
    expect(isTwilioNumberId('twilio:+14155238886')).toBe(true);
    expect(isTwilioNumberId('123456789')).toBe(false);
    expect(isTwilioNumberId(null)).toBe(false);
  });

  it("checks Twilio's request signature", () => {
    const url = 'https://ordify.onrender.com/v1/whatsapp/twilio/webhook';
    const params = {
      MessageSid: 'SM1',
      From: 'whatsapp:+2207654321',
      To: 'whatsapp:+14155238886',
      Body: 'Hi',
    };
    const signature = sign('secret-token', url, params);
    expect(
      verifyTwilioSignature({
        authToken: 'secret-token',
        url,
        params,
        signature,
      }),
    ).toBe(true);
    expect(
      verifyTwilioSignature({
        authToken: 'secret-token',
        url,
        params: { ...params, Body: 'Changed' },
        signature,
      }),
    ).toBe(false);
    expect(
      verifyTwilioSignature({
        authToken: 'secret-token',
        url: `${url}?x=1`,
        params,
        signature,
      }),
    ).toBe(false);
    expect(
      verifyTwilioSignature({
        authToken: 'secret-token',
        url,
        params,
        signature: undefined,
      }),
    ).toBe(false);
  });
});

describe('TwilioWhatsAppClient', () => {
  const config = {
    TWILIO_ACCOUNT_SID: 'AC123',
    TWILIO_AUTH_TOKEN: 'real-token',
    TWILIO_WHATSAPP_NUMBER: '+14155238886',
  } as AppConfig;

  afterEach(() => jest.restoreAllMocks());

  it('is only configured with all three settings', () => {
    expect(new TwilioWhatsAppClient(config).numberId()).toBe(
      'twilio:+14155238886',
    );
    expect(
      new TwilioWhatsAppClient({
        ...config,
        TWILIO_AUTH_TOKEN: undefined,
      } as AppConfig).numberId(),
    ).toBeNull();
  });

  it('sends a WhatsApp message through the Twilio API', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ sid: 'SM999' }),
    } as Response);

    await expect(
      new TwilioWhatsAppClient(config).send({
        phoneNumberId: 'twilio:+14155238886',
        to: '2207654321',
        body: 'Hello',
      }),
    ).resolves.toEqual({ waMessageId: 'SM999' });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe(
      'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json',
    );
    expect(String(init!.body)).toBe(
      'From=whatsapp%3A%2B14155238886&To=whatsapp%3A%2B2207654321&Body=Hello',
    );
    expect((init!.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('AC123:real-token').toString('base64')}`,
    );
  });

  it('reports Twilio errors', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ code: 63015, message: 'Recipient has not joined' }),
    } as Response);
    await expect(
      new TwilioWhatsAppClient(config).send({
        phoneNumberId: 'twilio:+14155238886',
        to: '2207654321',
        body: 'Hello',
      }),
    ).rejects.toThrow('Recipient has not joined');
  });
});
