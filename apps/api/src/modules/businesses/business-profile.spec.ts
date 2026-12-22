import {
  AcceptedPayment,
  BusinessCategory,
  ShopLanguage,
} from '../../generated/prisma/client';
import { buildSystemPrompt } from '../ai/ai.orchestrator';
import {
  parseFaqs,
  profilePromptLines,
  profileUpdateData,
} from './business-profile';

describe('business profile', () => {
  it('trims text, clears empty fields and leaves absent ones alone', () => {
    expect(
      profileUpdateData({
        description: '  Fresh fish daily  ',
        landmark: '   ',
      }),
    ).toEqual({ description: 'Fresh fish daily', landmark: null });
  });

  it('dedupes payments and languages and drops blank FAQs', () => {
    expect(
      profileUpdateData({
        acceptedPayments: [
          AcceptedPayment.CASH_ON_DELIVERY,
          AcceptedPayment.CASH_ON_DELIVERY,
        ],
        languages: [ShopLanguage.WOLOF],
        faqs: [
          { question: ' Open on Sunday? ', answer: ' Yes, 10 to 4 ' },
          { question: 'x', answer: '   ' },
        ],
      }),
    ).toEqual({
      acceptedPayments: { set: [AcceptedPayment.CASH_ON_DELIVERY] },
      languages: { set: [ShopLanguage.WOLOF] },
      faqs: [{ question: 'Open on Sunday?', answer: 'Yes, 10 to 4' }],
    });
  });

  it('ignores malformed FAQ JSON', () => {
    expect(parseFaqs(null)).toEqual([]);
    expect(parseFaqs({ question: 'a' })).toEqual([]);
    expect(
      parseFaqs([{ question: 'a', answer: 'b' }, 'junk', { question: 1 }]),
    ).toEqual([{ question: 'a', answer: 'b' }]);
  });

  it('tells the AI not to guess when the profile is empty', () => {
    const lines = profilePromptLines({});
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('never guess');
  });

  it('gives the AI only the fields the owner filled in', () => {
    const text = profilePromptLines({
      address: 'Kairaba Avenue, Serrekunda',
      landmark: null,
      deliveryInfo: 'Serrekunda D50, Brikama D100',
      acceptedPayments: [
        AcceptedPayment.PAYMENT_LINK,
        AcceptedPayment.CASH_ON_DELIVERY,
      ],
      languages: [ShopLanguage.ENGLISH, ShopLanguage.WOLOF],
      faqs: [
        { question: 'Do you sell wholesale?', answer: 'Yes, from 10 bags.' },
      ],
    }).join('\n');

    expect(text).toContain('Location: Kairaba Avenue, Serrekunda');
    expect(text).not.toContain('Landmark');
    expect(text).toContain('Delivery and pickup: Serrekunda D50, Brikama D100');
    expect(text).toContain(
      'Payment options: online payment link sent in the chat (Modem Pay), cash on delivery or pickup',
    );
    expect(text).toContain('Staff speak: English, Wolof.');
    expect(text).toContain('Q: Do you sell wholesale?\nA: Yes, from 10 bags.');
    expect(text).toContain('never guess');
  });

  it('puts the profile after the shop name in the system prompt', () => {
    const prompt = buildSystemPrompt({
      name: 'Awa Pharmacy',
      category: BusinessCategory.PHARMACY,
      address: 'Westfield junction',
    });
    expect(prompt.indexOf('Awa Pharmacy')).toBeLessThan(
      prompt.indexOf('Location: Westfield junction'),
    );
  });
});
