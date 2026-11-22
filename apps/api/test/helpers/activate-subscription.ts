import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { signModemWebhook } from '../../src/modules/payments/modem.signature';

export async function activateSubscriptionForBusiness(
  app: INestApplication,
  businessId: string,
  accessToken: string,
  webhookSecret: string,
): Promise<void> {
  const checkout = await request(app.getHttpServer())
    .post(`/v1/businesses/${businessId}/subscription/checkout`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      interval: 'MONTHLY',
      network: 'wave',
      accountNumber: '700000001',
    })
    .expect(201);

  const sessionId = checkout.body.sessionId as string;
  const paymentId = checkout.body.id as string;

  const payload = {
    event: 'charge.succeeded',
    payload: {
      id: `chg_sub_${paymentId}_${Date.now()}`,
      amount: 999,
      currency: 'GMD',
      payment_intent_id: sessionId,
      metadata: { client_reference: `sub:${paymentId}` },
      status: 'completed',
    },
  };
  const raw = Buffer.from(JSON.stringify(payload));
  const signature = signModemWebhook(raw, webhookSecret);

  await request(app.getHttpServer())
    .post('/v1/payments/modem/webhook')
    .set('Content-Type', 'application/json')
    .set('x-modem-signature', signature)
    .send(payload)
    .expect(200);
}
