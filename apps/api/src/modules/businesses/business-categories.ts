import { BusinessCategory } from '../../generated/prisma/client';

export type BusinessKind = 'PRODUCTS' | 'SERVICES';

export interface BusinessCategoryInfo {
  label: string;
  kind: BusinessKind;
  /** What customers usually ask this kind of business, for the AI prompt. */
  aiHint: string;
}

export const BUSINESS_CATEGORIES: Record<
  BusinessCategory,
  BusinessCategoryInfo
> = {
  GROCERIES: {
    label: 'Groceries & food',
    kind: 'PRODUCTS',
    aiHint:
      'Customers usually order everyday food items and household staples, often several at once.',
  },
  RESTAURANT: {
    label: 'Restaurant & takeaway',
    kind: 'PRODUCTS',
    aiHint:
      'Customers order meals and drinks. Treat catalogue items as menu items and help them build an order.',
  },
  FASHION: {
    label: 'Fashion & clothing',
    kind: 'PRODUCTS',
    aiHint:
      'Customers ask about clothes, shoes and accessories. Use product details for sizes and colours; never guess them.',
  },
  BEAUTY: {
    label: 'Beauty & cosmetics',
    kind: 'PRODUCTS',
    aiHint: 'Customers ask about cosmetics, skin and hair care products.',
  },
  ELECTRONICS: {
    label: 'Phones & electronics',
    kind: 'PRODUCTS',
    aiHint:
      'Customers ask about phones, accessories and electronics. Use product details for specs; never guess them.',
  },
  HOME: {
    label: 'Home & furniture',
    kind: 'PRODUCTS',
    aiHint: 'Customers ask about furniture, decor and household goods.',
  },
  PHARMACY: {
    label: 'Pharmacy & health',
    kind: 'PRODUCTS',
    aiHint:
      'Customers ask about health products. Never give medical advice or dosing; suggest they speak to the pharmacist (requestHumanSupport) for that.',
  },
  BARBER_SALON: {
    label: 'Barber shop & salon',
    kind: 'SERVICES',
    aiHint: 'Customers ask about haircuts, styling and grooming services.',
  },
  SPA_WELLNESS: {
    label: 'Spa & wellness',
    kind: 'SERVICES',
    aiHint: 'Customers ask about massages, treatments and wellness services.',
  },
  TAILORING: {
    label: 'Tailoring',
    kind: 'SERVICES',
    aiHint: 'Customers ask about sewing, alterations and custom outfits.',
  },
  REPAIRS: {
    label: 'Repairs',
    kind: 'SERVICES',
    aiHint: 'Customers ask about repairing phones, electronics or other items.',
  },
  EVENTS_PHOTOGRAPHY: {
    label: 'Events & photography',
    kind: 'SERVICES',
    aiHint: 'Customers ask about event services, photography and packages.',
  },
  OTHER: {
    label: 'Other',
    kind: 'PRODUCTS',
    aiHint: '',
  },
};

/**
 * Business-specific lines for the AI system prompt. Stable per business and
 * day, so prompt caching still works across that business's conversations.
 */
export function businessPromptContext(
  business: {
    name: string;
    category: BusinessCategory;
    homeServiceEnabled?: boolean;
    bookingRequiresPayment?: boolean;
  },
  now: Date = new Date(),
): string {
  const info = BUSINESS_CATEGORIES[business.category];
  const lines = [
    business.category === BusinessCategory.OTHER
      ? `You are chatting on behalf of ${business.name}.`
      : `You are chatting on behalf of ${business.name}, a ${info.label.toLowerCase()} business.`,
  ];
  if (info.aiHint.length > 0) lines.push(info.aiHint);
  if (info.kind === 'SERVICES') {
    lines.push(
      `Today is ${todayInGambia(now)} (Gambia time). All times are Gambia time.`,
      'This business takes appointments. Use listServices for services and prices, checkAvailability for free times, and bookAppointment to book. Agree the service, day and time with the customer before booking, offer a few free times rather than all of them, and never invent availability. If nothing suits them or they need something unusual, call requestHumanSupport. Shops limit what one customer can do in chat (one booking waiting for payment at a time, a few upcoming bookings, no cancelling paid bookings or at the last minute, and repeat cancellers are passed to the shop): when bookAppointment or cancelBooking returns an error, explain it to the customer in plain words, and if it says to call requestHumanSupport, do so.',
    );
    if (business.homeServiceEnabled === true) {
      lines.push(
        'This business also visits customers at home for services marked availableAtHome. You do not know where the customer is until they tell you, so do not list the home-visit areas or fees unprompted: at most say in one short line that home visits are available. Only when the customer wants a home visit, first ask which area they are in; then match it to homeService.areas from listServices and tell them the fee for that one area on top of the service price (both from the tools, never invented). Then ask for their address or a landmark, or to share their location on WhatsApp (the attach button, then Location). A shared location appears as "📍 Shared location" and is attached to the booking automatically. Check times with atHome true, then book with atHome, area and address, and confirm the total. If their area is not listed, say so and call requestHumanSupport.',
      );
    }
    if (business.bookingRequiresPayment === true) {
      lines.push(
        'Bookings at this business must be paid in full before they are confirmed. Before booking, tell the customer the total (service price plus any home-visit fee) and that they pay it to confirm. bookAppointment then holds the time and returns a payment link: share payment.launchUrl, say the time is held until payment.holdUntil, and that the booking is confirmed as soon as the payment arrives (they will get a message). Never call a booking confirmed while its status is PENDING_PAYMENT. If they ask about a held booking, check getMyBookings and share its link again.',
      );
    }
  }
  return lines.join('\n');
}

/** e.g. "Tuesday 24 November 2026". Gambia is UTC+0 all year. */
function todayInGambia(now: Date): string {
  return now.toLocaleDateString('en-GB', {
    timeZone: 'Africa/Banjul',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
