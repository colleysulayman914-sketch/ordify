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

describe('WhatsApp number onboarding (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;
  let businessId: string;
  let number: ReturnType<typeof uniqueWhatsAppNumber>;

  beforeAll(async () => {
    process.env.WHATSAPP_APP_SECRET = APP_SECRET;
    // Mock mode: no Graph calls, verification code is always 123456.
    process.env.WHATSAPP_ACCESS_TOKEN = 'test-mock-token';

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureHttpEdge(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
    prisma = app.get(PrismaService);

    const register = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        email: `wa-onboard-${Date.now()}@example.com`,
        password: 'password123',
        name: 'WA Owner',
      })
      .expect(201);
    accessToken = register.body.accessToken as string;
  });

  afterAll(async () => {
    await app.close();
  });

  const auth = () => ({ Authorization: `Bearer ${accessToken}` });

  it('requires a WhatsApp number when creating a shop', async () => {
    await request(app.getHttpServer())
      .post('/v1/businesses')
      .set(auth())
      .send({ name: 'No Number Shop', slug: `no-number-${Date.now()}` })
      .expect(400);
  });

  it('stores the number on the new shop without contacting Meta yet', async () => {
    number = uniqueWhatsAppNumber();
    const res = await request(app.getHttpServer())
      .post('/v1/businesses')
      .set(auth())
      .send({
        name: 'Onboard Shop',
        slug: `onboard-shop-${Date.now()}`,
        whatsappCountryCode: '+220',
        whatsappPhoneNumber: number.whatsappPhoneNumber,
      })
      .expect(201);
    businessId = res.body.id as string;
    expect(res.body.whatsappStatus).toBe('NOT_STARTED');
    expect(res.body.whatsappPhoneNumberId).toBeNull();
  });

  it('rejects a second shop with the same number', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/businesses')
      .set(auth())
      .send({
        name: 'Copycat Shop',
        slug: `copycat-${Date.now()}`,
        ...number,
      })
      .expect(409);
    expect(res.body.message).toContain('already connected');
  });

  it('does not accept a code before one was sent', async () => {
    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/whatsapp/verify-code`)
      .set(auth())
      .send({ code: '123456' })
      .expect(400);
  });

  it('sends a code, rejects a wrong one, then connects with the right one', async () => {
    const sent = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/whatsapp/request-code`)
      .set(auth())
      .send({ method: 'SMS' })
      .expect(200);
    expect(sent.body.status).toBe('CODE_SENT');
    expect(sent.body.phoneNumberId).toBe(
      `mock-220${number.whatsappPhoneNumber}`,
    );

    await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/whatsapp/verify-code`)
      .set(auth())
      .send({ code: '000000' })
      .expect(400);

    const verified = await request(app.getHttpServer())
      .post(`/v1/businesses/${businessId}/whatsapp/verify-code`)
      .set(auth())
      .send({ code: '123456' })
      .expect(200);
    expect(verified.body.status).toBe('CONNECTED');
    expect(verified.body.connectedAt).not.toBeNull();

    const status = await request(app.getHttpServer())
      .get(`/v1/businesses/${businessId}/whatsapp`)
      .set(auth())
      .expect(200);
    expect(status.body).toMatchObject({
      status: 'CONNECTED',
      nameStatus: 'APPROVED',
      formattedPhoneNumber: expect.stringMatching(/^\+220 /),
    });
  });

  it('blocks changing the number once connected', async () => {
    await request(app.getHttpServer())
      .put(`/v1/businesses/${businessId}/whatsapp/number`)
      .set(auth())
      .send({ countryCode: '220', phoneNumber: '3000000' })
      .expect(400);
  });

  it('routes inbound WhatsApp messages for the new number to the shop', async () => {
    const business = await prisma.business.findUniqueOrThrow({
      where: { id: businessId },
    });
    const waMessageId = `wamid.onboard.${Date.now()}`;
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
                  display_phone_number: business.whatsappPhoneNumber,
                  phone_number_id: business.whatsappPhoneNumberId,
                },
                contacts: [{ profile: { name: 'Buyer' }, wa_id: '2205550099' }],
                messages: [
                  {
                    from: '2205550099',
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

    const conversation = await prisma.conversation.findFirst({
      where: { businessId, customer: { phone: '2205550099' } },
    });
    expect(conversation).not.toBeNull();
    const reply = await prisma.message.findFirst({
      where: { conversationId: conversation!.id, direction: 'OUTBOUND' },
    });
    expect(reply).not.toBeNull();
  });
});
