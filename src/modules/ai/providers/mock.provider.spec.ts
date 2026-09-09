import { MockAiProvider } from './mock.provider';

describe('MockAiProvider', () => {
  const provider = new MockAiProvider();

  it('returns help for hi/help', async () => {
    const executeTool = jest.fn();
    const result = await provider.runTurn({
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'help' }],
      tools: [],
      maxToolRounds: 5,
      executeTool,
    });
    expect(result.replyText).toContain('search rice');
    expect(executeTool).not.toHaveBeenCalled();
  });

  it('routes cart to getCart', async () => {
    const executeTool = jest.fn().mockResolvedValue({
      cartId: 'c1',
      items: [],
      itemCount: 0,
    });
    const result = await provider.runTurn({
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'cart' }],
      tools: [],
      maxToolRounds: 5,
      executeTool,
    });
    expect(executeTool).toHaveBeenCalledWith('getCart', {});
    expect(result.replyText).toContain('empty');
  });

  it('routes human to requestHumanSupport', async () => {
    const executeTool = jest.fn().mockResolvedValue({
      handedOff: true,
      message: 'handing off',
    });
    const result = await provider.runTurn({
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'human' }],
      tools: [],
      maxToolRounds: 5,
      executeTool,
    });
    expect(executeTool).toHaveBeenCalledWith('requestHumanSupport', {});
    expect(result.replyText).toBe('handing off');
  });

  it('routes search prefix to searchProducts', async () => {
    const executeTool = jest.fn().mockResolvedValue({
      products: [
        {
          id: '11111111-1111-1111-1111-111111111111',
          name: 'Rice',
          priceCents: 5000,
          currency: 'GMD',
          available: 3,
        },
      ],
    });
    const result = await provider.runTurn({
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'search rice' }],
      tools: [],
      maxToolRounds: 5,
      executeTool,
    });
    expect(executeTool).toHaveBeenCalledWith('searchProducts', {
      query: 'rice',
    });
    expect(result.replyText).toContain('Rice');
  });
});
