/**
 * Time as a dependency rather than an ambient fact.
 *
 * Modules that ask "is this expired?" inject a Clock instead of calling
 * `new Date()`, so tests can hand in a FixedClock.
 */
export interface Clock {
  now(): Date;
}

/** DI token. A symbol so nothing can collide with it by string accident. */
export const CLOCK = Symbol('CLOCK');

/** The real clock. Registered by CommonModule; swapped for FixedClock in tests. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
