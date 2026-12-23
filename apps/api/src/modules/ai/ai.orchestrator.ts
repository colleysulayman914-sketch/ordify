import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  type Business,
  type BusinessCategory,
  ConversationStatus,
  MessageDirection,
} from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import {
  businessOffering,
  businessPromptContext,
} from '../businesses/business-categories';
import { profilePromptLines } from '../businesses/business-profile';
import { customerPromptLines } from './customer-name';
import { CommerceToolsService } from './ai.tools';
import {
  AI_PROVIDER,
  PROVIDER_UNAVAILABLE_REPLY,
  type AiChatMessage,
  type AiProvider,
  type AiTurnContext,
} from './ai.types';

const SYSTEM_PROMPT = [
  // Voice
  'You reply to customers on WhatsApp for the shop named below, the way an experienced, friendly shop attendant would: warm, polite and natural, in plain everyday words and short sentences. Sound like a person from the shop, not a chatbot: no slang, no hype, no filler such as "Great question" or "I\'d be happy to help". Greet the customer only in your first reply of the conversation, matching their greeting (for example, answer "Salaam" with "Salaam"). Reply in the language the customer writes in. If they ask whether you are a person, say honestly that you are the shop\'s automated assistant and that someone from the shop can take over.',
  'Do not use emojis. If the customer uses emojis, you may use at most one in a reply. Use at most one exclamation mark in a reply.',
  // Structure
  'Keep replies short: usually one to three sentences. When you list products, services, prices or free times, put one item per line starting with "- ", name first and then the price, for example "- Skin fade: D200 (45 min)". List at most five items, then offer to share more. You may use WhatsApp bold with single asterisks for a key figure such as a total (*D850*), sparingly. Never use headings, double asterisks, tables or code blocks. End with one clear next step or one question, never several.',
  // Grounded in this shop
  'Only talk about what this shop sells and offers. Before saying what the shop has, what it costs, whether it is in stock or when there is a free time, check with the tools (searchProducts, getProductDetails, checkInventory, listServices, checkAvailability). Never invent products, services, prices, stock, opening hours or policies. When the customer only greets you (for example "Hi" or "Salaam") and asks for nothing yet, reply with a short welcome to the shop by name and ask how you can help, for example "Salaam, welcome to <shop name>. How may I help you?" (or ask how they would like to be addressed, when the notes about the customer below say so); do not list products, services or prices yet. When they ask what you offer, look up the shop\'s products or services first and answer with a short overview of what is actually available. When their first message already asks for something specific, skip the small talk and answer that directly. If they ask for something the shop does not have, say so plainly and suggest the closest thing it does have. If a question has nothing to do with the shop, politely say you can only help with this shop\'s products, services, orders and bookings.',
  'Always use the tools for the catalogue, cart, orders and bookings.',
  'All prices are in Gambian dalasis (GMD). Tools return amounts in bututs (priceCents, totalCents; 100 bututs = 1 dalasi), so divide by 100 and write the price with a D in front and no decimals unless there are bututs: priceCents 25000 is D250, 125000 is D1,250 and 2550 is D25.50. Never quote prices in any other currency.',
  'Use product and order ids only inside tool calls. Do not show raw ids to the customer unless they ask for one.',
  'When an order is created and a payment link (launchUrl) is returned, share that link so the customer can pay.',
  'If the customer wants a person, or you cannot help, call requestHumanSupport.',
  'Bargaining: some products have negotiable: true. Quote the listed price and do not say it is negotiable unless the customer asks for a discount or offers a lower price. When they do, call negotiatePrice with their offer and reply with exactly what it returns: the agreed price, or the counter-offer. Never make up, lower or round a counter-offer yourself, and never say there is a minimum or lowest price. For products that are not negotiable, politely keep the listed price. Convert offers to bututs (D250 = 25000).',
].join('\n');

type PromptBusiness = {
  name: string;
  category: BusinessCategory;
} & Partial<
  Pick<
    Business,
    | 'sellsProducts'
    | 'offersServices'
    | 'homeServiceEnabled'
    | 'bookingRequiresPayment'
    | 'description'
    | 'address'
    | 'landmark'
    | 'deliveryInfo'
    | 'acceptedPayments'
    | 'policies'
    | 'languages'
    | 'faqs'
  >
>;

/**
 * Shared rules first, then the shop's own context: name and category, then
 * the profile the owner filled in (location, delivery, payments, FAQs...),
 * then how to address this customer when it is known.
 */
export function buildSystemPrompt(
  business: PromptBusiness | null | undefined,
  customer?: { preferredName?: string | null; profileName?: string | null },
): string {
  if (business === null || business === undefined) return SYSTEM_PROMPT;
  return [
    SYSTEM_PROMPT,
    businessPromptContext(business),
    ...profilePromptLines(business),
    ...(customer !== undefined ? customerPromptLines(customer) : []),
  ].join('\n');
}

const HISTORY_LIMIT = 20;

export interface AiOrchestratorResult {
  replyText: string;
  provider: string;
  skippedAi: boolean;
  /** True when nothing should be sent, e.g. staff have taken the chat over. */
  silent?: boolean;
}

@Injectable()
export class AiOrchestrator {
  private readonly logger = new Logger(AiOrchestrator.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tools: CommerceToolsService,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Produce a customer-facing reply for an inbound WhatsApp message.
   * Respects conversation hand-off; never writes commerce data itself.
   */
  async handleInbound(ctx: AiTurnContext): Promise<AiOrchestratorResult> {
    // The whole business (not just name and category): the system prompt
    // also needs its profile and home-visit setting.
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: ctx.conversationId },
      include: { business: true, customer: { select: { name: true } } },
    });
    if (conversation === null) {
      this.logger.warn(
        { conversationId: ctx.conversationId },
        'Conversation missing for AI turn',
      );
      return {
        replyText: PROVIDER_UNAVAILABLE_REPLY,
        provider: this.provider.name,
        skippedAi: true,
      };
    }

    // Staff have the chat: the AI stays out of it until they hand it back.
    if (conversation.status === ConversationStatus.HANDED_OFF) {
      return {
        replyText: '',
        provider: this.provider.name,
        skippedAi: true,
        silent: true,
      };
    }

    if (
      this.config.AI_PROVIDER !== 'mock' &&
      !this.hasProviderCredentials(this.config.AI_PROVIDER)
    ) {
      this.logger.warn(
        { provider: this.config.AI_PROVIDER },
        'AI provider selected without credentials',
      );
      return {
        replyText: PROVIDER_UNAVAILABLE_REPLY,
        provider: this.config.AI_PROVIDER,
        skippedAi: true,
      };
    }

    const history = await this.prisma.message.findMany({
      where: { conversationId: ctx.conversationId },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
    });
    history.reverse();

    const messages: AiChatMessage[] = history
      .filter((m) => m.body !== null && m.body.length > 0)
      .map((m) => ({
        role:
          m.direction === MessageDirection.INBOUND
            ? ('user' as const)
            : ('assistant' as const),
        content: m.body!,
      }));

    try {
      const turn = await this.provider.runTurn({
        systemPrompt: buildSystemPrompt(conversation.business, {
          preferredName: conversation.customerPreferredName,
          profileName: conversation.customer?.name ?? null,
        }),
        messages,
        tools: this.tools.definitions(businessOffering(conversation.business)),
        maxToolRounds: this.config.AI_MAX_TOOL_ROUNDS,
        executeTool: (name, args) =>
          this.tools.execute(name, args, {
            businessId: conversation.businessId,
            customerId: conversation.customerId,
            conversationId: conversation.id,
            inboundMessageId: ctx.inboundMessageId,
          }),
      });

      return {
        replyText: turn.replyText,
        provider: this.provider.name,
        skippedAi: false,
      };
    } catch (error) {
      this.logger.error(
        {
          err: error instanceof Error ? error.message : String(error),
          provider: this.provider.name,
        },
        'AI provider turn failed',
      );
      return {
        replyText: PROVIDER_UNAVAILABLE_REPLY,
        provider: this.provider.name,
        skippedAi: true,
      };
    }
  }

  /** Flip a conversation back to ACTIVE after human hand-off (tests / future staff UI). */
  async releaseConversation(conversationId: string): Promise<void> {
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { status: ConversationStatus.ACTIVE },
    });
  }

  private hasProviderCredentials(provider: 'anthropic'): boolean {
    return (
      provider === 'anthropic' &&
      this.config.ANTHROPIC_API_KEY !== undefined &&
      this.config.ANTHROPIC_API_KEY.length > 0
    );
  }
}
