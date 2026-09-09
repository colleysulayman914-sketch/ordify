/**
 * ISO 8601 conversion at the edges. Inside the system a timestamp is a `Date`
 * (an instant); these two functions are how it enters and leaves.
 */

const ISO_8601_WITH_DESIGNATOR =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Format for the wire, a log line or text storage. Always UTC, always `Z`. */
export function toIsoUtc(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new TimeError('Cannot format an Invalid Date.');
  }
  return date.toISOString();
}

/**
 * Parse an external timestamp. Accepts `Z` or an explicit offset; rejects
 * anything without one (ambiguous local-time strings).
 */
export function parseIsoUtc(value: string): Date {
  const trimmed = value.trim();

  if (!ISO_8601_WITH_DESIGNATOR.test(trimmed)) {
    throw new TimeError(
      `"${value}" is not an ISO 8601 timestamp with an explicit UTC designator. ` +
        'Expected something ending in "Z" or "+HH:MM".',
    );
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new TimeError(`"${value}" is not a real date.`);
  }

  return parsed;
}

export class TimeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeError';
  }
}
