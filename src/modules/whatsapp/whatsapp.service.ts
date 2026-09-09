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
import { CustomersService } from '../customers/customers.service';
import { WhatsAppClient } from './whatsapp.client';
import {
  normalizeWhatsAppPhone,
  verifyWhatsAppSignature,
} from './whatsapp.signature';
import {
  STUB_ACK_REPLY,
  type WhatsAppReplyJobData,
  type WhatsAppWebhookPayload,
} from './whatsapp.types';

type InboundMessage = NonNullable<
  NonNullable<
    NonNullable<
      NonNullable<WhatsAppWebhookPayload['entry']>[number]['changes']
    >[number]['value']
  >['messages']
>[number];

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly customers: CustomersService,
    private readonly client: WhatsAppClient,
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

  /** Used by the BullMQ processor (and mock path) to send the stub ack. */
  async sendStubReply(data: WhatsAppReplyJobData): Promise<void> {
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

    const already = await this.prisma.message.findFirst({
      where: {
        conversationId: data.conversationId,
        direction: MessageDirection.OUTBOUND,
        body: STUB_ACK_REPLY,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (
      already !== null &&
      already.rawPayload !== null &&
      typeof already.rawPayload === 'object' &&
      !Array.isArray(already.rawPayload) &&
      (already.rawPayload as { inboundMessageId?: string }).inboundMessageId ===
        data.inboundMessageId
    ) {
      return;
    }

    const sent = await this.client.sendText({
      phoneNumberId: data.phoneNumberId,
      to: data.to,
      body: STUB_ACK_REPLY,
    });

    await this.prisma.message.create({
      data: {
        id: newId(),
        conversationId: data.conversationId,
        direction: MessageDirection.OUTBOUND,
        waMessageId: sent.waMessageId,
        type: MessageType.TEXT,
        body: STUB_ACK_REPLY,
        rawPayload: {
          stub: true,
          inboundMessageId: data.inboundMessageId,
        },
      },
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

    const job: WhatsAppReplyJobData = {
      conversationId: conversation.id,
      inboundMessageId: created.id,
      phoneNumberId: input.phoneNumberId,
      to: phone,
    };

    await this.queue.add(WHATSAPP_REPLY_JOB, job);

    // Deterministic path for CI/mock token — still exercises send + persistence.
    if (this.config.WHATSAPP_ACCESS_TOKEN === 'test-mock-token') {
      await this.sendStubReply(job);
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
        const loc = message.location;
        const parts = [
          loc?.name,
          loc?.address,
          loc?.latitude !== undefined && loc.longitude !== undefined
            ? `${loc.latitude},${loc.longitude}`
            : undefined,
        ].filter(
          (part): part is string => part !== undefined && part.length > 0,
        );
        return {
          type: MessageType.LOCATION,
          body: parts.length > 0 ? parts.join(' | ') : null,
        };
      }
      case 'interactive':
        return { type: MessageType.INTERACTIVE, body: null };
      default:
        return { type: MessageType.UNKNOWN, body: null };
    }
  }
}
