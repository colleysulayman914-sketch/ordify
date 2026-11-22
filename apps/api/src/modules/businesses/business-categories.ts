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
 * Business-specific lines for the AI system prompt. Stable per business, so
 * prompt caching still works across that business's conversations.
 */
export function businessPromptContext(business: {
  name: string;
  category: BusinessCategory;
}): string {
  const info = BUSINESS_CATEGORIES[business.category];
  const lines = [
    business.category === BusinessCategory.OTHER
      ? `You are chatting on behalf of ${business.name}.`
      : `You are chatting on behalf of ${business.name}, a ${info.label.toLowerCase()} business.`,
  ];
  if (info.aiHint.length > 0) lines.push(info.aiHint);
  if (info.kind === 'SERVICES') {
    lines.push(
      'This business mainly offers services. Use the catalogue tools to look up services and prices.',
      'Booking appointments in chat is not available yet: if the customer wants to book, ask for their preferred day and time, then call requestHumanSupport so the team can confirm it.',
    );
  }
  return lines.join('\n');
}
