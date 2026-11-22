/**
 * Pins the process to UTC. Importing this module IS the enforcement — it sets
 * the timezone as a side effect and then proves the assignment took.
 *
 * It must be the FIRST import in every entrypoint (`main.ts`, and a worker
 * entrypoint when one exists), above even `@nestjs/core`.
 */

export function assertProcessTimezoneIsUtc(): void {
  const offsetMinutes = new Date().getTimezoneOffset();

  if (process.env.TZ !== 'UTC' || offsetMinutes !== 0) {
    throw new Error(
      `This process must run in UTC. TZ is ${process.env.TZ ?? '(unset)'} and the ` +
        `local offset is ${offsetMinutes} minutes. Import ` +
        "'common/time/enforce-utc' as the first line of the entrypoint.",
    );
  }
}

process.env.TZ = 'UTC';
assertProcessTimezoneIsUtc();
