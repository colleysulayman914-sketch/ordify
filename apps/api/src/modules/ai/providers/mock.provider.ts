import { Injectable } from '@nestjs/common';
import type { AiProvider, AiTurnInput, AiTurnResult } from '../ai.types';

const HELP = [
  'Hey! I can help you shop here 😊',
  '',
  'Try things like:',
  '🔍 search rice   find products',
  '🧺 cart   see what is in your basket',
  '➕ add <productId> 1   add an item',
  '🗑️ remove <productId>   take something out',
  '🤝 offer <productId> 750   make a price offer',
  '✅ checkout   place your order',
  '📦 status   check your latest order',
  '👋 human   chat with a person',
].join('\n');

@Injectable()
export class MockAiProvider implements AiProvider {
  readonly name = 'mock' as const;

  async runTurn(input: AiTurnInput): Promise<AiTurnResult> {
    const lastUser = [...input.messages]
      .reverse()
      .find((m) => m.role === 'user');
    const text = (lastUser?.content ?? '').trim();
    const lower = text.toLowerCase();

    if (text.length === 0) {
      return { replyText: HELP };
    }

    if (
      lower === 'help' ||
      lower === 'hi' ||
      lower === 'hello' ||
      lower === 'menu'
    ) {
      return { replyText: HELP };
    }

    if (lower === 'human' || lower === 'agent' || lower.includes('human')) {
      const result = await input.executeTool('requestHumanSupport', {});
      return { replyText: formatToolReply('requestHumanSupport', result) };
    }

    if (lower === 'cart' || lower.startsWith('cart ')) {
      const result = await input.executeTool('getCart', {});
      return { replyText: formatToolReply('getCart', result) };
    }

    if (lower === 'checkout' || lower.startsWith('checkout ')) {
      const result = await input.executeTool('createOrder', {});
      return { replyText: formatToolReply('createOrder', result) };
    }

    if (
      lower === 'status' ||
      lower === 'order' ||
      lower.startsWith('status ') ||
      lower.startsWith('order ')
    ) {
      const orderIdMatch = text.match(
        /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i,
      );
      const result = await input.executeTool(
        'getOrderStatus',
        orderIdMatch !== null ? { orderId: orderIdMatch[1] } : {},
      );
      return { replyText: formatToolReply('getOrderStatus', result) };
    }

    const addMatch = text.match(/^add\s+([0-9a-f-]{36})(?:\s+(\d+))?$/i);
    if (addMatch !== null) {
      const quantity = addMatch[2] !== undefined ? Number(addMatch[2]) : 1;
      const result = await input.executeTool('addToCart', {
        productId: addMatch[1],
        quantity,
      });
      return { replyText: formatToolReply('addToCart', result) };
    }

    const removeMatch = text.match(/^remove\s+([0-9a-f-]{36})$/i);
    if (removeMatch !== null) {
      const result = await input.executeTool('removeFromCart', {
        productId: removeMatch[1],
      });
      return { replyText: formatToolReply('removeFromCart', result) };
    }

    // "offer <productId> 750" — a price offer in dalasis, for bargaining.
    const offerMatch = text.match(
      /^offer\s+([0-9a-f-]{36})\s+D?(\d+(?:\.\d{1,2})?)$/i,
    );
    if (offerMatch !== null) {
      const result = await input.executeTool('negotiatePrice', {
        productId: offerMatch[1],
        offerPriceCents: Math.round(Number(offerMatch[2]) * 100),
      });
      return { replyText: formatToolReply('negotiatePrice', result) };
    }

    if (lower.startsWith('search ') || lower.startsWith('find ')) {
      const query = text.replace(/^(search|find)\s+/i, '').trim();
      const result = await input.executeTool('searchProducts', { query });
      return { replyText: formatToolReply('searchProducts', result) };
    }

    // Default: treat free text as a product search so casual messages still
    // get a useful reply in e2e without requiring the help keyword.
    if (text.length > 0) {
      const result = await input.executeTool('searchProducts', {
        query: text,
      });
      const formatted = formatToolReply('searchProducts', result);
      if (
        typeof result === 'object' &&
        result !== null &&
        'products' in result &&
        Array.isArray((result as { products: unknown[] }).products) &&
        (result as { products: unknown[] }).products.length === 0
      ) {
        return {
          replyText: `${formatted}\n\n${HELP}`,
        };
      }
      return { replyText: formatted };
    }

    return { replyText: HELP };
  }
}

function formatToolReply(tool: string, result: unknown): string {
  if (
    typeof result === 'object' &&
    result !== null &&
    'error' in result &&
    typeof (result as { error: unknown }).error === 'string'
  ) {
    return `Oops, that did not work 😕 ${(result as { error: string }).error}`;
  }

  if (tool === 'negotiatePrice' && isRecord(result)) {
    const dalasis = (cents: unknown) =>
      typeof cents === 'number' ? `D${(cents / 100).toFixed(2)}` : '';
    if (result.accepted === true) {
      return `Deal 🤝 ${String(result.name)} for ${dalasis(result.agreedPriceCents)} each. Add it to your cart and check out whenever you're ready.`;
    }
    if (result.accepted === false) {
      return result.finalOffer === true
        ? `I really can't go lower than ${dalasis(result.counterPriceCents)} for ${String(result.name)} 🙏`
        : `How about ${dalasis(result.counterPriceCents)} for ${String(result.name)}? 😊`;
    }
    return `Sorry, ${String(result.name)} has a fixed price of ${dalasis(result.priceCents)}.`;
  }

  if (
    tool === 'searchProducts' &&
    isRecord(result) &&
    Array.isArray(result.products)
  ) {
    const products = result.products as Array<{
      id?: string;
      name?: string;
      priceCents?: number;
      currency?: string;
      available?: number;
    }>;
    if (products.length === 0) {
      return 'I could not find anything matching that 🔍 Want to try another word?';
    }
    const lines = products.slice(0, 8).map((p) => {
      const price =
        p.priceCents !== undefined
          ? `${(p.priceCents / 100).toFixed(2)} ${p.currency ?? ''}`.trim()
          : '';
      return `🛍️ ${p.name ?? 'Product'}  ${price}  in stock: ${String(p.available ?? 0)}\n   id: ${p.id ?? '?'}`;
    });
    return ['Here is what I found ✨', ...lines].join('\n');
  }

  if (tool === 'getCart' && isRecord(result) && Array.isArray(result.items)) {
    const items = result.items as Array<{
      name?: string;
      quantity?: number;
      productId?: string;
    }>;
    if (items.length === 0) {
      return 'Your cart is empty for now 🧺 Want me to help you find something?';
    }
    const lines = items.map(
      (item) =>
        `🧺 ${item.name ?? 'Item'}  x${String(item.quantity ?? 0)}\n   id: ${item.productId ?? '?'}`,
    );
    return ['Here is your cart 🛒', ...lines].join('\n');
  }

  if (
    tool === 'createOrder' &&
    isRecord(result) &&
    typeof result.orderId === 'string'
  ) {
    const total =
      result.totalCents !== undefined
        ? `${String(result.totalCents)} ${String(result.currency ?? '')}`.trim()
        : '';
    return [
      'Nice, your order is in ✅',
      `Order: ${result.orderId}`,
      `Status: ${String(result.status ?? '')}`,
      `Payment: ${String(result.paymentStatus ?? '')}`,
      total.length > 0 ? `Total: ${total}` : '',
      typeof result.launchUrl === 'string' && result.launchUrl.length > 0
        ? `Pay here 💳 ${result.launchUrl}`
        : 'Payment link is not ready yet. Try status in a moment.',
    ]
      .filter((line) => line.length > 0)
      .join('\n');
  }

  if (
    tool === 'getOrderStatus' &&
    isRecord(result) &&
    typeof result.orderId === 'string'
  ) {
    const total =
      result.totalCents !== undefined
        ? `${String(result.totalCents)} ${String(result.currency ?? '')}`.trim()
        : '';
    return [
      `Here is your order update 📦`,
      `Order: ${result.orderId}`,
      `Status: ${String(result.status ?? '')}`,
      `Payment: ${String(result.paymentStatus ?? '')}`,
      total.length > 0 ? `Total: ${total}` : '',
    ]
      .filter((line) => line.length > 0)
      .join('\n');
  }

  if (
    tool === 'requestHumanSupport' &&
    isRecord(result) &&
    result.handedOff === true
  ) {
    return typeof result.message === 'string'
      ? result.message
      : 'All set 🙌 Someone from the team will jump in and chat with you soon.';
  }

  if (isRecord(result) && result.available === false) {
    return typeof result.message === 'string'
      ? result.message
      : 'That is not ready yet 🚧 Want help with products or your cart instead?';
  }

  if (
    tool === 'addToCart' ||
    tool === 'removeFromCart' ||
    tool === 'updateCartQuantity'
  ) {
    return formatToolReply('getCart', result);
  }

  return JSON.stringify(result);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
