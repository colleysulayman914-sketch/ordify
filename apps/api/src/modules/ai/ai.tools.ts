import { HttpException, Injectable } from '@nestjs/common';
import { ConversationStatus } from '../../generated/prisma/client';
import { isDomainError } from '../../common/errors';
import { PrismaService } from '../../common/prisma';
import { formatDateTime } from '../bookings/booking-slots';
import {
  BookingsService,
  summarizeService,
} from '../bookings/bookings.service';
import type { BusinessOffering } from '../businesses/business-categories';
import { CartService } from '../cart/cart.service';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
import { isNegotiable } from '../products/price-negotiation';
import { PriceNegotiationService } from '../products/price-negotiation.service';
import { ProductsService } from '../products/products.service';
import { cleanCustomerName } from './customer-name';
import type {
  AiTurnContext,
  CommerceToolName,
  ToolDefinition,
} from './ai.types';

const UNAVAILABLE = {
  available: false as const,
  message:
    'That is not ready yet 🚧 Hang tight, we are still building it. Want help with products or your cart instead?',
};

/** Only given to the assistant when the shop sells products. */
const PRODUCT_TOOLS = new Set<string>([
  'searchProducts',
  'getProductDetails',
  'negotiatePrice',
  'checkInventory',
  'addToCart',
  'updateCartQuantity',
  'createOrder',
] satisfies CommerceToolName[]);

/**
 * Only given to the assistant when the shop offers services. Looking up and
 * cancelling existing bookings always works, like order status for products.
 */
const SERVICE_TOOLS = new Set<string>([
  'listServices',
  'checkAvailability',
  'bookAppointment',
] satisfies CommerceToolName[]);

@Injectable()
export class CommerceToolsService {
  constructor(
    private readonly products: ProductsService,
    private readonly inventory: InventoryService,
    private readonly cart: CartService,
    private readonly orders: OrdersService,
    private readonly prisma: PrismaService,
    private readonly negotiations: PriceNegotiationService,
    private readonly bookings: BookingsService,
  ) {}

  /** The tools for what this shop offers (everything when not given). */
  definitions(
    offering: BusinessOffering = { sellsProducts: true, offersServices: true },
  ): ToolDefinition[] {
    return this.allDefinitions().filter(
      (tool) =>
        (offering.sellsProducts || !PRODUCT_TOOLS.has(tool.name)) &&
        (offering.offersServices || !SERVICE_TOOLS.has(tool.name)),
    );
  }

  private allDefinitions(): ToolDefinition[] {
    return [
      {
        name: 'searchProducts',
        description: 'Search active products for this business by free text.',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string' } },
        },
      },
      {
        name: 'getProductDetails',
        description: 'Get one product by id.',
        parameters: {
          type: 'object',
          properties: { productId: { type: 'string' } },
          required: ['productId'],
        },
      },
      {
        name: 'negotiatePrice',
        description:
          "Pass the customer's price offer for a negotiable product (negotiable: true) and get the shop's answer: accepted with the agreed per-unit price, a counter-offer, or a fixed price. Always use this instead of deciding a price yourself. An agreed price applies automatically at checkout.",
        parameters: {
          type: 'object',
          properties: {
            productId: { type: 'string' },
            offerPriceCents: {
              type: 'integer',
              minimum: 1,
              description:
                "The customer's offer per unit in bututs (D250 = 25000).",
            },
          },
          required: ['productId', 'offerPriceCents'],
        },
      },
      {
        name: 'checkInventory',
        description: 'Check available/reserved/sold stock for a product.',
        parameters: {
          type: 'object',
          properties: { productId: { type: 'string' } },
          required: ['productId'],
        },
      },
      {
        name: 'getCart',
        description: 'Get the customer cart for this business.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'addToCart',
        description: 'Add a product quantity to the cart.',
        parameters: {
          type: 'object',
          properties: {
            productId: { type: 'string' },
            quantity: { type: 'integer', minimum: 1 },
          },
          required: ['productId', 'quantity'],
        },
      },
      {
        name: 'removeFromCart',
        description: 'Remove a product from the cart.',
        parameters: {
          type: 'object',
          properties: { productId: { type: 'string' } },
          required: ['productId'],
        },
      },
      {
        name: 'updateCartQuantity',
        description: 'Set the quantity of a cart line.',
        parameters: {
          type: 'object',
          properties: {
            productId: { type: 'string' },
            quantity: { type: 'integer', minimum: 1 },
          },
          required: ['productId', 'quantity'],
        },
      },
      {
        name: 'createOrder',
        description: 'Checkout the cart into an awaiting-payment order.',
        parameters: {
          type: 'object',
          properties: {
            deliveryAddress: { type: 'string' },
          },
        },
      },
      {
        name: 'getOrderStatus',
        description:
          'Get the latest order for the customer, or a specific order id.',
        parameters: {
          type: 'object',
          properties: { orderId: { type: 'string' } },
        },
      },
      {
        name: 'getDeliveryStatus',
        description: 'Delivery tracking (not available yet).',
        parameters: {
          type: 'object',
          properties: { orderId: { type: 'string' } },
        },
      },
      {
        name: 'cancelOrder',
        description: 'Cancel an order (not available yet).',
        parameters: {
          type: 'object',
          properties: { orderId: { type: 'string' } },
          required: ['orderId'],
        },
      },
      {
        name: 'listServices',
        description:
          'List the bookable services (name, price in bututs, duration in minutes, availableAtHome). homeService lists the areas the shop visits customers in and the home visit fee for each area (bututs), or is null when the shop has no home visits.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'checkAvailability',
        description:
          'Get free start times (Gambia time, HH:MM) for a service on a date. Set atHome for a home visit, which also needs travel time.',
        parameters: {
          type: 'object',
          properties: {
            serviceId: { type: 'string' },
            date: { type: 'string', description: 'YYYY-MM-DD' },
            atHome: { type: 'boolean' },
          },
          required: ['serviceId', 'date'],
        },
      },
      {
        name: 'bookAppointment',
        description:
          'Book a service at a free start time. Only call after the customer confirmed the service, day and time (and for a home visit, the area and fee). If the shop requires payment, the booking comes back with status PENDING_PAYMENT and a payment link (payment.launchUrl, payment.amountCents, payment.holdUntil): the time is only held until then and is confirmed once paid in full. Otherwise it is confirmed immediately. For a home visit set atHome, area (one of homeService.areas) and address; a location the customer shared in this chat is attached automatically. The result has the home visit fee and total.',
        parameters: {
          type: 'object',
          properties: {
            serviceId: { type: 'string' },
            startsAt: {
              type: 'string',
              description:
                'Gambia time, YYYY-MM-DDTHH:MM, e.g. 2026-11-25T10:30',
            },
            note: {
              type: 'string',
              description:
                'Optional details from the customer, e.g. style wanted.',
            },
            atHome: { type: 'boolean' },
            area: {
              type: 'string',
              description:
                'Home visit area, exactly as listed in homeService.areas.',
            },
            address: {
              type: 'string',
              description:
                'Home visit address, directions or landmark in the customer’s words.',
            },
          },
          required: ['serviceId', 'startsAt'],
        },
      },
      {
        name: 'getMyBookings',
        description: "List the customer's upcoming bookings.",
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'cancelBooking',
        description:
          "Cancel one of the customer's upcoming bookings. Confirm with the customer first.",
        parameters: {
          type: 'object',
          properties: { bookingId: { type: 'string' } },
          required: ['bookingId'],
        },
      },
      {
        name: 'requestHumanSupport',
        description: 'Hand the conversation to a human and pause automation.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'rememberCustomerName',
        description:
          'Save the name the customer asked to be called, so this shop greets them by it in later chats. Pass only the name itself, e.g. "Fatou".',
        parameters: {
          type: 'object',
          properties: { name: { type: 'string' } },
          required: ['name'],
        },
      },
    ];
  }

  async execute(
    name: string,
    args: unknown,
    ctx: AiTurnContext,
  ): Promise<unknown> {
    try {
      return await this.dispatch(name as CommerceToolName, args, ctx);
    } catch (error) {
      return { error: this.formatError(error) };
    }
  }

  private async dispatch(
    name: CommerceToolName,
    args: unknown,
    ctx: AiTurnContext,
  ): Promise<unknown> {
    const obj =
      args !== null && typeof args === 'object'
        ? (args as Record<string, unknown>)
        : {};

    switch (name) {
      case 'searchProducts': {
        const query = typeof obj.query === 'string' ? obj.query : undefined;
        const products = await this.products.search({
          businessId: ctx.businessId,
          query,
        });
        return {
          products: products.map((p) => ({
            id: p.id,
            name: p.name,
            priceCents: p.priceCents,
            currency: p.currency,
            available: p.inventory?.available ?? 0,
            // The last price itself is never sent to the model.
            negotiable: isNegotiable(p),
          })),
        };
      }
      case 'getProductDetails': {
        const productId = requireString(obj, 'productId');
        const product = await this.products.get(ctx.businessId, productId);
        return {
          id: product.id,
          name: product.name,
          description: product.description,
          priceCents: product.priceCents,
          currency: product.currency,
          available: product.inventory?.available ?? 0,
          negotiable: isNegotiable(product),
        };
      }
      case 'negotiatePrice': {
        const productId = requireString(obj, 'productId');
        const offerCents = requirePositiveInt(obj, 'offerPriceCents');
        const result = await this.negotiations.offer(
          ctx.businessId,
          ctx.customerId,
          productId,
          offerCents,
          ctx.inboundMessageId,
        );
        const base = {
          productId: result.productId,
          name: result.productName,
          currency: result.currency,
        };
        switch (result.outcome.kind) {
          case 'fixed':
            return {
              ...base,
              negotiable: false,
              priceCents: result.outcome.priceCents,
              message: 'This item has a fixed price.',
            };
          case 'accepted':
            return {
              ...base,
              accepted: true,
              agreedPriceCents: result.outcome.agreedPriceCents,
              message:
                'Deal agreed. This per-unit price is applied when the customer adds it to the cart and checks out.',
            };
          case 'counter':
            return {
              ...base,
              accepted: false,
              counterPriceCents: result.outcome.counterPriceCents,
              finalOffer: result.outcome.final,
              message: result.outcome.final
                ? 'This is the lowest the shop can go. Say it kindly, without saying it is a minimum or floor price.'
                : 'Offer the customer this counter-price.',
            };
        }
        break;
      }
      case 'checkInventory': {
        const productId = requireString(obj, 'productId');
        const inv = await this.inventory.getByProduct(
          ctx.businessId,
          productId,
        );
        return {
          productId,
          available: inv.available,
          reserved: inv.reserved,
          sold: inv.sold,
        };
      }
      case 'getCart': {
        const cart = await this.cart.get(ctx.businessId, ctx.customerId);
        return this.summarizeCart(cart, ctx);
      }
      case 'addToCart': {
        const productId = requireString(obj, 'productId');
        const quantity = requirePositiveInt(obj, 'quantity');
        const cart = await this.cart.addItem(ctx.businessId, {
          customerId: ctx.customerId,
          productId,
          quantity,
        });
        return this.summarizeCart(cart, ctx);
      }
      case 'removeFromCart': {
        const productId = requireString(obj, 'productId');
        const cart = await this.cart.removeItem(
          ctx.businessId,
          ctx.customerId,
          productId,
        );
        return this.summarizeCart(cart, ctx);
      }
      case 'updateCartQuantity': {
        const productId = requireString(obj, 'productId');
        const quantity = requirePositiveInt(obj, 'quantity');
        const cart = await this.cart.updateItem(ctx.businessId, productId, {
          customerId: ctx.customerId,
          quantity,
        });
        return this.summarizeCart(cart, ctx);
      }
      case 'createOrder': {
        const deliveryAddress =
          typeof obj.deliveryAddress === 'string'
            ? obj.deliveryAddress
            : undefined;
        const order = await this.orders.checkout(ctx.businessId, {
          customerId: ctx.customerId,
          idempotencyKey: `wa:${ctx.inboundMessageId}`,
          deliveryAddress,
        });
        return {
          orderId: order.id,
          status: order.status,
          paymentStatus: order.paymentStatus,
          totalCents: order.totalCents,
          currency: order.currency,
          launchUrl:
            order.payment !== null && order.payment !== undefined
              ? order.payment.launchUrl
              : null,
          paymentExpiresAt:
            order.payment !== null && order.payment !== undefined
              ? order.payment.expiresAt
              : null,
        };
      }
      case 'getOrderStatus': {
        const orderId =
          typeof obj.orderId === 'string' && obj.orderId.length > 0
            ? obj.orderId
            : undefined;
        const order = await this.orders.getForCustomer(
          ctx.businessId,
          ctx.customerId,
          orderId,
        );
        return {
          orderId: order.id,
          status: order.status,
          paymentStatus: order.paymentStatus,
          totalCents: order.totalCents,
          currency: order.currency,
          itemCount: order.items.length,
          launchUrl: order.payment?.launchUrl ?? null,
        };
      }
      case 'getDeliveryStatus':
        return UNAVAILABLE;
      case 'cancelOrder':
        return UNAVAILABLE;
      case 'listServices': {
        const [services, homeService] = await Promise.all([
          this.bookings.listServices(ctx.businessId),
          this.bookings.homeServiceInfo(ctx.businessId),
        ]);
        return {
          services: services.map((service) =>
            summarizeService({
              ...service,
              availableAtHome: homeService !== null && service.availableAtHome,
            }),
          ),
          homeService,
        };
      }
      case 'checkAvailability': {
        return this.bookings.availability(
          ctx.businessId,
          requireString(obj, 'serviceId'),
          requireString(obj, 'date'),
          new Date(),
          obj.atHome === true,
        );
      }
      case 'bookAppointment': {
        const booking = await this.bookings.book({
          businessId: ctx.businessId,
          customerId: ctx.customerId,
          conversationId: ctx.conversationId,
          serviceId: requireString(obj, 'serviceId'),
          startsAt: requireString(obj, 'startsAt'),
          note: typeof obj.note === 'string' ? obj.note : undefined,
          ...(obj.atHome === true
            ? {
                home: {
                  area: typeof obj.area === 'string' ? obj.area : '',
                  ...(typeof obj.address === 'string'
                    ? { address: obj.address }
                    : {}),
                },
              }
            : {}),
        });
        return { booked: true, booking: summarizeBooking(booking) };
      }
      case 'getMyBookings': {
        const bookings = await this.bookings.customerBookings(
          ctx.businessId,
          ctx.customerId,
        );
        return { bookings: bookings.map(summarizeBooking) };
      }
      case 'cancelBooking': {
        const booking = await this.bookings.cancel(
          ctx.businessId,
          requireString(obj, 'bookingId'),
          { customerId: ctx.customerId },
        );
        return { cancelled: true, booking: summarizeBooking(booking) };
      }
      case 'rememberCustomerName': {
        const name = cleanCustomerName(requireString(obj, 'name'));
        if (name === null) {
          return { saved: false, error: 'That does not look like a name.' };
        }
        await this.prisma.conversation.update({
          where: { id: ctx.conversationId },
          data: { customerPreferredName: name },
        });
        return { saved: true, name };
      }
      case 'requestHumanSupport': {
        await this.prisma.conversation.update({
          where: { id: ctx.conversationId },
          data: { status: ConversationStatus.HANDED_OFF },
        });
        return {
          handedOff: true,
          message:
            'Thank you. Someone from the shop will reply to you here shortly.',
        };
      }
      default:
        return { error: `Unknown tool: ${String(name)}` };
    }
  }

  /** Cart lines with the price this customer pays, including agreed deals. */
  private async summarizeCart(cart: SummarizableCart, ctx: AiTurnContext) {
    const prices = await this.negotiations.unitPrices(
      ctx.businessId,
      ctx.customerId,
      cart.items.map((item) => ({
        id: item.productId,
        priceCents: item.product.priceCents,
        minPriceCents: item.product.minPriceCents,
      })),
    );
    return summarizeCart(cart, prices);
  }

  private formatError(error: unknown): string {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      if (typeof response === 'string') {
        return response;
      }
      if (
        typeof response === 'object' &&
        response !== null &&
        'message' in response
      ) {
        const message = (response as { message: unknown }).message;
        if (typeof message === 'string') {
          return message;
        }
        if (Array.isArray(message)) {
          return message.map(String).join('; ');
        }
      }
      return error.message;
    }
    if (isDomainError(error)) {
      return error.message;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Tool execution failed.';
  }
}

function requireString(obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new HttpException(`Missing or invalid ${key}.`, 400);
  }
  return value;
}

function requirePositiveInt(obj: Record<string, unknown>, key: string): number {
  const value = obj[key];
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new HttpException(`Missing or invalid ${key}.`, 400);
  }
  return n;
}

interface SummarizableCart {
  id: string;
  items: Array<{
    quantity: number;
    productId: string;
    product: {
      name: string;
      priceCents: number;
      minPriceCents: number | null;
      currency: string;
    };
  }>;
}

function summarizeCart(cart: SummarizableCart, prices: Map<string, number>) {
  const items = cart.items.map((item) => {
    const unitPriceCents =
      prices.get(item.productId) ?? item.product.priceCents;
    return {
      productId: item.productId,
      name: item.product.name,
      quantity: item.quantity,
      priceCents: unitPriceCents,
      ...(unitPriceCents < item.product.priceCents
        ? { listPriceCents: item.product.priceCents, bargained: true }
        : {}),
      currency: item.product.currency,
    };
  });
  return {
    cartId: cart.id,
    items,
    itemCount: cart.items.length,
    totalCents: items.reduce((sum, i) => sum + i.priceCents * i.quantity, 0),
  };
}

function summarizeBooking(booking: {
  id: string;
  status: string;
  startsAt: Date;
  endsAt: Date;
  priceCents: number;
  currency: string;
  atHome?: boolean;
  homeArea?: string | null;
  homeFeeCents?: number;
  service: { name: string };
  payment?: {
    launchUrl: string | null;
    amountCents: number;
    expiresAt: Date;
    status: string;
  } | null;
}) {
  const homeFeeCents =
    booking.atHome === true ? (booking.homeFeeCents ?? 0) : 0;
  return {
    bookingId: booking.id,
    service: booking.service.name,
    status: booking.status,
    startsAt: formatDateTime(booking.startsAt),
    endsAt: formatDateTime(booking.endsAt),
    priceCents: booking.priceCents,
    currency: booking.currency,
    ...(booking.atHome === true
      ? {
          atHome: true,
          homeArea: booking.homeArea ?? null,
          homeFeeCents,
          totalCents: booking.priceCents + homeFeeCents,
        }
      : {}),
    // Held until paid in full: the link to pay and until when it is held.
    ...(booking.status === 'PENDING_PAYMENT' &&
    booking.payment !== undefined &&
    booking.payment !== null
      ? {
          payment: {
            launchUrl: booking.payment.launchUrl,
            amountCents: booking.payment.amountCents,
            holdUntil: formatDateTime(booking.payment.expiresAt).replace(
              'T',
              ' ',
            ),
          },
        }
      : {}),
  };
}
