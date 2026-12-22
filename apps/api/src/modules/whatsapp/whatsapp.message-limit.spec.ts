import { WhatsAppService } from './whatsapp.service';

/** A customer flooding the chat: AI replies pause, with one notice. */
describe('WhatsAppService message limits', () => {
  const prisma = {
    message: {
      findUnique: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
    },
    conversation: { upsert: jest.fn() },
  };
  const customers = { upsertByPhone: jest.fn() };
  const client = {
    canSend: jest.fn(() => true),
    sendText: jest.fn().mockResolvedValue({ waMessageId: 'wa-out' }),
  };
  const subscriptions = { isActive: jest.fn().mockResolvedValue(true) };
  const queue = { add: jest.fn() };
  let service: WhatsAppService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.message.findUnique.mockResolvedValue(null);
    prisma.message.create.mockImplementation(async ({ data }) => data);
    prisma.conversation.upsert.mockResolvedValue({ id: 'conv-1' });
    customers.upsertByPhone.mockResolvedValue({ id: 'cust-1' });
    service = new WhatsAppService(
      prisma as never,
      customers as never,
      client as never,
      {} as never,
      subscriptions as never,
      { WHATSAPP_ACCESS_TOKEN: 'real-token' } as never,
      queue as never,
    );
  });

  function receive(id: string) {
    return service.handleWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: 'pn-1' },
                messages: [
                  {
                    from: '2207000000',
                    id,
                    timestamp: '1',
                    type: 'text',
                    text: { body: 'hi' },
                  },
                ],
              },
            },
          ],
        },
      ],
    } as never);
  }

  beforeEach(() => {
    Object.assign(prisma, {
      business: {
        findUnique: jest.fn().mockResolvedValue({ id: 'b1' }),
      },
    });
  });

  it('replies normally under the limit', async () => {
    prisma.message.count.mockResolvedValue(12);
    await receive('in-12');
    expect(queue.add).toHaveBeenCalledTimes(1);
    expect(client.sendText).not.toHaveBeenCalled();
  });

  it('pauses the assistant and sends one notice over the limit', async () => {
    prisma.message.count.mockResolvedValue(13);
    prisma.message.findFirst.mockResolvedValue(null);
    await receive('in-13');

    expect(queue.add).not.toHaveBeenCalled();
    expect(client.sendText.mock.calls[0][0].body).toContain(
      'faster than we can reply',
    );
    expect(prisma.message.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        direction: 'OUTBOUND',
        body: expect.stringContaining('faster than we can reply'),
      }),
    });
  });

  it('stays quiet once the customer has been told', async () => {
    prisma.message.count.mockResolvedValue(14);
    prisma.message.findFirst.mockResolvedValue({ id: 'told' });
    await receive('in-14');

    expect(queue.add).not.toHaveBeenCalled();
    expect(client.sendText).not.toHaveBeenCalled();
  });
});
