import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { APP_CONFIG, type AppConfig } from './../src/common/config';
import { configureHttpEdge } from './../src/common/http';
import { PrismaService } from './../src/common/prisma';
import { BookingsService } from './../src/modules/bookings/bookings.service';
import { signModemWebhook } from './../src/modules/payments/modem.signature';
import { PaymentsService } from './../src/modules/payments/payments.service';
import { uniqueWhatsAppNumber } from './helpers/whatsapp-number';

// `||`, not `??`: a local .env can define the var as an empty string.
const APP_SECRET =
  process.env.WHATSAPP_APP_SECRET || 'ci-whatsapp-app-secret-for-tests!!';

/** A date two days from now, so it's always bookable and never in the past. */
function inTwoDays(): string {
  return new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe('Bookings and staff inbox (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let auth: { Authorization: string };
  let businessId: string;
  let phoneNumberId: string;
  let haircutId: string;
  const date = inTwoDays();
  const stamp = String(Date.now()).slice(-6);
  const fatou = `2207${stamp}`;
  const lamin = `2203${stamp}`;

  const http = () => request(app.getHttpServer());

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

    const register = await http()
      .post('/v1/auth/register')
      .send({
        email: `barber-${Date.now()}@example.com`,
        password: 'password123',
        name: 'Barber Owner',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${register.body.accessToken as string}` };

    const business = await http()
      .post('/v1/businesses')
      .set(auth)
      .send({
        name: 'Lamin Cuts',
        slug: `lamin-cuts-${Date.now()}`,
        category: 'BARBER_SALON',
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
  });

  afterAll(async () => {
    await app.close();
  });

  let counter = 0;
  /** Send a WhatsApp message as `from`; returns the shop's reply, or null. */
  async function send(
    from: string,
    text: string,
    content: Record<string, unknown> = { type: 'text', text: { body: text } },
  ): Promise<string | null> {
    counter += 1;
    const waMessageId = `wamid.book.${Date.now()}.${counter}`;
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
                contacts: [{ profile: { name: 'Buyer' }, wa_id: from }],
                messages: [
                  {
                    from,
                    id: waMessageId,
                    timestamp: '1710000000',
                    ...content,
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
    await http()
      .post('/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', signature)
      .send(payload)
      .expect(200);

    const inbound = await prisma.message.findUniqueOrThrow({
      where: { waMessageId },
    });
    const reply = await prisma.message.findFirst({
      where: {
        conversationId: inbound.conversationId,
        direction: 'OUTBOUND',
        createdAt: { gte: inbound.createdAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    return reply?.body ?? null;
  }

  describe('bookings', () => {
    it('saves opening hours and capacity, rejecting bad times', async () => {
      await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        .send({
          hours: [
            { weekday: 1, open: true, opensAt: '18:00', closesAt: '09:00' },
          ],
        })
        .expect(400);

      const hours = Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        open: true,
        opensAt: '09:00',
        closesAt: '12:00',
      }));
      const res = await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        // These tests book instantly; pay-to-confirm is tested at the end.
        .send({ capacity: 1, hours, requiresPayment: false })
        .expect(200);
      expect(res.body.capacity).toBe(1);
      expect(res.body.hours[3]).toMatchObject({
        open: true,
        opensAt: '09:00',
        closesAt: '12:00',
      });
    });

    it('creates services', async () => {
      const res = await http()
        .post(`/v1/businesses/${businessId}/services`)
        .set(auth)
        .send({ name: 'Haircut', priceCents: 30000, durationMinutes: 60 })
        .expect(201);
      haircutId = res.body.id as string;
    });

    it('books over WhatsApp and blocks a double booking', async () => {
      expect(await send(fatou, 'services')).toContain('Haircut');
      expect(await send(fatou, `slots ${haircutId} ${date}`)).toContain(
        '09:00, 09:30, 10:00, 10:30, 11:00',
      );
      expect(await send(fatou, `book ${haircutId} ${date}T10:00`)).toContain(
        'Booked',
      );

      // One chair: 10:00–11:00 is taken, so 09:30 and 10:30 no longer fit.
      const slots = await send(lamin, `slots ${haircutId} ${date}`);
      expect(slots).toContain('09:00, 11:00');
      expect(await send(lamin, `book ${haircutId} ${date}T10:30`)).toContain(
        'fully booked',
      );
      expect(await send(lamin, `book ${haircutId} ${date}T11:00`)).toContain(
        'Booked',
      );

      const list = await http()
        .get(`/v1/businesses/${businessId}/bookings`)
        .set(auth)
        .expect(200);
      expect(list.body).toHaveLength(2);
      expect(list.body[0]).toMatchObject({
        status: 'CONFIRMED',
        priceCents: 30000,
        service: { name: 'Haircut' },
      });
    });

    it('lets the shop cancel a booking, freeing the slot', async () => {
      const list = await http()
        .get(`/v1/businesses/${businessId}/bookings`)
        .set(auth)
        .expect(200);
      const first = list.body[0] as { id: string };
      const cancelled = await http()
        .post(`/v1/businesses/${businessId}/bookings/${first.id}/cancel`)
        .set(auth)
        .expect(200);
      expect(cancelled.body.status).toBe('CANCELLED');

      expect(await send(lamin, `slots ${haircutId} ${date}`)).toContain(
        '09:00, 09:30, 10:00',
      );
    });
  });

  describe('staff inbox', () => {
    let conversationId: string;

    it('lists chats with the last message', async () => {
      const res = await http()
        .get(`/v1/businesses/${businessId}/conversations`)
        .set(auth)
        .expect(200);
      const chat = (
        res.body as Array<{
          id: string;
          customer: { phone: string };
          lastMessage: { sender: string } | null;
        }>
      ).find((c) => c.customer.phone === fatou);
      expect(chat).toBeDefined();
      expect(chat!.lastMessage?.sender).toBe('ai');
      conversationId = chat!.id;
    });

    it('sends staff replies and pauses the AI', async () => {
      const reply = await http()
        .post(
          `/v1/businesses/${businessId}/conversations/${conversationId}/messages`,
        )
        .set(auth)
        .send({ body: 'Hi Fatou, this is Lamin. See you soon!' })
        .expect(201);
      expect(reply.body.sender).toBe('staff');

      const thread = await http()
        .get(`/v1/businesses/${businessId}/conversations/${conversationId}`)
        .set(auth)
        .expect(200);
      expect(thread.body.status).toBe('HANDED_OFF');
      expect(thread.body.canReply).toBe(true);
      expect(thread.body.messages.at(-1)).toMatchObject({
        sender: 'staff',
        body: 'Hi Fatou, this is Lamin. See you soon!',
      });

      // The AI stays quiet while staff have the chat: no reply is sent.
      expect(await send(fatou, 'services')).toBeNull();
    });

    it('hands the chat back to the AI', async () => {
      await http()
        .post(
          `/v1/businesses/${businessId}/conversations/${conversationId}/hand-back`,
        )
        .set(auth)
        .expect(200);
      expect(await send(fatou, 'services')).toContain('Haircut');
    });

    it('keeps other shops out of the inbox', async () => {
      const outsider = await http()
        .post('/v1/auth/register')
        .send({
          email: `outsider-${Date.now()}@example.com`,
          password: 'password123',
          name: 'Outsider',
        })
        .expect(201);
      await http()
        .get(`/v1/businesses/${businessId}/conversations`)
        .set('Authorization', `Bearer ${outsider.body.accessToken as string}`)
        .expect(403);
    });
  });

  describe('home visits', () => {
    const awa = `2209${stamp}`;

    it('needs at least one area before home service can be turned on', async () => {
      await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        .send({ homeServiceEnabled: true, homeServiceAreas: [] })
        .expect(400);

      const res = await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        .send({
          homeServiceEnabled: true,
          homeServiceTravelMinutes: 30,
          homeServiceAreas: [
            { area: 'Kololi', feeCents: 10000 },
            { area: 'Brikama', feeCents: 25000 },
          ],
        })
        .expect(200);
      expect(res.body.homeService).toEqual({
        enabled: true,
        travelMinutes: 30,
        areas: [
          { area: 'Kololi', feeCents: 10000 },
          { area: 'Brikama', feeCents: 25000 },
        ],
      });
    });

    it('books a home visit at the shared location with the area fee', async () => {
      // Awa shares her WhatsApp location pin, then the AI books the visit.
      await send(awa, '', {
        type: 'location',
        location: {
          latitude: 13.4412,
          longitude: -16.7203,
          name: 'Awa house',
          address: 'Kololi',
        },
      });
      const customer = await prisma.customer.findFirstOrThrow({
        where: { phone: awa },
      });
      const conversation = await prisma.conversation.findFirstOrThrow({
        where: { businessId, customerId: customer.id },
      });
      const inbound = await prisma.message.findFirstOrThrow({
        where: { conversationId: conversation.id, type: 'LOCATION' },
      });
      expect(inbound.body).toBe(
        '📍 Shared location: Awa house, Kololi (13.4412, -16.7203)',
      );

      const bookings = app.get(BookingsService);
      await expect(
        bookings.book({
          businessId,
          customerId: customer.id,
          conversationId: conversation.id,
          serviceId: haircutId,
          startsAt: `${date}T10:00`,
          home: { area: 'Banjul' },
        }),
      ).rejects.toThrow('Areas served: Kololi, Brikama');

      // Lamin has 11:00-12:00 at the shop. With 30 min travel each way a
      // 10:00 visit would clash; 09:30 (travel 09:00-11:00) just fits.
      await expect(
        bookings.book({
          businessId,
          customerId: customer.id,
          conversationId: conversation.id,
          serviceId: haircutId,
          startsAt: `${date}T10:00`,
          home: { area: 'Kololi', address: 'x' },
        }),
      ).rejects.toThrow('fully booked');
      const booking = await bookings.book({
        businessId,
        customerId: customer.id,
        conversationId: conversation.id,
        serviceId: haircutId,
        startsAt: `${date}T09:30`,
        home: { area: 'kololi', address: 'Blue gate behind the mosque' },
      });
      expect(booking).toMatchObject({
        atHome: true,
        homeArea: 'Kololi',
        homeFeeCents: 10000,
        homeLatitude: 13.4412,
        homeLongitude: -16.7203,
        homeAddress: 'Blue gate behind the mosque · Awa house, Kololi',
        travelMinutes: 30,
      });

      const list = await http()
        .get(`/v1/businesses/${businessId}/bookings`)
        .set(auth)
        .expect(200);
      const visit = (
        list.body as Array<{ id: string; mapUrl: string | null }>
      ).find((b) => b.id === booking.id);
      expect(visit?.mapUrl).toBe(
        'https://www.google.com/maps/search/?api=1&query=13.4412,-16.7203',
      );
    });

    it('refuses home visits for shop-only services', async () => {
      const dye = await http()
        .post(`/v1/businesses/${businessId}/services`)
        .set(auth)
        .send({
          name: 'Hair dye',
          priceCents: 50000,
          durationMinutes: 60,
          availableAtHome: false,
        })
        .expect(201);
      await expect(
        app
          .get(BookingsService)
          .availability(
            businessId,
            dye.body.id as string,
            date,
            new Date(),
            true,
          ),
      ).rejects.toThrow('only available at the shop');
    });
  });

  describe('pay in full to confirm a booking', () => {
    // A day with no other bookings in this suite.
    const day = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const MODEM_SECRET =
      process.env.MODEM_WEBHOOK_SECRET || 'ci-modem-webhook-secret-for-tests!!';

    async function customerId(phone: string): Promise<string> {
      const customer = await prisma.customer.findFirstOrThrow({
        where: { phone },
      });
      return customer.id;
    }

    it('holds the time with a payment link, then confirms once paid', async () => {
      process.env.MODEM_WEBHOOK_SECRET = MODEM_SECRET;
      const settings = await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        .send({ requiresPayment: true })
        .expect(200);
      expect(settings.body.requiresPayment).toBe(true);

      const bookings = app.get(BookingsService);
      const held = await bookings.book({
        businessId,
        customerId: await customerId(fatou),
        serviceId: haircutId,
        startsAt: `${day}T09:00`,
      });
      expect(held.status).toBe('PENDING_PAYMENT');
      expect(held.payment?.launchUrl).toContain('/pay/');
      expect(held.payment?.amountCents).toBe(30000);

      // A held time is taken: nobody else can book it meanwhile.
      await expect(
        bookings.book({
          businessId,
          customerId: await customerId(lamin),
          serviceId: haircutId,
          startsAt: `${day}T09:00`,
        }),
      ).rejects.toThrow('fully booked');

      // Modem Pay reports the full payment.
      const event = {
        event: 'charge.succeeded',
        payload: {
          id: `chg_booking_${held.id}`,
          amount: 300,
          currency: 'GMD',
          payment_intent_id: `pi_booking_${held.id}`,
          metadata: { client_reference: held.id },
          status: 'completed',
        },
      };
      const raw = Buffer.from(JSON.stringify(event));
      await http()
        .post('/v1/payments/modem/webhook')
        .set('Content-Type', 'application/json')
        .set('x-modem-signature', signModemWebhook(raw, MODEM_SECRET))
        .send(event)
        .expect(200);

      const confirmed = await prisma.booking.findUniqueOrThrow({
        where: { id: held.id },
      });
      expect(confirmed.status).toBe('CONFIRMED');
      expect(confirmed.paidAt).toBeInstanceOf(Date);
    });

    it('releases the time when the hold runs out unpaid', async () => {
      const bookings = app.get(BookingsService);
      const held = await bookings.book({
        businessId,
        customerId: await customerId(lamin),
        serviceId: haircutId,
        startsAt: `${day}T11:00`,
      });
      expect(held.status).toBe('PENDING_PAYMENT');

      await prisma.payment.update({
        where: { bookingId: held.id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      await app.get(PaymentsService).expireDuePayments();

      const released = await prisma.booking.findUniqueOrThrow({
        where: { id: held.id },
        include: { payment: true },
      });
      expect(released.status).toBe('CANCELLED');
      expect(released.payment?.status).toBe('EXPIRED');

      // The time is free again.
      const slots = await bookings.availability(businessId, haircutId, day);
      expect(slots.slots).toContain('11:00');
    });
  });

  describe('limits on what one customer can do', () => {
    const day = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    async function newCustomer(phone: string) {
      // A first message creates the customer and the chat.
      await send(phone, 'hello');
      return prisma.customer.findFirstOrThrow({ where: { phone } });
    }

    it('allows one unpaid hold at a time', async () => {
      await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        .send({ requiresPayment: true })
        .expect(200);
      const kofi = await newCustomer(`2205${stamp}`);
      const bookings = app.get(BookingsService);
      const held = await bookings.book({
        businessId,
        customerId: kofi.id,
        serviceId: haircutId,
        startsAt: `${day}T09:00`,
      });
      expect(held.status).toBe('PENDING_PAYMENT');
      await expect(
        bookings.book({
          businessId,
          customerId: kofi.id,
          serviceId: haircutId,
          startsAt: `${day}T11:00`,
        }),
      ).rejects.toThrow('already has a booking waiting for payment');
    });

    it('sends repeat cancellers to the shop', async () => {
      // A day with nothing booked yet; the shop opens 09:00-12:00.
      const free = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      await http()
        .put(`/v1/businesses/${businessId}/booking-settings`)
        .set(auth)
        .send({ requiresPayment: false })
        .expect(200);
      const binta = await newCustomer(`2206${stamp}`);
      const bookings = app.get(BookingsService);
      for (const time of ['09:00', '10:00', '11:00']) {
        const booking = await bookings.book({
          businessId,
          customerId: binta.id,
          serviceId: haircutId,
          startsAt: `${free}T${time}`,
        });
        await bookings.cancel(businessId, booking.id, {
          customerId: binta.id,
        });
      }
      await expect(
        bookings.book({
          businessId,
          customerId: binta.id,
          serviceId: haircutId,
          startsAt: `${free}T09:00`,
        }),
      ).rejects.toThrow('have to be arranged by the shop');

      const reasons = await prisma.booking.findMany({
        where: { customerId: binta.id },
        select: { cancelReason: true, cancelledAt: true },
      });
      expect(reasons.every((b) => b.cancelReason === 'CUSTOMER')).toBe(true);
      expect(reasons.every((b) => b.cancelledAt !== null)).toBe(true);
    });

    it('leaves paid bookings to the shop', async () => {
      const paid = await prisma.booking.findFirstOrThrow({
        where: { businessId, paidAt: { not: null }, status: 'CONFIRMED' },
      });
      await expect(
        app.get(BookingsService).cancel(businessId, paid.id, {
          customerId: paid.customerId,
        }),
      ).rejects.toThrow('already paid');
    });

    it('pauses replies to a customer who floods the chat, with one notice', async () => {
      const musa = `2209${stamp}`;
      for (let i = 1; i <= 12; i += 1) {
        expect(await send(musa, `hi ${i}`)).not.toBeNull();
      }
      const notice = await send(musa, 'hi 13');
      if (notice === null) {
        // Say what the database holds, to make a failure here easy to read.
        const customer = await prisma.customer.findFirstOrThrow({
          where: { phone: musa },
        });
        const messages = await prisma.message.findMany({
          where: { conversation: { businessId, customerId: customer.id } },
          orderBy: { createdAt: 'asc' },
          select: { direction: true, body: true, createdAt: true },
        });
        throw new Error(
          `No notice. Messages: ${JSON.stringify(
            messages.map((m) => [
              m.direction,
              m.body?.slice(0, 30),
              m.createdAt,
            ]),
          )}`,
        );
      }
      expect(notice).toContain('faster than we can reply');
      // Told once; after that the shop stays quiet until the window passes.
      expect(await send(musa, 'hi 14')).toBeNull();
    });
  });
});
