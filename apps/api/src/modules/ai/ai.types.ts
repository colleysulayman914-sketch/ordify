export const AI_PROVIDER = Symbol('AI_PROVIDER');

export type AiProviderName = 'mock' | 'anthropic';

export type AiMessageRole = 'user' | 'assistant' | 'tool' | 'system';

export interface AiChatMessage {
  role: AiMessageRole;
  content: string;
  name?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON-schema-like parameters for future LLM providers. */
  parameters: Record<string, unknown>;
}

export interface AiTurnInput {
  systemPrompt: string;
  messages: AiChatMessage[];
  tools: ToolDefinition[];
  executeTool: (name: string, args: unknown) => Promise<unknown>;
  maxToolRounds: number;
}

export interface AiTurnResult {
  replyText: string;
}

export interface AiProvider {
  readonly name: AiProviderName;
  runTurn(input: AiTurnInput): Promise<AiTurnResult>;
}

export interface AiTurnContext {
  businessId: string;
  customerId: string;
  conversationId: string;
  inboundMessageId: string;
}

export const COMMERCE_TOOL_NAMES = [
  'searchProducts',
  'getProductDetails',
  'negotiatePrice',
  'checkInventory',
  'getCart',
  'addToCart',
  'removeFromCart',
  'updateCartQuantity',
  'createOrder',
  'getOrderStatus',
  'getDeliveryStatus',
  'cancelOrder',
  'requestHumanSupport',
] as const;

export type CommerceToolName = (typeof COMMERCE_TOOL_NAMES)[number];

export const HANDED_OFF_CUSTOMER_REPLY =
  'Got it 👋 A teammate will reply here soon. I am pausing the auto replies for now.';

export const PROVIDER_UNAVAILABLE_REPLY =
  'Hmm, I am having a little trouble right now 😅 Please try again in a bit, or say human if you want someone from the team.';
