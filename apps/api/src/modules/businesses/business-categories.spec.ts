import { BusinessCategory } from '../../generated/prisma/client';
import { buildSystemPrompt } from '../ai/ai.orchestrator';
import {
  BUSINESS_CATEGORIES,
  businessPromptContext,
} from './business-categories';

describe('business categories', () => {
  it('has a label and kind for every category in the database enum', () => {
    for (const category of Object.values(BusinessCategory)) {
      expect(BUSINESS_CATEGORIES[category].label.length).toBeGreaterThan(0);
      expect(['PRODUCTS', 'SERVICES']).toContain(
        BUSINESS_CATEGORIES[category].kind,
      );
    }
  });

  it('names the shop and its category for product businesses', () => {
    const context = businessPromptContext({
      name: 'Fatou Market',
      category: BusinessCategory.GROCERIES,
    });
    expect(context).toContain(
      'on behalf of Fatou Market, a groceries & food business.',
    );
    expect(context).not.toContain('Booking appointments');
  });

  it('tells service businesses to book with the booking tools', () => {
    const context = businessPromptContext(
      { name: 'Lamin Cuts', category: BusinessCategory.BARBER_SALON },
      new Date('2026-11-24T09:00:00Z'),
    );
    expect(context).toContain('a barber shop & salon business');
    expect(context).toContain('haircuts');
    expect(context).toContain('Today is Tuesday, 24 November 2026');
    expect(context).toContain('bookAppointment');
  });

  it('keeps OTHER generic', () => {
    expect(
      businessPromptContext({
        name: 'Mystery Co',
        category: BusinessCategory.OTHER,
      }),
    ).toBe(
      'You are chatting on behalf of Mystery Co.\nThis shop sells products only; it does not take bookings.',
    );
  });

  it('covers both for a pharmacy that also offers services', () => {
    const context = businessPromptContext({
      name: 'Kairaba Pharmacy',
      category: BusinessCategory.PHARMACY,
      sellsProducts: true,
      offersServices: true,
      bookingRequiresPayment: true,
    });
    expect(context).toContain('Never give medical advice');
    expect(context).toContain('both sells products and offers services');
    expect(context).toContain('check both searchProducts and listServices');
    expect(context).toContain('This business takes appointments');
    expect(context).toContain('must be paid in full before they are confirmed');
  });

  it('leaves out bookings or products the shop does not offer', () => {
    const shop = { name: 'X', category: BusinessCategory.BARBER_SALON };
    expect(businessPromptContext(shop)).toContain('services only');
    const productsOnly = businessPromptContext({
      ...shop,
      sellsProducts: true,
      offersServices: false,
    });
    expect(productsOnly).toContain('products only');
    expect(productsOnly).not.toContain('bookAppointment');
  });

  it('appends the shop context after the shared rules', () => {
    const prompt = buildSystemPrompt({
      name: 'Awa Pharmacy',
      category: BusinessCategory.PHARMACY,
    });
    expect(prompt).toContain('Gambian dalasis');
    expect(prompt.indexOf('Gambian dalasis')).toBeLessThan(
      prompt.indexOf('Awa Pharmacy'),
    );
    expect(prompt).toContain('Never give medical advice');
    expect(buildSystemPrompt(null)).not.toContain('on behalf of');
  });

  it('tells the assistant bookings are only confirmed once paid', () => {
    const paid = businessPromptContext({
      name: 'Lamin Cuts',
      category: BusinessCategory.BARBER_SALON,
      bookingRequiresPayment: true,
    });
    expect(paid).toContain('must be paid in full before they are confirmed');
    expect(paid).toContain('Never call a booking confirmed');
    expect(
      businessPromptContext({
        name: 'Lamin Cuts',
        category: BusinessCategory.BARBER_SALON,
        bookingRequiresPayment: false,
      }),
    ).not.toContain('paid in full');
  });

  it('asks for a human, structured, emoji-free voice grounded in the shop', () => {
    const prompt = buildSystemPrompt({
      name: 'Lamin Cuts',
      category: BusinessCategory.BARBER_SALON,
      homeServiceEnabled: true,
    });
    expect(prompt).toContain('Do not use emojis');
    expect(prompt).toContain('one item per line starting with "- "');
    expect(prompt).toContain('Only talk about what this shop sells and offers');
    // A bare greeting gets a welcome and "how may I help", not a price list.
    expect(prompt).toContain('When the customer only greets you');
    expect(prompt).toContain('do not list products, services or prices yet');
    // Home visits: ask where the customer is before quoting an area fee.
    expect(prompt).toContain(
      'do not list the home-visit areas or fees unprompted',
    );
    expect(prompt).toContain('first ask which area they are in');
    // The instructions themselves model the style: no emojis in them.
    // (The 📍 marker names how shared locations arrive, not how to reply.)
    const withoutLocationMarker = prompt.replaceAll('📍', '');
    expect(withoutLocationMarker).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
