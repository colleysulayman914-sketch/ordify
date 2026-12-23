/** Mirrors the API's BusinessCategory enum (apps/api/prisma/schema.prisma). */
export const BUSINESS_CATEGORY_GROUPS = [
  {
    label: 'Mostly products',
    options: [
      { value: 'GROCERIES', label: 'Groceries & food' },
      { value: 'RESTAURANT', label: 'Restaurant & takeaway' },
      { value: 'FASHION', label: 'Fashion & clothing' },
      { value: 'BEAUTY', label: 'Beauty & cosmetics' },
      { value: 'ELECTRONICS', label: 'Phones & electronics' },
      { value: 'HOME', label: 'Home & furniture' },
      { value: 'PHARMACY', label: 'Pharmacy & health' },
    ],
  },
  {
    label: 'Mostly services',
    options: [
      { value: 'BARBER_SALON', label: 'Barber shop & salon' },
      { value: 'SPA_WELLNESS', label: 'Spa & wellness' },
      { value: 'TAILORING', label: 'Tailoring' },
      { value: 'REPAIRS', label: 'Repairs' },
      { value: 'EVENTS_PHOTOGRAPHY', label: 'Events & photography' },
    ],
  },
  {
    label: 'Something else',
    options: [{ value: 'OTHER', label: 'Other' }],
  },
] as const;

export type BusinessCategory =
  (typeof BUSINESS_CATEGORY_GROUPS)[number]['options'][number]['value'];

const LABELS: Record<string, string> = Object.fromEntries(
  BUSINESS_CATEGORY_GROUPS.flatMap((group) =>
    group.options.map((option) => [option.value, option.label]),
  ),
);

export function businessCategoryLabel(category: string | null | undefined) {
  if (category === null || category === undefined) return '—';
  return LABELS[category] ?? category;
}

const SERVICE_CATEGORIES = new Set<string>(
  BUSINESS_CATEGORY_GROUPS[1].options.map((option) => option.value),
);

/** Barbers, salons, tailors...: they usually offer services. */
export function isServiceCategory(category: string | null | undefined) {
  return category !== null && category !== undefined && SERVICE_CATEGORIES.has(category);
}
