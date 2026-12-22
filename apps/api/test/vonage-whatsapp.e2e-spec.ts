import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { PrismaService } from './../src/common/prisma';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

const TOKEN = 'vonage-e2e-webhook-token-123';

describe('WhatsApp through the Vonage sandbox (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: { Authorization: string };
  let businessId: string;
  const stamp = String(Date.now()).slice(-7);
  // Unique per run, as only one shop can use a sandbox number at a time.
  const sandbox = `1888${stamp}`;
  const customer = `2203${stamp.slice(-6)}`;
  let counter = 0;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-mock-token';
    process.env.VONAGE_API_KEY = 'key-test';
    process.env.VONAGE_API_SECRET = 'test-mock-token';
    process.env.VONAGE_WHATSAPP_NUMBER = sandbox;
    process.env.VONAGE_WEBHOOK_TOKEN = TOKEN;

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
        email: `vonage-${Date.now()}@example.com`,
        password: 'password123',
        name: 'Vonage Owner',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${register.body.accessToken as string}` };

    const business = await http()
      .post('/v1/businesses')
      .set(auth)
      .send({
        name: 'Vonage Cuts',
        slug: `vonage-cuts-${Date.now()}`,
        category: 'BARBER_SALON',
        ...uniqueWhatsAppNumber(),
      })
      .expect(201);
    businessId = business.body.id as string;

    await http()
      .post(`/v1/businesses/${businessId}/services`)
      .set(auth)
      .send({ name: 'Beard trim', priceCents: 7500, durationMinutes: 15 })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Post a Vonage inbound webhook; returns the shop's newest reply, or null. */
  async function send(
    extra: Record<string, unknown>,
    token = TOKEN,
  ): Promise<{ status: number; reply: string | null; id: string }> {
    counter += 1;
    const id = `vonage-e2e-${stamp}-${counter}`;
    const res = await http()
      .post(`/v1/whatsapp/vonage/inbound?token=${encodeURIComponent(token)}`)
      .send({
        channel: 'whatsapp',
        message_uuid: id,
        to: sandbox,
        from: customer,
        timestamp: new Date().toISOString(),
        profile: { name: 'Lamin' },
        ...extra,
      });
    if (res.status !== 200) return { status: res.status, reply: null, id };

    const inbound = await prisma.message.findUnique({
      where: { waMessageId: id },
    });
    if (inbound === null) return { status: res.status, reply: null, id };
    const reply = await prisma.message.findFirst({
      where: {
        conversationId: inbound.conversationId,
        direction: 'OUTBOUND',
        createdAt: { gte: inbound.createdAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { status: res.status, reply: reply?.body ?? null, id };
  }

  it('offers the Vonage sandbox and connects the shop to it', async () => {
    const on = await http()
      .post(`/v1/businesses/${businessId}/whatsapp/sandbox`)
      .set(auth)
      .expect(200);
    expect(on.body).toMatchObject({
      status: 'CONNECTED',
      phoneNumberId: `vonage:+${sandbox}`,
      sandbox: {
        available: true,
        inUse: true,
        provider: 'vonage',
        number: `+${sandbox}`,
      },
    });
  });

  it('rejects webhooks without the secret token', async () => {
    const { status } = await send(
      { message_type: 'text', text: 'services' },
      'wrong-token-wrong-token',
    );
    expect(status).toBe(400);
    await http()
      .post('/v1/whatsapp/vonage/status?token=nope')
      .send({ status: 'delivered' })
      .expect(400);
    await http()
      .post(`/v1/whatsapp/vonage/status?token=${TOKEN}`)
      .send({ status: 'delivered' })
      .expect(200);
  });

  it('answers a WhatsApp message through Vonage', async () => {
    const { status, reply, id } = await send({
      message_type: 'text',
      text: 'services',
    });
    expect(status).toBe(200);
    expect(reply).toContain('Beard trim');

    const inbound = await prisma.message.findUniqueOrThrow({
      where: { waMessageId: id },
      include: { conversation: { include: { customer: true } } },
    });
    expect(inbound.conversation.customer).toMatchObject({
      phone: customer,
      name: 'Lamin',
    });
    const outbound = await prisma.message.findFirstOrThrow({
      where: { conversationId: inbound.conversationId, direction: 'OUTBOUND' },
      orderBy: { createdAt: 'desc' },
    });
    expect(outbound.waMessageId).toMatch(/^vonage\.mock\./);
  });

  it('stores a shared location for home visits', async () => {
    const { id } = await send({
      message_type: 'location',
      location: { lat: 13.4412, long: -16.7203, name: 'Lamin house' },
    });
    const inbound = await prisma.message.findUniqueOrThrow({
      where: { waMessageId: id },
    });
    expect(inbound.type).toBe('LOCATION');
    expect(inbound.body).toBe(
      '📍 Shared location: Lamin house (13.4412, -16.7203)',
    );
  });

  it('can stop using the sandbox', async () => {
    await http()
      .delete(`/v1/businesses/${businessId}/whatsapp/sandbox`)
      .set(auth)
      .expect(200);
    const { status, reply } = await send({
      message_type: 'text',
      text: 'services',
    });
    expect(status).toBe(200);
    expect(reply).toBeNull();
  });
});
