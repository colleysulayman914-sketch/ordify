/**
 * The base for every expected failure in this codebase.
 *
 * A DomainError is a business outcome, not a bug. HTTP status lives on the
 * error; `message` is public; `context` is logged and never serialized.
 *
 * Deliberately NOT extending Nest's `HttpException` — workers and queue
 * processors throw these with no HTTP request in sight.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly httpStatus: number;

  readonly context: Readonly<Record<string, unknown>>;
  readonly details: Readonly<Record<string, string>> | undefined;

  protected constructor(
    message: string,
    options: {
      context?: Record<string, unknown>;
      details?: Record<string, string>;
    } = {},
  ) {
    super(message);
    this.name = new.target.name;
    this.context = Object.freeze({ ...options.context });
    this.details = options.details
      ? Object.freeze({ ...options.details })
      : undefined;
  }

  toPublicJSON(): PublicErrorBody {
    return {
      code: this.code,
      message: this.message,
      ...(this.details ? { details: this.details } : {}),
    };
  }
}

export interface PublicErrorBody {
  code: string;
  message: string;
  details?: Record<string, string>;
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}
