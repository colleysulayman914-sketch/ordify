import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { activateSubscriptionForBusiness } from './helpers/activate-subscription';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

const WEBHOOK_SECRET =
  process.env.MODEM_WEBHOOK_SECRET ?? 'ci-modem-webhook-secret-for-tests!!';

describe('Platform subscriptions (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let businessId: string;

  beforeAll(async () => {
    process.env.MODEM_SECRET_KEY =
      process.env.MODEM_SECRET_KEY ?? 'test-mock-token';
    process.env.MODEM_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.WEB_APP_URL =
      process.env.WEB_APP_URL ?? 'http://localhost:3001';
    process.env.SUBSCRIPTION_PRICE_CENTS =
      process.env.SUBSCRIPTION_PRICE_CENTS ?? '99900';
    process.env.SUBSCRIPTION_ANNUAL_PRICE_CENTS =
      process.env.SUBSCRIPTION_ANNUAL_PRICE_CENTS ?? '1198800';
    process.env.SUBSCRIPTION_TRIAL_DAYS =
      process.env.SUBSCRIPTION_TRIAL_DAYS ?? '7';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();

    const email = `sub-${Date.now()}@example.com`;
    const register = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ email, password: 'password123', name: 'Sub Tester' })
      .expect(201);
    accessToken = register.body.accessToken as string;

    const business = await request(app.getHttpServer())
      .post('/v1/businesses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Sub Shop',
        slug: `sub-shop-${Date.now()}`,
        category: 'GROCERIES',
        ...uniqueWhatsAppNumber(),
      })
      .expect(201);
    businessId = business.body.id as string;
    expect(business.body.subscription.active).toBe(true);
    expect(business.body.subscription.onTrial).toBe(true);
    expect(business.body.subscription.checkoutRequired).toBe(false);
    expect(business.body.subscription.planTier).toBe('STARTER');
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows product creation during Starter trial', async () => {
    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Trial Widget',
        priceCents: 1000,
        sku: `TRL-${Date.now()}`,
        initialAvailable: 1,
      })
      .expect(201);
  });

  it('activates Business subscription via Modem Pay webhook', async () => {
    await activateSubscriptionForBusiness(
      app,
      businessId,
      accessToken,
      WEBHOOK_SECRET,
    );

    const status = await request(app.getHttpServer())
      .get(`/v1/businesses/${businessId}/subscription`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(status.body.active).toBe(true);
    expect(status.body.onTrial).toBe(false);
    expect(status.body.checkoutRequired).toBe(false);
    expect(status.body.planTier).toBe('BUSINESS');
    expect(status.body.billingInterval).toBe('MONTHLY');
  });

  it('allows product creation after Business subscription is active', async () => {
    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Allowed Widget',
        priceCents: 1000,
        sku: `OK-${Date.now()}`,
        initialAvailable: 1,
      })
      .expect(201);
  });
});
