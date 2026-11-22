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

  it('tells the AI to hand off bookings for service businesses', () => {
    const context = businessPromptContext({
      name: 'Lamin Cuts',
      category: BusinessCategory.BARBER_SALON,
    });
    expect(context).toContain('a barber shop & salon business');
    expect(context).toContain('haircuts');
    expect(context).toContain('call requestHumanSupport');
  });

  it('keeps OTHER generic', () => {
    expect(
      businessPromptContext({
        name: 'Mystery Co',
        category: BusinessCategory.OTHER,
      }),
    ).toBe('You are chatting on behalf of Mystery Co.');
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
});
