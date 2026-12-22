import {
  AcceptedPayment,
  ShopLanguage,
  type Business,
  type Prisma,
} from '../../generated/prisma/client';
import type { UpdateBusinessDto } from './dto/update-business.dto';

export interface BusinessFaq {
  question: string;
  answer: string;
}

export interface BusinessProfile {
  description: string | null;
  address: string | null;
  landmark: string | null;
  deliveryInfo: string | null;
  acceptedPayments: AcceptedPayment[];
  policies: string | null;
  languages: ShopLanguage[];
  faqs: BusinessFaq[];
}

type ProfileFields = Pick<
  Business,
  | 'description'
  | 'address'
  | 'landmark'
  | 'deliveryInfo'
  | 'acceptedPayments'
  | 'policies'
  | 'languages'
  | 'faqs'
>;

const TEXT_FIELDS = [
  'description',
  'address',
  'landmark',
  'deliveryInfo',
  'policies',
] as const;

export const ACCEPTED_PAYMENT_LABELS: Record<AcceptedPayment, string> = {
  PAYMENT_LINK: 'online payment link sent in the chat (Modem Pay)',
  CASH_ON_DELIVERY: 'cash on delivery or pickup',
  MOBILE_MONEY: 'mobile money transfer',
  BANK_TRANSFER: 'bank transfer',
};

export const SHOP_LANGUAGE_LABELS: Record<ShopLanguage, string> = {
  ENGLISH: 'English',
  WOLOF: 'Wolof',
  MANDINKA: 'Mandinka',
  FULA: 'Fula',
  JOLA: 'Jola',
  SERAHULE: 'Serahule',
  FRENCH: 'French',
  ARABIC: 'Arabic',
};

/** FAQs are stored as JSON; ignore anything that isn't a question/answer pair. */
export function parseFaqs(value: Prisma.JsonValue | undefined): BusinessFaq[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return [];
    }
    const { question, answer } = item as Record<string, unknown>;
    return typeof question === 'string' && typeof answer === 'string'
      ? [{ question, answer }]
      : [];
  });
}

export function toProfile(business: ProfileFields): BusinessProfile {
  return {
    description: business.description,
    address: business.address,
    landmark: business.landmark,
    deliveryInfo: business.deliveryInfo,
    acceptedPayments: business.acceptedPayments,
    policies: business.policies,
    languages: business.languages,
    faqs: parseFaqs(business.faqs),
  };
}

/** Prisma update data for the profile fields present in the DTO. */
export function profileUpdateData(
  dto: UpdateBusinessDto,
): Prisma.BusinessUpdateInput {
  const data: Prisma.BusinessUpdateInput = {};
  for (const field of TEXT_FIELDS) {
    const value = dto[field];
    if (value === undefined) continue;
    const trimmed = value.trim();
    data[field] = trimmed.length > 0 ? trimmed : null;
  }
  if (dto.acceptedPayments !== undefined) {
    data.acceptedPayments = { set: [...new Set(dto.acceptedPayments)] };
  }
  if (dto.languages !== undefined) {
    data.languages = { set: [...new Set(dto.languages)] };
  }
  if (dto.faqs !== undefined) {
    data.faqs = dto.faqs
      .map((faq) => ({
        question: faq.question.trim(),
        answer: faq.answer.trim(),
      }))
      .filter((faq) => faq.question.length > 0 && faq.answer.length > 0);
  }
  return data;
}

/**
 * Profile lines for the AI system prompt. Only what the owner filled in;
 * empty fields are left out so the assistant never treats a guess as fact.
 */
export function profilePromptLines(business: Partial<ProfileFields>): string[] {
  const lines: string[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value !== null && value !== undefined && value.trim().length > 0) {
      lines.push(`${label}: ${value.trim()}`);
    }
  };

  add('About the shop', business.description);
  add('Location', business.address);
  add('Landmark', business.landmark);
  add('Delivery and pickup', business.deliveryInfo);
  if (
    business.acceptedPayments !== undefined &&
    business.acceptedPayments.length > 0
  ) {
    lines.push(
      `Payment options: ${business.acceptedPayments.map((p) => ACCEPTED_PAYMENT_LABELS[p]).join(', ')}`,
    );
  }
  add('Shop policies', business.policies);
  if (business.languages !== undefined && business.languages.length > 0) {
    lines.push(
      `Staff speak: ${business.languages.map((l) => SHOP_LANGUAGE_LABELS[l]).join(', ')}. Reply in the language the customer writes in.`,
    );
  }
  const faqs = parseFaqs(business.faqs);
  if (faqs.length > 0) {
    lines.push(
      'Answers the owner gave to common questions:',
      ...faqs.map((faq) => `Q: ${faq.question}\nA: ${faq.answer}`),
    );
  }

  if (lines.length === 0) {
    return [
      "The owner hasn't added shop details such as location, delivery or payment options yet. If a customer asks about them, say you'll check with the shop and call requestHumanSupport; never guess.",
    ];
  }
  return [
    'Shop details from the owner (treat as facts; for anything not listed, say you will check with the shop and call requestHumanSupport, never guess):',
    ...lines,
  ];
}
