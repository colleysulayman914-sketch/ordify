import { parseIsoUtc } from './utc';
import type { Clock } from './clock';

/** A clock that does not move unless you move it. For tests. */
export class FixedClock implements Clock {
  private instant: number;

  constructor(at: string | Date) {
    this.instant = FixedClock.toInstant(at);
  }

  now(): Date {
    return new Date(this.instant);
  }

  advance(milliseconds: number): this {
    this.instant += milliseconds;
    return this;
  }

  set(at: string | Date): this {
    this.instant = FixedClock.toInstant(at);
    return this;
  }

  private static toInstant(at: string | Date): number {
    return typeof at === 'string' ? parseIsoUtc(at).getTime() : at.getTime();
  }
}
