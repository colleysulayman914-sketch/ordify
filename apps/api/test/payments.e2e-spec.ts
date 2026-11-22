import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { newId } from './../src/common/ids';
import { PrismaService } from './../src/common/prisma';
import { PaymentsService } from './../src/modules/payments/payments.service';
import { signModemWebhook } from './../src/modules/payments/modem.signature';
import { activateSubscriptionForBusiness } from './helpers/activate-subscription';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

const WEBHOOK_SECRET =
  process.env.MODEM_WEBHOOK_SECRET ?? 'ci-modem-webhook-secret-for-tests!!';

describe('Modem Pay payments (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let payments: PaymentsService;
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
    process.env.WHATSAPP_ACCESS_TOKEN =
      process.env.WHATSAPP_ACCESS_TOKEN ?? 'test-mock-token';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
    prisma = app.get(PrismaService);
    payments = app.get(PaymentsService);

    const email = `wave-${Date.now()}@example.com`;
    const register = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ email, password: 'password123', name: 'Wave Tester' })
      .expect(201);
    accessToken = register.body.accessToken as string;

    const business = await request(app.getHttpServer())
      .post('/v1/businesses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Wave Shop',
        slug: `wave-shop-${Date.now()}`,
        category: 'GROCERIES',
        ...uniqueWhatsAppNumber(),
      })
      .expect(201);
    businessId = business.body.id as string;

    await prisma.business.update({
      where: { id: businessId },
      data: { whatsappPhoneNumberId: `wa-phone-${Date.now()}` },
    });

    await activateSubscriptionForBusiness(
      app,
      businessId,
      accessToken,
      WEBHOOK_SECRET,
    );

    const product = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Wave Widget',
        priceCents: 2500,
        sku: `WAVE-${Date.now()}`,
        initialAvailable: 20,
      })
      .expect(201);
    productId = product.body.id as string;

    const customer = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/customers/upsert`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ phone: `220${String(Date.now()).slice(-8)}`, name: 'Payer' })
      .expect(201);
    customerId = customer.body.id as string;

    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/cart/items`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ customerId, productId, quantity: 1 })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  async function checkoutFresh(idempotencyKey: string) {
    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/cart/items`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ customerId, productId, quantity: 1 })
      .expect(201);

    return request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/orders/checkout`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ customerId, idempotencyKey })
      .expect(201);
  }

  function signedWebhook(payload: Record<string, unknown>) {
    const raw = Buffer.from(JSON.stringify(payload));
    const signature = signModemWebhook(raw, WEBHOOK_SECRET);
    return { raw, signature, payload };
  }

  it('checkout creates a mock Wave payment link', async () => {
    const order = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/orders/checkout`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        customerId,
        idempotencyKey: `wave-checkout-${Date.now()}`,
      })
      .expect(201);

    expect(order.body.status).toBe('AWAITING_PAYMENT');
    expect(order.body.paymentStatus).toBe('PENDING');
    expect(order.body.payment.launchUrl).toContain('/pay/');
    expect(order.body.payment.sessionId).toBeNull();

    const inventory = await request(app.getHttpServer())
      .get(`/v1/businesses/${businessId}/products/${productId}/inventory`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(inventory.body.available).toBe(19);
    expect(inventory.body.reserved).toBe(1);

    (globalThis as { __modemOrder?: { id: string } }).__modemOrder = {
      id: order.body.id as string,
    };
  });

  it('webhook marks order PAID and sells reserved stock (idempotent)', async () => {
    const stash = (globalThis as { __modemOrder?: { id: string } })
      .__modemOrder;
    expect(stash).toBeDefined();

    const payload = {
      event: 'charge.succeeded',
      payload: {
        id: `chg_e2e_${Date.now()}`,
        amount: 25,
        currency: 'GMD',
        metadata: { client_reference: stash!.id },
        status: 'completed',
      },
    };
    const { signature } = signedWebhook(payload);

    await request(app.getHttpServer())
      .post('/v1/payments/modem/webhook')
      .set('Content-Type', 'application/json')
      .set('x-modem-signature', signature)
      .send(payload)
      .expect(200);

    await request(app.getHttpServer())
      .post('/v1/payments/modem/webhook')
      .set('Content-Type', 'application/json')
      .set('x-modem-signature', signature)
      .send(payload)
      .expect(200);

    const order = await prisma.order.findUnique({ where: { id: stash!.id } });
    expect(order?.status).toBe('PAID');
    expect(order?.paymentStatus).toBe('PAID');

    const payment = await prisma.payment.findUnique({
      where: { orderId: stash!.id },
    });
    expect(payment?.status).toBe('PAID');

    const inventory = await prisma.inventory.findUnique({
      where: { productId },
    });
    expect(inventory?.reserved).toBe(0);
    expect(inventory?.sold).toBe(1);
  });

  it('rejects webhooks with invalid signatures', async () => {
    await request(app.getHttpServer())
      .post('/v1/payments/modem/webhook')
      .set('Content-Type', 'application/json')
      .set('x-modem-signature', 'nope')
      .send({
        event: 'charge.succeeded',
        payload: { id: newId(), amount: 25, currency: 'GMD' },
      })
      .expect(400);
  });

  it('returns 503 on amount mismatch webhooks', async () => {
    const order = await checkoutFresh(`modem-mismatch-${Date.now()}`);

    const payload = {
      event: 'charge.succeeded',
      payload: {
        id: `chg_mismatch_${Date.now()}`,
        amount: 99,
        currency: 'GMD',
        metadata: { client_reference: order.body.id as string },
      },
    };
    const { signature } = signedWebhook(payload);

    await request(app.getHttpServer())
      .post('/v1/payments/modem/webhook')
      .set('Content-Type', 'application/json')
      .set('x-modem-signature', signature)
      .send(payload)
      .expect(503);
  });

  it('idempotent checkout replay creates payment when missing', async () => {
    const key = `modem-replay-${Date.now()}`;
    const first = await checkoutFresh(key);
    const orderId = first.body.id as string;

    await prisma.payment.deleteMany({ where: { orderId } });

    const replay = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/orders/checkout`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ customerId, idempotencyKey: key })
      .expect(201);

    expect(replay.body.id).toBe(orderId);
    expect(replay.body.payment).not.toBeNull();
    expect(replay.body.payment.launchUrl).toContain('/pay/');
  });

  it('expires overdue payments and releases reserved stock', async () => {
    const order = await checkoutFresh(`wave-expire-${Date.now()}`);
    const orderId = order.body.id as string;

    const inventoryBefore = await prisma.inventory.findUnique({
      where: { productId },
    });

    await prisma.payment.update({
      where: { orderId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const count = await payments.expireDuePayments();
    expect(count).toBeGreaterThanOrEqual(1);

    const refreshed = await prisma.order.findUnique({ where: { id: orderId } });
    expect(refreshed?.status).toBe('CANCELLED');

    const payment = await prisma.payment.findUnique({ where: { orderId } });
    expect(payment?.status).toBe('EXPIRED');

    const inventoryAfter = await prisma.inventory.findUnique({
      where: { productId },
    });
    expect(inventoryAfter?.reserved).toBe((inventoryBefore?.reserved ?? 0) - 1);
    expect(inventoryAfter?.available).toBe(
      (inventoryBefore?.available ?? 0) + 1,
    );
  });

  it('reconciles a late charge.succeeded after the checkout expired', async () => {
    const order = await checkoutFresh(`modem-late-${Date.now()}`);
    const orderId = order.body.id as string;

    await prisma.payment.update({
      where: { orderId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    await payments.expireDuePayments();

    const payload = {
      event: 'charge.succeeded',
      payload: {
        id: `chg_late_${Date.now()}`,
        amount: 25,
        currency: 'GMD',
        metadata: { client_reference: orderId },
        status: 'completed',
      },
    };
    const { signature } = signedWebhook(payload);

    await request(app.getHttpServer())
      .post('/v1/payments/modem/webhook')
      .set('Content-Type', 'application/json')
      .set('x-modem-signature', signature)
      .send(payload)
      .expect(200);

    const refreshed = await prisma.order.findUnique({ where: { id: orderId } });
    expect(refreshed?.status).toBe('PAID');

    const payment = await prisma.payment.findUnique({ where: { orderId } });
    expect(payment?.status).toBe('PAID');
  });
});
