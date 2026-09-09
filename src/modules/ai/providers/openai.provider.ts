import { Injectable } from '@nestjs/common';
import type {
  AiProvider,
  AiTurnInput,
  AiTurnResult,
} from '../ai.types';

/**
 * Placeholder for a future OpenAI Responses/Chat Completions + tools client.
 * No network calls in this slice.
 */
@Injectable()
export class OpenAiProvider implements AiProvider {
  readonly name = 'openai' as const;

  async runTurn(_input: AiTurnInput): Promise<AiTurnResult> {
    void _input;
    throw new Error(
      'OpenAI provider is not implemented yet. Set AI_PROVIDER=mock for development.',
    );
  }
}
