import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import {
  BASE_JOB_OPTIONS,
  SYSTEM_PING_JOB,
  SYSTEM_QUEUE,
} from './../src/common/queue';
import { activateSubscriptionForBusiness } from './helpers/activate-subscription';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

const WEBHOOK_SECRET =
  process.env.MODEM_WEBHOOK_SECRET ?? 'ci-modem-webhook-secret-for-tests!!';

/**
 * Smoke — does the full stack come up?
 *
 * Boots the real AppModule against compose Postgres and Redis, serves one HTTP
 * request, and enqueues one BullMQ job. Requires `docker compose up -d`.
 *
 * Happy-path growth (auth → business → product → cart → checkout) proves the
 * core commerce wiring still connects after each mergeable chunk.
 */
describe('Smoke (e2e)', () => {
  let app: INestApplication;
  let queue: Queue;
  let accessToken: string;
  let businessId: string;
  let productId: string;
  let customerId: string;

  beforeAll(async () => {
    process.env.MODEM_SECRET_KEY =
      process.env.MODEM_SECRET_KEY ?? 'test-mock-token';
    process.env.MODEM_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.WEB_APP_URL =
      process.env.WEB_APP_URL ?? 'http://localhost:3001';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();

    queue = app.get<Queue>(getQueueToken(SYSTEM_QUEUE));
  });

  afterAll(async () => {
    await app.close();
  });

  it('boots the full AppModule', () => {
    expect(app).toBeDefined();
  });

  it('verifies WhatsApp webhook challenge when configured', async () => {
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
    if (verifyToken === undefined || verifyToken.length === 0) {
      return;
    }

    await request(app.getHttpServer())
      .get('/v1/whatsapp/webhook')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': verifyToken,
        'hub.challenge': 'smoke-challenge',
      })
      .expect(200, 'smoke-challenge');
  });

  it('serves GET /v1/health', async () => {
    await request(app.getHttpServer())
      .get('/v1/health')
      .expect(200, { status: 'ok' });
  });

  it('enqueues a job on the system queue', async () => {
    const job = await queue.add(SYSTEM_PING_JOB, { smoke: true });

    expect(job.id).toBeDefined();
    expect(job.opts.attempts).toBe(BASE_JOB_OPTIONS.attempts);
  });

  it('registers and logs in', async () => {
    const email = `smoke-${Date.now()}@example.com`;
    const password = 'password123';

    const register = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ email, password, name: 'Smoke User' })
      .expect(201);

    expect(register.body.accessToken).toEqual(expect.any(String));

    const login = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email, password })
      .expect(201);

    expect(login.body.accessToken).toEqual(expect.any(String));
    accessToken = login.body.accessToken as string;
  });

  it('creates a business', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/businesses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Smoke Shop',
        slug: `smoke-shop-${Date.now()}`,
        category: 'GROCERIES',
        ...uniqueWhatsAppNumber(),
      })
      .expect(201);

    expect(res.body.id).toEqual(expect.any(String));
    businessId = res.body.id as string;

    await activateSubscriptionForBusiness(
      app,
      businessId,
      accessToken,
      WEBHOOK_SECRET,
    );
  });

  it('saves the shop profile and returns it with the business', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/businesses/${businessId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        description: '  Fresh fish daily  ',
        address: 'Kairaba Avenue, Serrekunda',
        landmark: '',
        acceptedPayments: ['CASH_ON_DELIVERY', 'PAYMENT_LINK'],
        languages: ['WOLOF'],
        faqs: [{ question: 'Open on Sunday?', answer: 'Yes, 10 to 4.' }],
      })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get(`/v1/businesses/${businessId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.profile).toEqual({
      description: 'Fresh fish daily',
      address: 'Kairaba Avenue, Serrekunda',
      landmark: null,
      deliveryInfo: null,
      acceptedPayments: ['CASH_ON_DELIVERY', 'PAYMENT_LINK'],
      policies: null,
      languages: ['WOLOF'],
      faqs: [{ question: 'Open on Sunday?', answer: 'Yes, 10 to 4.' }],
    });
  });

  it('rejects unknown payment options and too many FAQs', async () => {
    await request(app.getHttpServer())
      .patch(`/v1/businesses/${businessId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ acceptedPayments: ['BITCOIN'] })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/v1/businesses/${businessId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        faqs: Array.from({ length: 11 }, (_, i) => ({
          question: `Q${i}`,
          answer: 'A',
        })),
      })
      .expect(400);
  });

  it('creates a product with stock', async () => {
    const res = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Smoke Widget',
        priceCents: 1500,
        sku: `SKU-${Date.now()}`,
        initialAvailable: 10,
      })
      .expect(201);

    expect(res.body.id).toEqual(expect.any(String));
    productId = res.body.id as string;
  });

  it('rejects cart add when stock is insufficient', async () => {
    const lowStock = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Low Stock Item',
        priceCents: 500,
        sku: `LOW-${Date.now()}`,
        initialAvailable: 1,
      })
      .expect(201);

    const customer = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/customers/upsert`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ phone: `+220${String(Date.now()).slice(-7)}1`, name: 'Buyer' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/cart/items`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        customerId: customer.body.id,
        productId: lowStock.body.id,
        quantity: 5,
      })
      .expect(409);
  });

  it('upserts a customer and adds a line to the cart', async () => {
    const customer = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/customers/upsert`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ phone: `+220${String(Date.now()).slice(-8)}`, name: 'Buyer' })
      .expect(201);

    customerId = customer.body.id as string;

    const cart = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/cart/items`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ customerId, productId, quantity: 2 })
      .expect(201);

    expect(cart.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ productId, quantity: 2 }),
      ]),
    );
  });

  it('checks out to AWAITING_PAYMENT and reserves stock', async () => {
    const order = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/orders/checkout`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        customerId,
        idempotencyKey: `smoke-checkout-${Date.now()}`,
      })
      .expect(201);

    expect(order.body.status).toBe('AWAITING_PAYMENT');
    expect(order.body.items).toHaveLength(1);
    expect(order.body.payment?.launchUrl).toContain('/pay/');
    expect(order.body.paymentStatus).toBe('PENDING');

    const inventory = await request(app.getHttpServer())
      .get(`/v1/businesses/${businessId}/products/${productId}/inventory`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(inventory.body.available).toBe(8);
    expect(inventory.body.reserved).toBe(2);
  });

  it('allows platform admin to list all businesses when seeded', async () => {
    const login = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ email: 'admin@example.com', password: 'password123' });

    if (login.status !== 201) {
      // Seed not applied in this environment — skip without failing smoke.
      return;
    }

    const adminToken = login.body.accessToken as string;

    await request(app.getHttpServer())
      .get('/v1/admin/businesses')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        expect(Array.isArray(res.body)).toBe(true);
      });
  });
});
