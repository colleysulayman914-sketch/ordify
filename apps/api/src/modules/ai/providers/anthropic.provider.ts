import Anthropic from '@anthropic-ai/sdk';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../../common/config';
import type {
  AiChatMessage,
  AiProvider,
  AiTurnInput,
  AiTurnResult,
  ToolDefinition,
} from '../ai.types';

export const ANTHROPIC_CLIENT = Symbol('ANTHROPIC_CLIENT');

/** WhatsApp replies are short; this leaves room for adaptive thinking too. */
const MAX_TOKENS = 4096;

/**
 * Claude via the Anthropic Messages API, with a manual tool loop so the
 * orchestrator keeps control of tool execution and the round limit.
 */
@Injectable()
export class AnthropicProvider implements AiProvider {
  readonly name = 'anthropic' as const;

  constructor(
    @Inject(ANTHROPIC_CLIENT) private readonly client: Anthropic,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async runTurn(input: AiTurnInput): Promise<AiTurnResult> {
    const tools = input.tools.map(toAnthropicTool);
    const messages = toAnthropicMessages(input.messages);
    if (messages.length === 0) {
      throw new Error('No customer message to reply to');
    }

    let toolRounds = 0;
    for (;;) {
      const roundsExhausted = toolRounds >= input.maxToolRounds;
      const response = await this.client.messages.create({
        model: this.config.ANTHROPIC_MODEL,
        max_tokens: MAX_TOKENS,
        system: input.systemPrompt,
        tools,
        // Out of tool rounds: ask for a plain text answer with what it has.
        ...(roundsExhausted ? { tool_choice: { type: 'none' as const } } : {}),
        messages,
        output_config: { effort: this.config.ANTHROPIC_EFFORT },
        cache_control: { type: 'ephemeral' },
      });

      switch (response.stop_reason) {
        case 'end_turn':
        case 'stop_sequence':
          return { replyText: extractReply(response) };

        case 'pause_turn':
          messages.push({ role: 'assistant', content: response.content });
          continue;

        case 'tool_use': {
          if (roundsExhausted) {
            throw new Error('Claude requested tools after the round limit');
          }
          toolRounds += 1;
          // Keep the full content (thinking blocks included) for the next call.
          messages.push({ role: 'assistant', content: response.content });
          messages.push({
            role: 'user',
            content: await runTools(response.content, input.executeTool),
          });
          continue;
        }

        default:
          // refusal, max_tokens, or anything unexpected: the orchestrator
          // catches this and sends the customer a friendly fallback.
          throw new Error(
            `Claude stopped without a reply (stop_reason=${String(response.stop_reason)})`,
          );
      }
    }
  }
}

function toAnthropicTool(tool: ToolDefinition): Anthropic.Tool {
  return {
    name: tool.name,
    description: tool.description,
    input_schema: tool.parameters as Anthropic.Tool.InputSchema,
  };
}

/** Map stored history to API messages; the first message must be from the user. */
function toAnthropicMessages(
  history: AiChatMessage[],
): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [];
  for (const message of history) {
    if (message.role !== 'user' && message.role !== 'assistant') continue;
    if (messages.length === 0 && message.role !== 'user') continue;
    messages.push({ role: message.role, content: message.content });
  }
  return messages;
}

async function runTools(
  content: Anthropic.ContentBlock[],
  executeTool: AiTurnInput['executeTool'],
): Promise<Anthropic.ToolResultBlockParam[]> {
  const toolUses = content.filter(
    (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
  );
  // All results go back in one user message.
  return Promise.all(
    toolUses.map(async (toolUse) => {
      const result = await executeTool(toolUse.name, toolUse.input);
      const isError =
        typeof result === 'object' && result !== null && 'error' in result;
      return {
        type: 'tool_result' as const,
        tool_use_id: toolUse.id,
        content: JSON.stringify(result ?? null),
        ...(isError ? { is_error: true } : {}),
      };
    }),
  );
}

function extractReply(response: Anthropic.Message): string {
  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();
  if (text.length === 0) {
    throw new Error('Claude returned an empty reply');
  }
  return text;
}
