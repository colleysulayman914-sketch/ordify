import { ConversationStatus } from '../../generated/prisma/client';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { Test } from '@nestjs/testing';
import { AiOrchestrator } from './ai.orchestrator';
import { CommerceToolsService } from './ai.tools';
import { AI_PROVIDER, type AiProvider } from './ai.types';

describe('AiOrchestrator', () => {
  const prisma = {
    conversation: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    message: {
      findMany: jest.fn(),
    },
  };

  const tools = {
    definitions: jest.fn().mockReturnValue([]),
    execute: jest.fn(),
  };

  const provider: AiProvider = {
    name: 'mock',
    runTurn: jest.fn().mockResolvedValue({ replyText: 'from-provider' }),
  };

  let orchestrator: AiOrchestrator;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AiOrchestrator,
        { provide: PrismaService, useValue: prisma },
        { provide: CommerceToolsService, useValue: tools },
        { provide: AI_PROVIDER, useValue: provider },
        {
          provide: APP_CONFIG,
          useValue: {
            AI_PROVIDER: 'mock',
            AI_MAX_TOOL_ROUNDS: 5,
            ANTHROPIC_API_KEY: undefined,
          },
        },
      ],
    }).compile();
    orchestrator = module.get(AiOrchestrator);
  });

  it('stays silent when staff have taken the conversation over', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      businessId: 'b1',
      customerId: 'c1',
      status: ConversationStatus.HANDED_OFF,
    });

    const result = await orchestrator.handleInbound({
      businessId: 'b1',
      customerId: 'c1',
      conversationId: 'conv-1',
      inboundMessageId: 'm1',
    });

    expect(result.skippedAi).toBe(true);
    expect(result.silent).toBe(true);
    expect(result.replyText).toBe('');
    expect(provider.runTurn).not.toHaveBeenCalled();
  });

  it('calls provider for active conversations', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      businessId: 'b1',
      customerId: 'c1',
      status: ConversationStatus.ACTIVE,
      business: {
        name: 'Kairaba Pharmacy',
        category: 'PHARMACY',
        sellsProducts: true,
        offersServices: true,
      },
    });
    prisma.message.findMany.mockResolvedValue([
      {
        direction: 'INBOUND',
        body: 'cart',
      },
    ]);

    const result = await orchestrator.handleInbound({
      businessId: 'b1',
      customerId: 'c1',
      conversationId: 'conv-1',
      inboundMessageId: 'm1',
    });

    expect(result.skippedAi).toBe(false);
    expect(result.replyText).toBe('from-provider');
    expect(provider.runTurn).toHaveBeenCalled();
    // Only the tools for what this shop offers.
    expect(tools.definitions).toHaveBeenCalledWith({
      sellsProducts: true,
      offersServices: true,
    });
  });

  it("gives the AI the shop's profile and how to address the customer", async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'conv-1',
      businessId: 'b1',
      customerId: 'c1',
      status: ConversationStatus.ACTIVE,
      customerPreferredName: 'Fatou',
      customer: { name: 'Fatou Jallow' },
      business: {
        name: "Awa's Salon & Beauty",
        category: 'BARBER_SALON',
        homeServiceEnabled: true,
        address: 'Kololi',
      },
    });
    prisma.message.findMany.mockResolvedValue([
      { direction: 'INBOUND', body: 'Hi' },
    ]);

    await orchestrator.handleInbound({
      businessId: 'b1',
      customerId: 'c1',
      conversationId: 'conv-1',
      inboundMessageId: 'm1',
    });

    // The whole business is loaded, not just name and category.
    expect(prisma.conversation.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: { business: true, customer: { select: { name: true } } },
      }),
    );
    const { systemPrompt } = (provider.runTurn as jest.Mock).mock.calls[0][0];
    expect(systemPrompt).toContain('Location: Kololi');
    expect(systemPrompt).toContain('visits customers at home');
    expect(systemPrompt).toContain('The customer asked to be called Fatou.');
  });

  it('releaseConversation sets ACTIVE', async () => {
    prisma.conversation.update.mockResolvedValue({});
    await orchestrator.releaseConversation('conv-1');
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: { status: ConversationStatus.ACTIVE },
    });
  });
});
