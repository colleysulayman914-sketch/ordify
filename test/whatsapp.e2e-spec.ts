import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { newId } from './../src/common/ids';
import { PrismaService } from './../src/common/prisma';
import {
  BillingInterval,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from './../src/generated/prisma/client';

const VERIFY_TOKEN =
  process.env.WHATSAPP_VERIFY_TOKEN ?? 'ci-whatsapp-verify-token';
const APP_SECRET =
  process.env.WHATSAPP_APP_SECRET ?? 'ci-whatsapp-app-secret-for-tests!!';
const PHONE_NUMBER_ID = 'seed-wa-phone-number-id';

describe('WhatsApp webhook (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let businessId: string;

  beforeAll(async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = VERIFY_TOKEN;
    process.env.WHATSAPP_APP_SECRET = APP_SECRET;
    process.env.WHATSAPP_ACCESS_TOKEN =
      process.env.WHATSAPP_ACCESS_TOKEN ?? 'test-mock-token';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();

    prisma = app.get(PrismaService);

    const business = await prisma.business.upsert({
      where: { slug: 'wa-e2e-shop' },
      create: {
        id: newId(),
        name: 'WA E2E Shop',
        slug: 'wa-e2e-shop',
        whatsappPhoneNumberId: PHONE_NUMBER_ID,
      },
      update: { whatsappPhoneNumberId: PHONE_NUMBER_ID },
    });
    businessId = business.id;

    const now = new Date();
    await prisma.businessSubscription.upsert({
      where: { businessId },
      create: {
        id: newId(),
        businessId,
        status: SubscriptionStatus.ACTIVE,
        planTier: SubscriptionPlanTier.BUSINESS,
        billingInterval: BillingInterval.MONTHLY,
        amountCents: 99900,
        currency: 'GMD',
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60_000),
      },
      update: {
        status: SubscriptionStatus.ACTIVE,
        planTier: SubscriptionPlanTier.BUSINESS,
        billingInterval: BillingInterval.MONTHLY,
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60_000),
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('verifies the Meta webhook challenge', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/whatsapp/webhook')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': VERIFY_TOKEN,
        'hub.challenge': 'challenge-token-123',
      })
      .expect(200);

    expect(res.text).toBe('challenge-token-123');
  });

  it('rejects an invalid verify token', async () => {
    await request(app.getHttpServer())
      .get('/v1/whatsapp/webhook')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'wrong',
        'hub.challenge': 'challenge-token-123',
      })
      .expect(400);
  });

  it('rejects POST with a bad signature', async () => {
    await request(app.getHttpServer())
      .post('/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=deadbeef')
      .send({ object: 'whatsapp_business_account' })
      .expect(400);
  });

  it('ingests an inbound text message and sends a mock AI reply', async () => {
    const waMessageId = `wamid.e2e.${Date.now()}`;
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: {
                  display_phone_number: '2201234567',
                  phone_number_id: PHONE_NUMBER_ID,
                },
                contacts: [
                  {
                    profile: { name: 'E2E Buyer' },
                    wa_id: '2205550011',
                  },
                ],
                messages: [
                  {
                    from: '2205550011',
                    id: waMessageId,
                    timestamp: '1710000000',
                    type: 'text',
                    text: { body: 'help' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const raw = Buffer.from(JSON.stringify(payload));
    const signature =
      'sha256=' + createHmac('sha256', APP_SECRET).update(raw).digest('hex');

    await request(app.getHttpServer())
      .post('/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', signature)
      .send(payload)
      .expect(200);

    const inbound = await prisma.message.findUnique({
      where: { waMessageId },
    });
    expect(inbound).not.toBeNull();
    expect(inbound?.body).toBe('help');
    expect(inbound?.direction).toBe('INBOUND');

    const conversation = await prisma.conversation.findFirst({
      where: { businessId, customer: { phone: '2205550011' } },
    });
    expect(conversation).not.toBeNull();

    const outbound = await prisma.message.findFirst({
      where: {
        conversationId: conversation!.id,
        direction: 'OUTBOUND',
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(outbound).not.toBeNull();
    expect(outbound?.body).toContain('search rice');
    expect(outbound?.rawPayload).toMatchObject({
      ai: true,
      provider: 'mock',
    });
  });

  it('responds to cart via the mock AI tools path', async () => {
    const waMessageId = `wamid.e2e.cart.${Date.now()}`;
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: PHONE_NUMBER_ID },
                contacts: [
                  { wa_id: '2205550022', profile: { name: 'Cart Buyer' } },
                ],
                messages: [
                  {
                    from: '2205550022',
                    id: waMessageId,
                    type: 'text',
                    text: { body: 'cart' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const raw = Buffer.from(JSON.stringify(payload));
    const signature =
      'sha256=' + createHmac('sha256', APP_SECRET).update(raw).digest('hex');

    await request(app.getHttpServer())
      .post('/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', signature)
      .send(payload)
      .expect(200);

    const conversation = await prisma.conversation.findFirst({
      where: { businessId, customer: { phone: '2205550022' } },
    });
    expect(conversation).not.toBeNull();

    const outbound = await prisma.message.findFirst({
      where: {
        conversationId: conversation!.id,
        direction: 'OUTBOUND',
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(outbound?.body).toMatch(/cart/i);
  });

  it('is idempotent for duplicate wa_message_id', async () => {
    const waMessageId = `wamid.e2e.dup.${Date.now()}`;
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: PHONE_NUMBER_ID },
                contacts: [{ wa_id: '2205550099', profile: { name: 'Dup' } }],
                messages: [
                  {
                    from: '2205550099',
                    id: waMessageId,
                    type: 'text',
                    text: { body: 'once' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const raw = Buffer.from(JSON.stringify(payload));
    const signature =
      'sha256=' + createHmac('sha256', APP_SECRET).update(raw).digest('hex');

    const post = () =>
      request(app.getHttpServer())
        .post('/v1/whatsapp/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', signature)
        .send(payload)
        .expect(200);

    await post();
    await post();

    const count = await prisma.message.count({ where: { waMessageId } });
    expect(count).toBe(1);
  });
});
