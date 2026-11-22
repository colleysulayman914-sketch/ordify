import type Anthropic from '@anthropic-ai/sdk';
import type { AppConfig } from '../../../common/config';
import type { AiTurnInput } from '../ai.types';
import { AnthropicProvider } from './anthropic.provider';

const config = {
  ANTHROPIC_MODEL: 'claude-haiku-5-5',
  ANTHROPIC_EFFORT: 'low',
} as AppConfig;

function message(
  stop_reason: Anthropic.Message['stop_reason'],
  content: unknown[],
): Anthropic.Message {
  return { stop_reason, content } as unknown as Anthropic.Message;
}

function setup(responses: Anthropic.Message[]) {
  const create = jest.fn();
  for (const response of responses) create.mockResolvedValueOnce(response);
  const client = { messages: { create } } as unknown as Anthropic;
  return { provider: new AnthropicProvider(client, config), create };
}

function input(overrides: Partial<AiTurnInput> = {}): AiTurnInput {
  return {
    systemPrompt: 'sys',
    messages: [{ role: 'user', content: 'do you have rice?' }],
    tools: [
      {
        name: 'searchProducts',
        description: 'Search products',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string' } },
        },
      },
    ],
    executeTool: jest.fn(),
    maxToolRounds: 5,
    ...overrides,
  };
}

/**
 * Call args as plain JSON. The provider reuses one messages array across
 * calls, so an earlier call's `messages` shows the final state of the array.
 */
function callArgs(create: jest.Mock, index: number) {
  return JSON.parse(JSON.stringify(create.mock.calls[index][0])) as {
    model: string;
    system: string;
    tools: Array<{ name: string; input_schema: unknown }>;
    tool_choice?: { type: string };
    messages: Array<{ role: string; content: unknown }>;
    output_config: { effort: string };
  };
}

describe('AnthropicProvider', () => {
  it('returns the text reply, skipping thinking blocks', async () => {
    const { provider, create } = setup([
      message('end_turn', [
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text: 'Hi there 👋' },
      ]),
    ]);

    const result = await provider.runTurn(input());

    expect(result.replyText).toBe('Hi there 👋');
    const args = callArgs(create, 0);
    expect(args.model).toBe('claude-haiku-5-5');
    expect(args.system).toBe('sys');
    expect(args.output_config).toEqual({ effort: 'low' });
    expect(args.tool_choice).toBeUndefined();
    expect(args.tools[0]).toEqual({
      name: 'searchProducts',
      description: 'Search products',
      input_schema: {
        type: 'object',
        properties: { query: { type: 'string' } },
      },
    });
  });

  it('runs tools and sends all results back in one user message', async () => {
    const assistantContent = [
      { type: 'thinking', thinking: '', signature: 'sig' },
      {
        type: 'tool_use',
        id: 't1',
        name: 'searchProducts',
        input: { query: 'rice' },
      },
      { type: 'tool_use', id: 't2', name: 'getCart', input: {} },
    ];
    const { provider, create } = setup([
      message('tool_use', assistantContent),
      message('end_turn', [{ type: 'text', text: 'We have rice 🍚' }]),
    ]);
    const executeTool = jest
      .fn()
      .mockResolvedValueOnce({ products: [{ name: 'Rice' }] })
      .mockResolvedValueOnce({ error: 'No cart yet' });

    const result = await provider.runTurn(input({ executeTool }));

    expect(result.replyText).toBe('We have rice 🍚');
    expect(executeTool).toHaveBeenCalledWith('searchProducts', {
      query: 'rice',
    });
    expect(executeTool).toHaveBeenCalledWith('getCart', {});

    const second = callArgs(create, 1);
    expect(second.messages).toHaveLength(3);
    expect(second.messages[1]).toEqual({
      role: 'assistant',
      content: assistantContent,
    });
    expect(second.messages[2]).toEqual({
      role: 'user',
      content: [
        {
          type: 'tool_result',
          tool_use_id: 't1',
          content: JSON.stringify({ products: [{ name: 'Rice' }] }),
        },
        {
          type: 'tool_result',
          tool_use_id: 't2',
          content: JSON.stringify({ error: 'No cart yet' }),
          is_error: true,
        },
      ],
    });
  });

  it('forces a text reply once the tool round limit is reached', async () => {
    const toolUse = message('tool_use', [
      { type: 'tool_use', id: 't1', name: 'searchProducts', input: {} },
    ]);
    const { provider, create } = setup([
      toolUse,
      message('end_turn', [{ type: 'text', text: 'Here is what I found' }]),
    ]);

    const result = await provider.runTurn(
      input({ maxToolRounds: 1, executeTool: jest.fn().mockResolvedValue({}) }),
    );

    expect(result.replyText).toBe('Here is what I found');
    expect(callArgs(create, 0).tool_choice).toBeUndefined();
    expect(callArgs(create, 1).tool_choice).toEqual({ type: 'none' });
  });

  it.each(['refusal', 'max_tokens'] as const)(
    'throws when Claude stops with %s',
    async (stopReason) => {
      const { provider } = setup([message(stopReason, [])]);
      await expect(provider.runTurn(input())).rejects.toThrow(stopReason);
    },
  );

  it('throws on an empty reply', async () => {
    const { provider } = setup([message('end_turn', [])]);
    await expect(provider.runTurn(input())).rejects.toThrow('empty reply');
  });

  it('drops leading assistant messages so history starts with the user', async () => {
    const { provider, create } = setup([
      message('end_turn', [{ type: 'text', text: 'ok' }]),
    ]);

    await provider.runTurn(
      input({
        messages: [
          { role: 'assistant', content: 'Welcome!' },
          { role: 'user', content: 'hi' },
          { role: 'assistant', content: 'Hello' },
          { role: 'user', content: 'rice?' },
        ],
      }),
    );

    expect(callArgs(create, 0).messages).toEqual([
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'Hello' },
      { role: 'user', content: 'rice?' },
    ]);
  });
});
