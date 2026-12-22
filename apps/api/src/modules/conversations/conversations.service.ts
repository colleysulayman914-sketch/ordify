import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ConversationStatus,
  MessageDirection,
  MessageType,
  type Message,
} from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';

/** WhatsApp only allows free-form messages this long after the customer's last one. */
export const CUSTOMER_SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const LIST_LIMIT = 50;
const THREAD_LIMIT = 200;

export type MessageSender = 'customer' | 'ai' | 'staff' | 'system';

export interface ConversationSummary {
  id: string;
  status: ConversationStatus;
  customer: { id: string; name: string | null; phone: string };
  lastMessage: {
    body: string | null;
    direction: MessageDirection;
    sender: MessageSender;
    createdAt: Date;
  } | null;
  lastActivityAt: Date;
}

export interface ThreadMessage {
  id: string;
  direction: MessageDirection;
  sender: MessageSender;
  type: MessageType;
  body: string | null;
  createdAt: Date;
}

/** Staff inbox: read customer chats, reply as a person, take over and hand back. */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppClient,
  ) {}

  async list(businessId: string): Promise<ConversationSummary[]> {
    const conversations = await this.prisma.conversation.findMany({
      where: { businessId },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return conversations
      .map((c) => {
        const last = c.messages[0];
        return {
          id: c.id,
          status: c.status,
          customer: withPreferredName(c.customer, c.customerPreferredName),
          lastMessage:
            last === undefined
              ? null
              : {
                  body: last.body,
                  direction: last.direction,
                  sender: senderOf(last),
                  createdAt: last.createdAt,
                },
          lastActivityAt: last?.createdAt ?? c.updatedAt,
        };
      })
      .sort((a, b) => {
        // Chats waiting for staff first, then the most recent.
        const waitingA = a.status === ConversationStatus.HANDED_OFF ? 0 : 1;
        const waitingB = b.status === ConversationStatus.HANDED_OFF ? 0 : 1;
        if (waitingA !== waitingB) return waitingA - waitingB;
        return b.lastActivityAt.getTime() - a.lastActivityAt.getTime();
      })
      .slice(0, LIST_LIMIT);
  }

  async thread(businessId: string, conversationId: string) {
    const conversation = await this.load(businessId, conversationId);
    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: THREAD_LIMIT,
    });
    messages.reverse();
    const lastInbound = [...messages]
      .reverse()
      .find((m) => m.direction === MessageDirection.INBOUND);
    return {
      id: conversation.id,
      status: conversation.status,
      customer: withPreferredName(
        conversation.customer,
        conversation.customerPreferredName,
      ),
      canReply: withinServiceWindow(lastInbound?.createdAt ?? null),
      messages: messages.map((m): ThreadMessage => ({
        id: m.id,
        direction: m.direction,
        sender: senderOf(m),
        type: m.type,
        body: m.body,
        createdAt: m.createdAt,
      })),
    };
  }

  /**
   * Send a message from a staff member. Replying also takes the chat over,
   * so the AI doesn't answer on top of the person.
   */
  async reply(
    businessId: string,
    conversationId: string,
    userId: string,
    body: string,
  ): Promise<ThreadMessage> {
    const text = body.trim();
    if (text.length === 0) {
      throw new BadRequestException('Write a message first.');
    }
    const conversation = await this.load(businessId, conversationId);
    if (conversation.business.whatsappPhoneNumberId === null) {
      throw new BadRequestException(
        'Connect your WhatsApp number before replying to customers.',
      );
    }

    const lastInbound = await this.prisma.message.findFirst({
      where: { conversationId, direction: MessageDirection.INBOUND },
      orderBy: { createdAt: 'desc' },
    });
    if (!withinServiceWindow(lastInbound?.createdAt ?? null)) {
      throw new BadRequestException(
        "WhatsApp only allows replies within 24 hours of the customer's last message. Wait for them to message again.",
      );
    }

    const sent = await this.whatsapp.sendText({
      phoneNumberId: conversation.business.whatsappPhoneNumberId,
      to: conversation.customer.phone,
      body: text,
    });

    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          id: newId(),
          conversationId,
          direction: MessageDirection.OUTBOUND,
          waMessageId: sent.waMessageId,
          type: MessageType.TEXT,
          body: text,
          rawPayload: { staff: true, userId },
        },
      }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { status: ConversationStatus.HANDED_OFF },
      }),
    ]);

    return {
      id: message.id,
      direction: message.direction,
      sender: 'staff',
      type: message.type,
      body: message.body,
      createdAt: message.createdAt,
    };
  }

  /** Staff take the chat: the AI stops replying. */
  async takeOver(businessId: string, conversationId: string) {
    return this.setStatus(
      businessId,
      conversationId,
      ConversationStatus.HANDED_OFF,
    );
  }

  /** Give the chat back to the AI. */
  async handBack(businessId: string, conversationId: string) {
    return this.setStatus(
      businessId,
      conversationId,
      ConversationStatus.ACTIVE,
    );
  }

  private async setStatus(
    businessId: string,
    conversationId: string,
    status: ConversationStatus,
  ) {
    await this.load(businessId, conversationId);
    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { status },
    });
    return { id: updated.id, status: updated.status };
  }

  private async load(businessId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, businessId },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        business: { select: { whatsappPhoneNumberId: true } },
      },
    });
    if (conversation === null) {
      throw new NotFoundException('Conversation not found.');
    }
    return conversation;
  }
}

/** Who wrote a message, from how it was stored. */
export function senderOf(
  message: Pick<Message, 'direction' | 'rawPayload'>,
): MessageSender {
  if (message.direction === MessageDirection.INBOUND) return 'customer';
  const raw = message.rawPayload;
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    if ((raw as Record<string, unknown>).staff === true) return 'staff';
    if ((raw as Record<string, unknown>).ai === true) return 'ai';
  }
  return 'system';
}

export function withinServiceWindow(
  lastInboundAt: Date | null,
  now: Date = new Date(),
): boolean {
  return (
    lastInboundAt !== null &&
    now.getTime() - lastInboundAt.getTime() <= CUSTOMER_SERVICE_WINDOW_MS
  );
}

/** Staff see the name the customer asked to be called, if they gave one. */
function withPreferredName<T extends { name: string | null }>(
  customer: T,
  preferredName: string | null,
): T {
  return preferredName !== null
    ? { ...customer, name: preferredName }
    : customer;
}
