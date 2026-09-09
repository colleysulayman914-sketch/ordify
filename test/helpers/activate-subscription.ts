import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { signWaveWebhook } from '../../src/modules/payments/wave.signature';

export async function activateSubscriptionForBusiness(
  app: INestApplication,
  businessId: string,
  accessToken: string,
  webhookSecret: string,
): Promise<void> {
  const checkout = await request(app.getHttpServer())
    .post(`/v1/businesses/${businessId}/subscription/checkout`)
    .set('Authorization', `Bearer ${accessToken}`)
    .expect(201);

  const sessionId = checkout.body.sessionId as string;
  const paymentId = checkout.body.id as string;

  const payload = {
    id: `evt_sub_${paymentId}_${Date.now()}`,
    type: 'checkout.session.completed',
    data: {
      id: sessionId,
      amount: '999.00',
      currency: 'GMD',
      checkout_status: 'complete',
      payment_status: 'succeeded',
      client_reference: `sub:${paymentId}`,
    },
  };
  const raw = Buffer.from(JSON.stringify(payload));
  const signature = signWaveWebhook(raw, webhookSecret);

  await request(app.getHttpServer())
    .post('/v1/payments/wave/webhook')
    .set('Content-Type', 'application/json')
    .set('Wave-Signature', signature)
    .send(payload)
    .expect(200);
}
