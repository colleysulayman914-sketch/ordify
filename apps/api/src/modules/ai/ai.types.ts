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
  'listServices',
  'checkAvailability',
  'bookAppointment',
  'getMyBookings',
  'cancelBooking',
  'requestHumanSupport',
  'rememberCustomerName',
] as const;

export type CommerceToolName = (typeof COMMERCE_TOOL_NAMES)[number];

export const PROVIDER_UNAVAILABLE_REPLY =
  'Sorry, I am having trouble replying right now. Please try again in a few minutes, or type "human" to talk to someone from the shop.';
