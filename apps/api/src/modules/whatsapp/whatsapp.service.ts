import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import {
  MessageDirection,
  MessageType,
  Prisma,
} from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { WHATSAPP_QUEUE, WHATSAPP_REPLY_JOB } from '../../common/queue';
import { AiOrchestrator } from '../ai/ai.orchestrator';
import { CustomersService } from '../customers/customers.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from './whatsapp.client';
import {
  twilioNumberId,
  verifyTwilioSignature,
  type TwilioInboundParams,
} from './twilio';
import {
  vonageNumberId,
  vonageTokenMatches,
  type VonageInboundMessage,
} from './vonage';
import {
  normalizeWhatsAppPhone,
  verifyWhatsAppSignature,
} from './whatsapp.signature';
import type {
  WhatsAppReplyJobData,
  WhatsAppWebhookPayload,
} from './whatsapp.types';

type InboundMessage = NonNullable<
  NonNullable<
    NonNullable<
      NonNullable<WhatsAppWebhookPayload['entry']>[number]['changes']
    >[number]['value']
  >['messages']
>[number];

/**
 * Messages one customer may send a shop before the assistant pauses. Checked
 * in order; each window gets one polite notice, then silence until it passes.
 */
const MESSAGE_LIMITS = [
  {
    key: 'burst',
    max: 12,
    windowMs: 5 * 60 * 1000,
    notice:
      'You are sending messages faster than we can reply. Please wait a few minutes, then send your question again.',
  },
  {
    key: 'daily',
    max: 150,
    windowMs: 24 * 60 * 60 * 1000,
    notice:
      'We have received a lot of messages from you today, so automatic replies are paused until tomorrow. Someone from the shop can still reply to you here.',
  },
] as const;

type MessageLimit = (typeof MESSAGE_LIMITS)[number];

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly customers: CustomersService,
    private readonly client: WhatsAppClient,
    private readonly ai: AiOrchestrator,
    private readonly subscriptions: SubscriptionsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @InjectQueue(WHATSAPP_QUEUE) private readonly queue: Queue,
  ) {}

  verifyChallenge(mode: string, token: string, challenge: string): string {
    const expected = this.config.WHATSAPP_VERIFY_TOKEN;
    if (expected === undefined || expected.length === 0) {
      throw new ServiceUnavailableException(
        'WHATSAPP_VERIFY_TOKEN is not configured.',
      );
    }
    if (mode !== 'subscribe' || token !== expected) {
      throw new BadRequestException('Webhook verification failed.');
    }
    return challenge;
  }

  assertSignature(rawBody: Buffer, signatureHeader: string | undefined): void {
    const secret = this.config.WHATSAPP_APP_SECRET;
    if (secret === undefined || secret.length === 0) {
      throw new ServiceUnavailableException(
        'WHATSAPP_APP_SECRET is not configured.',
      );
    }
    if (rawBody.length === 0) {
      throw new BadRequestException('Missing raw request body.');
    }
    if (!verifyWhatsAppSignature(rawBody, signatureHeader, secret)) {
      throw new BadRequestException('Invalid WhatsApp signature.');
    }
  }

  async handleWebhookPayload(payload: WhatsAppWebhookPayload): Promise<void> {
    if (payload.object !== 'whatsapp_business_account') {
      return;
    }

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages') {
          continue;
        }
        const value = change.value;
        const phoneNumberId = value?.metadata?.phone_number_id;
        if (phoneNumberId === undefined || phoneNumberId.length === 0) {
          continue;
        }

        const business = await this.prisma.business.findUnique({
          where: { whatsappPhoneNumberId: phoneNumberId },
        });
        if (business === null) {
          this.logger.warn(
            { phoneNumberId },
            'No business mapped to WhatsApp phone number id',
          );
          continue;
        }

        for (const message of value?.messages ?? []) {
          await this.ingestInboundMessage({
            businessId: business.id,
            phoneNumberId,
            message,
            contactName: value?.contacts?.[0]?.profile?.name,
            rawPayload: message as unknown as Prisma.InputJsonValue,
          });
        }
      }
    }
  }

  /**
   * An incoming message from Twilio (e.g. its WhatsApp sandbox). Checked with
   * Twilio's signature, then handled exactly like a Meta webhook message for
   * the shop connected to that Twilio number.
   */
  async handleTwilioWebhook(input: {
    params: TwilioInboundParams & Record<string, unknown>;
    signature: string | undefined;
    url: string;
  }): Promise<void> {
    const authToken = this.config.TWILIO_AUTH_TOKEN;
    if (authToken === undefined || authToken.length === 0) {
      throw new ServiceUnavailableException(
        'TWILIO_AUTH_TOKEN is not configured.',
      );
    }
    if (
      !verifyTwilioSignature({
        authToken,
        url: input.url,
        params: input.params,
        signature: input.signature,
      })
    ) {
      this.logger.warn({ url: input.url }, 'Invalid Twilio signature');
      throw new BadRequestException('Invalid Twilio signature.');
    }

    const { params } = input;
    const to = params.To ?? '';
    const from = params.WaId ?? params.From ?? '';
    const sid = params.MessageSid;
    if (to === '' || from === '' || sid === undefined || sid === '') return;

    const phoneNumberId = twilioNumberId(to);
    const business = await this.prisma.business.findUnique({
      where: { whatsappPhoneNumberId: phoneNumberId },
    });
    if (business === null) {
      this.logger.warn(
        { phoneNumberId },
        'No shop is using this Twilio WhatsApp number',
      );
      return;
    }

    const latitude = Number(params.Latitude);
    const longitude = Number(params.Longitude);
    const isLocation =
      params.Latitude !== undefined &&
      params.Longitude !== undefined &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude);
    const body = params.Body ?? '';
    const message: InboundMessage = isLocation
      ? {
          from: normalizeWhatsAppPhone(from),
          id: sid,
          type: 'location',
          location: {
            latitude,
            longitude,
            ...(params.Label ? { name: params.Label } : {}),
            ...(params.Address ? { address: params.Address } : {}),
          },
        }
      : {
          from: normalizeWhatsAppPhone(from),
          id: sid,
          type: body.length > 0 ? 'text' : 'unsupported',
          ...(body.length > 0 ? { text: { body } } : {}),
        };

    await this.ingestInboundMessage({
      businessId: business.id,
      phoneNumberId,
      message,
      ...(params.ProfileName ? { contactName: params.ProfileName } : {}),
      rawPayload: {
        ...message,
        provider: 'twilio',
      } as unknown as Prisma.InputJsonValue,
    });
  }

  /**
   * An incoming message from the Vonage Messages API (e.g. its WhatsApp
   * sandbox). Our webhook URL carries a secret ?token= that only Vonage has.
   */
  async handleVonageWebhook(input: {
    payload: VonageInboundMessage;
    token: unknown;
  }): Promise<void> {
    if ((this.config.VONAGE_WEBHOOK_TOKEN ?? '') === '') {
      throw new ServiceUnavailableException(
        'VONAGE_WEBHOOK_TOKEN is not configured.',
      );
    }
    if (!vonageTokenMatches(this.config.VONAGE_WEBHOOK_TOKEN, input.token)) {
      this.logger.warn('Invalid Vonage webhook token');
      throw new BadRequestException('Invalid Vonage webhook token.');
    }

    const { payload } = input;
    if (payload.channel !== undefined && payload.channel !== 'whatsapp') return;
    const to = payload.to ?? '';
    const from = payload.from ?? '';
    const id = payload.message_uuid;
    if (to === '' || from === '' || id === undefined || id === '') return;

    const phoneNumberId = vonageNumberId(to);
    const business = await this.prisma.business.findUnique({
      where: { whatsappPhoneNumberId: phoneNumberId },
    });
    if (business === null) {
      this.logger.warn(
        { phoneNumberId },
        'No shop is using this Vonage WhatsApp number',
      );
      return;
    }

    const loc = payload.location;
    const latitude = Number(loc?.lat ?? loc?.latitude);
    const longitude = Number(loc?.long ?? loc?.longitude);
    const text = payload.text ?? '';
    const message: InboundMessage =
      payload.message_type === 'location' &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
        ? {
            from: normalizeWhatsAppPhone(from),
            id,
            type: 'location',
            location: {
              latitude,
              longitude,
              ...(loc?.name ? { name: loc.name } : {}),
              ...(loc?.address ? { address: loc.address } : {}),
            },
          }
        : {
            from: normalizeWhatsAppPhone(from),
            id,
            type: text.length > 0 ? 'text' : 'unsupported',
            ...(text.length > 0 ? { text: { body: text } } : {}),
          };

    await this.ingestInboundMessage({
      businessId: business.id,
      phoneNumberId,
      message,
      ...(payload.profile?.name ? { contactName: payload.profile.name } : {}),
      rawPayload: {
        ...message,
        provider: 'vonage',
      } as unknown as Prisma.InputJsonValue,
    });
  }

  /** Vonage delivery status callbacks: only the token is checked. */
  assertVonageToken(token: unknown): void {
    if (!vonageTokenMatches(this.config.VONAGE_WEBHOOK_TOKEN, token)) {
      throw new BadRequestException('Invalid Vonage webhook token.');
    }
  }

  /** Used by the BullMQ processor (and mock path) to send an AI reply. */
  async sendAiReply(data: WhatsAppReplyJobData): Promise<void> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: data.conversationId },
    });
    if (conversation === null) {
      this.logger.warn(
        { conversationId: data.conversationId },
        'Conversation missing for WhatsApp reply job',
      );
      return;
    }

    if (!(await this.subscriptions.isActive(conversation.businessId))) {
      return;
    }

    if (await this.hasOutboundForInbound(data)) {
      return;
    }

    const aiResult = await this.ai.handleInbound({
      businessId: conversation.businessId,
      customerId: conversation.customerId,
      conversationId: data.conversationId,
      inboundMessageId: data.inboundMessageId,
    });

    // Staff have the chat; the customer waits for a person instead.
    if (aiResult.silent === true) {
      return;
    }

    if (await this.hasOutboundForInbound(data)) {
      return;
    }

    const sent = await this.client.sendText({
      phoneNumberId: data.phoneNumberId,
      to: data.to,
      body: aiResult.replyText,
    });

    await this.prisma.message.create({
      data: {
        id: newId(),
        conversationId: data.conversationId,
        direction: MessageDirection.OUTBOUND,
        waMessageId: sent.waMessageId,
        type: MessageType.TEXT,
        body: aiResult.replyText,
        rawPayload: {
          ai: true,
          inboundMessageId: data.inboundMessageId,
          provider: aiResult.provider,
          skippedAi: aiResult.skippedAi,
        },
      },
    });
  }

  private async hasOutboundForInbound(
    data: WhatsAppReplyJobData,
  ): Promise<boolean> {
    const recent = await this.prisma.message.findMany({
      where: {
        conversationId: data.conversationId,
        direction: MessageDirection.OUTBOUND,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return recent.some((message) => {
      if (
        message.rawPayload === null ||
        typeof message.rawPayload !== 'object'
      ) {
        return false;
      }
      if (Array.isArray(message.rawPayload)) {
        return false;
      }
      return (
        (message.rawPayload as { inboundMessageId?: string })
          .inboundMessageId === data.inboundMessageId
      );
    });
  }

  private async ingestInboundMessage(input: {
    businessId: string;
    phoneNumberId: string;
    message: InboundMessage;
    contactName?: string;
    rawPayload: Prisma.InputJsonValue;
  }): Promise<void> {
    const from = input.message.from;
    const waMessageId = input.message.id;
    if (from === undefined || waMessageId === undefined) {
      return;
    }

    const existing = await this.prisma.message.findUnique({
      where: { waMessageId },
    });
    if (existing !== null) {
      return;
    }

    const phone = normalizeWhatsAppPhone(from);
    const customer = await this.customers.upsertByPhone({
      phone,
      whatsappId: phone,
      ...(input.contactName !== undefined ? { name: input.contactName } : {}),
    });

    const conversation = await this.prisma.conversation.upsert({
      where: {
        businessId_customerId: {
          businessId: input.businessId,
          customerId: customer.id,
        },
      },
      create: {
        id: newId(),
        businessId: input.businessId,
        customerId: customer.id,
      },
      update: {},
    });

    const { type, body } = this.mapMessageContent(input.message);

    let created;
    try {
      created = await this.prisma.message.create({
        data: {
          id: newId(),
          conversationId: conversation.id,
          direction: MessageDirection.INBOUND,
          waMessageId,
          type,
          body,
          rawPayload: input.rawPayload,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      throw error;
    }

    if (!(await this.subscriptions.isActive(input.businessId))) {
      await this.sendShopUnavailableReply({
        phoneNumberId: input.phoneNumberId,
        to: phone,
        conversationId: conversation.id,
        inboundMessageId: created.id,
      });
      return;
    }

    // One customer sending a flood of messages would run up AI costs and
    // drown out everyone else: past the limit, pause replies for a while.
    const limit = await this.messageLimitReached(conversation.id);
    if (limit !== null) {
      await this.sendMessageLimitNotice({
        phoneNumberId: input.phoneNumberId,
        to: phone,
        conversationId: conversation.id,
        inboundMessageId: created.id,
        limit,
      });
      return;
    }

    const job: WhatsAppReplyJobData = {
      conversationId: conversation.id,
      inboundMessageId: created.id,
      phoneNumberId: input.phoneNumberId,
      to: phone,
    };

    // Deterministic path for CI/mock token: reply inline instead of queueing.
    // Doing both ran the AI turn twice concurrently, repeating tool actions
    // such as adding to the cart.
    if (this.config.WHATSAPP_ACCESS_TOKEN === 'test-mock-token') {
      await this.sendAiReply(job);
      return;
    }

    await this.queue.add(WHATSAPP_REPLY_JOB, job);
  }

  /** Which limit this conversation is over, if any (counts the new message). */
  private async messageLimitReached(
    conversationId: string,
    now = new Date(),
  ): Promise<MessageLimit | null> {
    for (const limit of MESSAGE_LIMITS) {
      const count = await this.prisma.message.count({
        where: {
          conversationId,
          direction: MessageDirection.INBOUND,
          createdAt: { gte: new Date(now.getTime() - limit.windowMs) },
        },
      });
      if (count > limit.max) return limit;
    }
    return null;
  }

  /** Tell the customer once per window; after that, stay quiet. */
  private async sendMessageLimitNotice(input: {
    phoneNumberId: string;
    to: string;
    conversationId: string;
    inboundMessageId: string;
    limit: MessageLimit;
  }): Promise<void> {
    const alreadyTold = await this.prisma.message.findFirst({
      where: {
        conversationId: input.conversationId,
        direction: MessageDirection.OUTBOUND,
        createdAt: { gte: new Date(Date.now() - input.limit.windowMs) },
        rawPayload: { path: ['messageLimit'], equals: input.limit.key },
      },
      select: { id: true },
    });
    this.logger.warn(
      { conversationId: input.conversationId, limit: input.limit.key },
      'Customer is over the message limit; AI replies paused',
    );
    if (alreadyTold !== null || !this.client.canSend(input.phoneNumberId)) {
      return;
    }
    try {
      const sent = await this.client.sendText({
        phoneNumberId: input.phoneNumberId,
        to: input.to,
        body: input.limit.notice,
      });
      await this.prisma.message.create({
        data: {
          id: newId(),
          conversationId: input.conversationId,
          direction: MessageDirection.OUTBOUND,
          waMessageId: sent.waMessageId,
          type: MessageType.TEXT,
          body: input.limit.notice,
          rawPayload: {
            messageLimit: input.limit.key,
            inboundMessageId: input.inboundMessageId,
          },
        },
      });
    } catch (error) {
      this.logger.warn(
        { err: error instanceof Error ? error.message : String(error) },
        'Failed to send the message-limit notice',
      );
    }
  }

  private async sendShopUnavailableReply(input: {
    phoneNumberId: string;
    to: string;
    conversationId: string;
    inboundMessageId: string;
  }): Promise<void> {
    const body =
      'This shop is temporarily unavailable. Please try again later.';

    if (!this.client.canSend(input.phoneNumberId)) {
      return;
    }

    try {
      const sent = await this.client.sendText({
        phoneNumberId: input.phoneNumberId,
        to: input.to,
        body,
      });

      await this.prisma.message.create({
        data: {
          id: newId(),
          conversationId: input.conversationId,
          direction: MessageDirection.OUTBOUND,
          waMessageId: sent.waMessageId,
          type: MessageType.TEXT,
          body,
          rawPayload: {
            subscriptionBlocked: true,
            inboundMessageId: input.inboundMessageId,
          },
        },
      });
    } catch (error) {
      this.logger.warn(
        {
          err: error instanceof Error ? error.message : String(error),
        },
        'Failed to send shop unavailable WhatsApp reply',
      );
    }
  }

  private mapMessageContent(message: InboundMessage): {
    type: MessageType;
    body: string | null;
  } {
    switch (message.type) {
      case 'text':
        return { type: MessageType.TEXT, body: message.text?.body ?? null };
      case 'location': {
        // Spelled out so the assistant (and staff in the inbox) see it is a
        // location pin; bookings read the coordinates from rawPayload.
        const loc = message.location;
        const place = [loc?.name, loc?.address]
          .filter(
            (part): part is string => part !== undefined && part.length > 0,
          )
          .join(', ');
        const coords =
          loc?.latitude !== undefined && loc.longitude !== undefined
            ? `${loc.latitude}, ${loc.longitude}`
            : '';
        if (place.length === 0 && coords.length === 0) {
          return { type: MessageType.LOCATION, body: null };
        }
        return {
          type: MessageType.LOCATION,
          body: `📍 Shared location: ${[place, coords && `(${coords})`].filter(Boolean).join(' ')}`,
        };
      }
      case 'interactive':
        return { type: MessageType.INTERACTIVE, body: null };
      default:
        return { type: MessageType.UNKNOWN, body: null };
    }
  }
}
