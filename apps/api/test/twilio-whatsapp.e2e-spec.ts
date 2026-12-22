import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { PrismaService } from './../src/common/prisma';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

const AUTH_TOKEN = 'test-mock-token';
const WEBHOOK_URL = 'https://ordify.example.test/v1/whatsapp/twilio/webhook';

function sign(params: Record<string, string>): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], WEBHOOK_URL);
  return createHmac('sha1', AUTH_TOKEN).update(data).digest('base64');
}

describe('WhatsApp through the Twilio sandbox (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: { Authorization: string };
  let businessId: string;
  const stamp = String(Date.now()).slice(-7);
  // Unique per run, as only one shop can use a sandbox number at a time.
  const sandbox = `+1999${stamp}`;
  const customer = `2205${stamp.slice(-6)}`;
  let counter = 0;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-mock-token';
    process.env.TWILIO_ACCOUNT_SID = 'AC-test';
    process.env.TWILIO_AUTH_TOKEN = AUTH_TOKEN;
    process.env.TWILIO_WHATSAPP_NUMBER = sandbox;
    process.env.TWILIO_WEBHOOK_URL = WEBHOOK_URL;
    // Vonage would win over Twilio for the sandbox button.
    delete process.env.VONAGE_API_KEY;
    delete process.env.VONAGE_API_SECRET;
    delete process.env.VONAGE_WHATSAPP_NUMBER;
    delete process.env.VONAGE_WEBHOOK_TOKEN;

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
    prisma = app.get(PrismaService);

    const register = await http()
      .post('/v1/auth/register')
      .send({
        email: `twilio-${Date.now()}@example.com`,
        password: 'password123',
        name: 'Sandbox Owner',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${register.body.accessToken as string}` };

    const business = await http()
      .post('/v1/businesses')
      .set(auth)
      .send({
        name: 'Sandbox Cuts',
        slug: `sandbox-cuts-${Date.now()}`,
        category: 'BARBER_SALON',
        ...uniqueWhatsAppNumber(),
      })
      .expect(201);
    businessId = business.body.id as string;

    await http()
      .post(`/v1/businesses/${businessId}/services`)
      .set(auth)
      .send({ name: 'Skin fade', priceCents: 20000, durationMinutes: 45 })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Post a signed Twilio webhook; returns the shop's newest reply, or null. */
  async function send(
    body: string,
    extra: Record<string, string> = {},
    signature?: string,
  ): Promise<{ status: number; reply: string | null; sid: string }> {
    counter += 1;
    const sid = `SMtest${stamp}${counter}`;
    const params: Record<string, string> = {
      MessageSid: sid,
      From: `whatsapp:+${customer}`,
      To: `whatsapp:${sandbox}`,
      Body: body,
      ProfileName: 'Awa',
      WaId: customer,
      NumMedia: '0',
      ...extra,
    };
    const res = await http()
      .post('/v1/whatsapp/twilio/webhook')
      .type('form')
      .set('X-Twilio-Signature', signature ?? sign(params))
      .send(params);
    if (res.status !== 200) return { status: res.status, reply: null, sid };
    expect(res.headers['content-type']).toContain('text/xml');

    const inbound = await prisma.message.findUnique({
      where: { waMessageId: sid },
    });
    if (inbound === null) return { status: res.status, reply: null, sid };
    const reply = await prisma.message.findFirst({
      where: {
        conversationId: inbound.conversationId,
        direction: 'OUTBOUND',
        createdAt: { gte: inbound.createdAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { status: res.status, reply: reply?.body ?? null, sid };
  }

  it('offers the sandbox and connects the shop to it', async () => {
    const before = await http()
      .get(`/v1/businesses/${businessId}/whatsapp`)
      .set(auth)
      .expect(200);
    expect(before.body.sandbox).toEqual({
      available: true,
      inUse: false,
      provider: 'twilio',
      number: sandbox,
    });

    const on = await http()
      .post(`/v1/businesses/${businessId}/whatsapp/sandbox`)
      .set(auth)
      .expect(200);
    expect(on.body).toMatchObject({
      status: 'CONNECTED',
      phoneNumberId: `twilio:${sandbox}`,
      sandbox: {
        available: true,
        inUse: true,
        provider: 'twilio',
        number: sandbox,
      },
    });
  });

  it('rejects messages without a valid Twilio signature', async () => {
    const { status } = await send('services', {}, 'not-a-signature');
    expect(status).toBe(400);
  });

  it('answers a WhatsApp message through Twilio', async () => {
    const { status, reply, sid } = await send('services');
    expect(status).toBe(200);
    expect(reply).toContain('Skin fade');

    const inbound = await prisma.message.findUniqueOrThrow({
      where: { waMessageId: sid },
      include: { conversation: { include: { customer: true } } },
    });
    expect(inbound.conversation.businessId).toBe(businessId);
    expect(inbound.conversation.customer).toMatchObject({
      phone: customer,
      name: 'Awa',
    });
    const outbound = await prisma.message.findFirstOrThrow({
      where: { conversationId: inbound.conversationId, direction: 'OUTBOUND' },
      orderBy: { createdAt: 'desc' },
    });
    expect(outbound.waMessageId).toMatch(/^twilio\.mock\./);
  });

  it('stores a shared location pin for home visits', async () => {
    const { sid } = await send('', {
      Latitude: '13.4412',
      Longitude: '-16.7203',
      Label: 'Awa house',
      Address: 'Kololi',
    });
    const inbound = await prisma.message.findUniqueOrThrow({
      where: { waMessageId: sid },
    });
    expect(inbound.type).toBe('LOCATION');
    expect(inbound.body).toBe(
      '📍 Shared location: Awa house, Kololi (13.4412, -16.7203)',
    );
  });

  it('sends staff replies from the inbox through Twilio', async () => {
    const chats = await http()
      .get(`/v1/businesses/${businessId}/conversations`)
      .set(auth)
      .expect(200);
    const chat = (chats.body as Array<{ id: string }>)[0];
    const reply = await http()
      .post(`/v1/businesses/${businessId}/conversations/${chat.id}/messages`)
      .set(auth)
      .send({ body: 'Hi Awa, this is the barber.' })
      .expect(201);
    expect(reply.body.sender).toBe('staff');
  });

  it('can stop using the sandbox', async () => {
    const off = await http()
      .delete(`/v1/businesses/${businessId}/whatsapp/sandbox`)
      .set(auth)
      .expect(200);
    expect(off.body).toMatchObject({
      status: 'NOT_STARTED',
      phoneNumberId: null,
      sandbox: { inUse: false },
    });
    // Messages to the sandbox are now ignored rather than answered.
    const { status, reply } = await send('services');
    expect(status).toBe(200);
    expect(reply).toBeNull();
  });
});
