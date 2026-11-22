import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { PrismaService } from './../src/common/prisma';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

// `||`, not `??`: a local .env can define the var as an empty string.
const APP_SECRET =
  process.env.WHATSAPP_APP_SECRET || 'ci-whatsapp-app-secret-for-tests!!';

describe('Price bargaining over WhatsApp (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;
  let businessId: string;
  let phoneNumberId: string;
  let dressId: string;
  let riceId: string;
  const buyer = `2205${String(Date.now()).slice(-6)}`;

  beforeAll(async () => {
    process.env.WHATSAPP_APP_SECRET = APP_SECRET;
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-mock-token';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
    prisma = app.get(PrismaService);

    const http = () => request(app.getHttpServer());
    const register = await http()
      .post('/v1/auth/register')
      .send({
        email: `haggle-${Date.now()}@example.com`,
        password: 'password123',
        name: 'Market Owner',
      })
      .expect(201);
    accessToken = register.body.accessToken as string;
    const auth = { Authorization: `Bearer ${accessToken}` };

    const business = await http()
      .post('/v1/businesses')
      .set(auth)
      .send({
        name: 'Haggle Market',
        slug: `haggle-market-${Date.now()}`,
        category: 'FASHION',
        ...uniqueWhatsAppNumber(),
      })
      .expect(201);
    businessId = business.body.id as string;

    await http()
      .post(`/v1/businesses/${businessId}/whatsapp/request-code`)
      .set(auth)
      .send({ method: 'SMS' })
      .expect(200);
    const connected = await http()
      .post(`/v1/businesses/${businessId}/whatsapp/verify-code`)
      .set(auth)
      .send({ code: '123456' })
      .expect(200);
    phoneNumberId = connected.body.phoneNumberId as string;

    const dress = await http()
      .post(`/v1/businesses/${businessId}/products`)
      .set(auth)
      .send({
        name: 'Ankara dress',
        priceCents: 100000, // first price D1,000
        minPriceCents: 70000, // last price D700
        initialAvailable: 5,
      })
      .expect(201);
    dressId = dress.body.id as string;

    const rice = await http()
      .post(`/v1/businesses/${businessId}/products`)
      .set(auth)
      .send({ name: 'Rice 5kg', priceCents: 45000, initialAvailable: 5 })
      .expect(201);
    riceId = rice.body.id as string;
  });

  afterAll(async () => {
    await app.close();
  });

  let counter = 0;
  async function say(text: string): Promise<string> {
    counter += 1;
    const waMessageId = `wamid.haggle.${Date.now()}.${counter}`;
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
                  display_phone_number: '2200000000',
                  phone_number_id: phoneNumberId,
                },
                contacts: [{ profile: { name: 'Buyer' }, wa_id: buyer }],
                messages: [
                  {
                    from: buyer,
                    id: waMessageId,
                    timestamp: '1710000000',
                    type: 'text',
                    text: { body: text },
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

    const inbound = await prisma.message.findUniqueOrThrow({
      where: { waMessageId },
    });
    const reply = await prisma.message.findFirstOrThrow({
      where: {
        conversationId: inbound.conversationId,
        direction: 'OUTBOUND',
        createdAt: { gte: inbound.createdAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    return reply.body ?? '';
  }

  it('rejects a last price above the first price', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/businesses/${businessId}/products/${dressId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ minPriceCents: 120000 })
      .expect(400);
  });

  it('haggles down step by step and never below the last price', async () => {
    expect(await say(`offer ${dressId} 500`)).toContain('D900.00');
    expect(await say(`offer ${dressId} 500`)).toContain('D800.00');
    const last = await say(`offer ${dressId} 500`);
    expect(last).toContain('D700.00');
    expect(last).toContain("can't go lower");
    expect(await say(`offer ${dressId} 600`)).toContain('D700.00');
  });

  it('keeps fixed prices fixed', async () => {
    expect(await say(`offer ${riceId} 300`)).toContain('fixed price');
  });

  it('charges the agreed price at checkout, then forgets the deal', async () => {
    expect(await say(`offer ${dressId} 700`)).toContain('Deal');
    await say(`add ${dressId} 2`);
    await say(`add ${riceId} 1`);
    await say('checkout');

    const customer = await prisma.customer.findUniqueOrThrow({
      where: { phone: buyer },
    });
    const order = await prisma.order.findFirstOrThrow({
      where: { businessId, customerId: customer.id },
      orderBy: { createdAt: 'desc' },
      include: { items: true },
    });
    const dressLine = order.items.find((i) => i.productId === dressId)!;
    const riceLine = order.items.find((i) => i.productId === riceId)!;
    expect(dressLine.unitPriceCents).toBe(70000);
    expect(dressLine.lineTotalCents).toBe(140000);
    expect(riceLine.unitPriceCents).toBe(45000);
    expect(order.totalCents).toBe(185000);

    const leftover = await prisma.priceNegotiation.count({
      where: { businessId, customerId: customer.id },
    });
    expect(leftover).toBe(0);
  });
});
